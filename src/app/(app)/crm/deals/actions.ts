"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { parseForm, type FormState } from "@/lib/form";
import { DEAL_SOURCE_VALUES, CRM_NOTE_TYPE_VALUES, CRM_SENTIMENT_VALUES } from "@/lib/domain";
import { currentRecruiterId, logNote } from "@/lib/crm";
import { mirrorDealToVacancy } from "@/lib/vacancy-mirror";
import { withMarktconformFallback } from "@/lib/markttarief";
import { extractVacancyFields, extractVacancyFromText, generateVacancyFromTitle, vacatureAnoniem, CvExtractError, type VacancyFields } from "@/lib/cv-extract";
import { isBlockedHost } from "@/lib/msp";
import { siteNaam, webpaginaTekst } from "@/lib/webpagina-tekst";
import { authRequired, currentUser } from "@/lib/session";

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export type VacancyReadResult =
  | { ok: true; fields: VacancyFields }
  | { ok: false; error: string };

/**
 * Lees een geüploade vacature (PDF/Word/afbeelding/scan) uit tot de velden van
 * het vacatureformulier. Slaat niets op — puur uitlezen zodat de recruiter de
 * gevonden gegevens nog kan controleren en aanpassen vóór opslaan.
 */
export async function readVacatureFields(formData: FormData): Promise<VacancyReadResult> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Geen bestand ontvangen." };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "Dit bestand is te groot." };
  }
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const fields = vacatureAnoniem(await extractVacancyFields(bytes, file.name, file.type || ""));
    return { ok: true, fields };
  } catch (err) {
    if (err instanceof CvExtractError) return { ok: false, error: err.message };
    const detail = err instanceof Error ? err.message : String(err);
    console.error("readVacatureFields mislukt:", err);
    return {
      ok: false,
      error: `De vacature kon niet uitgelezen worden: ${detail}. Probeer het opnieuw of vul handmatig in.`,
    };
  }
}

/**
 * Link naar een vacature op een website → velden van het formulier (niets opgeslagen).
 * Veiligheid: alleen http(s), geen interne/privé-adressen (ook niet na een redirect),
 * max. 3 MB, 12 s. Bedrijfsnamen (opdrachtgever én de bron-site) gaan uit de tekst.
 */
export async function readVacatureFromUrl(input: string): Promise<VacancyReadResult> {
  if (authRequired() && !(await currentUser())) return { ok: false, error: "Niet ingelogd." };
  let url: URL;
  try {
    url = new URL(String(input ?? "").trim());
  } catch {
    return { ok: false, error: "Dit is geen geldige link. Plak het volledige adres (https://…)." };
  }
  const veilig = (u: URL) => (u.protocol === "https:" || u.protocol === "http:") && !isBlockedHost(u.hostname);
  if (!veilig(url)) return { ok: false, error: "Deze link is niet toegestaan." };
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(12_000),
      headers: { "user-agent": "Mozilla/5.0 (Q4S vacature-inlezer)", accept: "text/html,application/xhtml+xml" },
    });
    if (!veilig(new URL(res.url))) return { ok: false, error: "Deze link verwijst door naar een adres dat niet is toegestaan." };
    if (!res.ok) return { ok: false, error: `De pagina gaf een fout (${res.status}). Werkt de link in je browser? Anders: download de vacature als PDF.` };
    const lengte = Number(res.headers.get("content-length") ?? 0);
    if (lengte > 3_000_000) return { ok: false, error: "Deze pagina is te groot om in te lezen." };
    const tekst = webpaginaTekst((await res.text()).slice(0, 3_000_000));
    if (tekst.length < 200) {
      return { ok: false, error: "Op deze pagina staat te weinig tekst (laadt de site de vacature pas later in?). Maak een screenshot en sleep die hierboven in." };
    }
    const fields = vacatureAnoniem(await extractVacancyFromText(tekst), [siteNaam(url.hostname)]);
    return { ok: true, fields };
  } catch (err) {
    if (err instanceof CvExtractError) return { ok: false, error: err.message };
    console.error("readVacatureFromUrl mislukt:", err);
    return { ok: false, error: "De pagina kon niet worden opgehaald of gelezen. Probeer het opnieuw, of maak een screenshot en sleep die hierboven in." };
  }
}

/** Alleen een titel → de AI schrijft het hele vacatureformulier (niets opgeslagen). */
export async function generateVacatureFields(input: {
  title: string;
  discipline?: string;
  location?: string;
  employmentType?: string;
}): Promise<VacancyReadResult> {
  if (authRequired() && !(await currentUser())) return { ok: false, error: "Niet ingelogd." };
  const title = String(input.title ?? "").trim().slice(0, 200);
  if (!title) return { ok: false, error: "Vul eerst een titel in." };
  try {
    const fields = await generateVacancyFromTitle({
      title,
      discipline: input.discipline?.slice(0, 60),
      location: input.location?.slice(0, 120),
      employmentType: input.employmentType?.slice(0, 40),
    });
    return { ok: true, fields: vacatureAnoniem(fields) };
  } catch (err) {
    if (err instanceof CvExtractError) return { ok: false, error: err.message };
    console.error("generateVacatureFields mislukt:", err);
    return { ok: false, error: "De AI kon geen vacature maken. Probeer het opnieuw of vul handmatig in." };
  }
}

const DealSchema = z.object({
  title: z.string().min(1, "Titel is verplicht"),
  // Optioneel: een vacature mag eerst zonder bedrijf worden vastgelegd.
  company: z.string().trim().default(""),
  discipline: z.string().optional(),
  location: z.string().optional(),
  employmentType: z.string().optional(),
  hoursPerWeek: z.coerce.number().int().min(0).max(168).optional(),
  durationText: z.string().optional(),
  rateText: z.string().optional(),
  experienceText: z.string().optional(),
  educationLevel: z.string().optional(),
  responsibilities: z.string().optional(),
  requirements: z.string().optional(),
  niceToHave: z.string().optional(),
  certificates: z.string().optional(),
  ownerId: z.string().optional(),
  stageId: z.string().optional(),
  value: z.coerce.number().min(0).default(0),
  positions: z.coerce.number().int().min(1).max(999).default(1),
  fitScore: z.coerce.number().int().min(0).max(5).default(0),
  source: z.enum(DEAL_SOURCE_VALUES).default("MANUAL"),
  targetClientId: z.string().optional(),
  clientId: z.string().optional(),
  vacancyId: z.string().optional(),
  vacatureDealId: z.string().optional(),
  primaryContactId: z.string().optional(),
  expectedCloseDate: z.coerce.date().optional(),
  nextFollowUpAt: z.coerce.date().optional(),
  notes: z.string().optional(),
});

type DealData = z.infer<typeof DealSchema>;

/** Map form data + the chosen stage's semantics into the DB payload. */
async function toData(data: DealData) {
  // Fase is optioneel bij een NIEUWE vacature (die gaat nog niet de pipeline in);
  // dan pakken we automatisch de eerste open fase. Bij bewerken komt de fase mee.
  const stage = data.stageId
    ? await db.crmStage.findUnique({ where: { id: data.stageId } })
    : await db.crmStage.findFirst({
        where: { isWon: false, isLost: false, active: true },
        orderBy: { order: "asc" },
      });
  const status = stage?.isWon ? "WON" : stage?.isLost ? "LOST" : "OPEN";
  // Koppel automatisch aan een bestaande Client als de bedrijfsnaam matcht en er
  // nog geen expliciete klant gekozen is. Zo verschijnt de vacature/deal ook in
  // de bedrijfswerkruimte (die op clientId werkt).
  let clientId = data.clientId ?? null;
  if (!clientId && data.company.trim()) {
    const match = await db.client.findFirst({
      where: { companyName: { equals: data.company.trim() } },
      select: { id: true },
    });
    if (match) clientId = match.id;
  }
  // "Vacature"-keuze: waarde met prefix "pub:" is een gepubliceerde Vacancy;
  // anders is het een gekoppelde vacature-deal (Deal). Losse velden zodat beide
  // soorten koppelingen kloppen.
  let vacancyId = data.vacancyId ?? null;
  let vacatureDealId: string | null = null;
  const vacKeuze = data.vacatureDealId ?? "";
  if (vacKeuze.startsWith("pub:")) {
    vacancyId = vacKeuze.slice(4) || null;
  } else if (vacKeuze) {
    vacatureDealId = vacKeuze;
  }
  return {
    payload: {
      title: data.title,
      company: data.company,
      discipline: data.discipline ?? null,
      location: data.location ?? null,
      employmentType: data.employmentType ?? null,
      hoursPerWeek: data.hoursPerWeek ?? null,
      durationText: data.durationText ?? null,
      // Leeg tarief? Dan altijd een marktconforme indicatie per discipline,
      // duidelijk gelabeld — nooit een lege "Tarief / salaris" op de vacature.
      rateText: withMarktconformFallback(data.rateText, data.discipline ?? null),
      experienceText: data.experienceText ?? null,
      educationLevel: data.educationLevel ?? null,
      responsibilities: data.responsibilities ?? null,
      requirements: data.requirements ?? null,
      niceToHave: data.niceToHave ?? null,
      certificates: data.certificates ?? null,
      ownerId: data.ownerId ?? null,
      stageId: stage?.id ?? "",
      status,
      probability: stage?.probability ?? 0,
      value: data.value,
      positions: data.positions,
      fitScore: data.fitScore,
      source: data.source,
      targetClientId: data.targetClientId ?? null,
      clientId,
      vacancyId,
      vacatureDealId,
      primaryContactId: data.primaryContactId ?? null,
      expectedCloseDate: data.expectedCloseDate ?? null,
      nextFollowUpAt: data.nextFollowUpAt ?? null,
      closedAt: status === "OPEN" ? null : new Date(),
    },
    stageName: stage?.name ?? "",
    status,
  };
}

export async function createDeal(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(DealSchema, formData);
  if (!parsed.success) return parsed.state;

  const recruiterId = await currentRecruiterId();
  const { payload, stageName } = await toData(parsed.data);
  // Fall back to the acting recruiter as owner if none chosen.
  if (!payload.ownerId) payload.ownerId = recruiterId;

  const created = await db.deal.create({ data: payload });
  await logNote({
    type: "SYSTEM",
    dealId: created.id,
    authorId: recruiterId,
    body: `Deal aangemaakt in fase "${stageName}".`,
  });

  // Recruitment is leidend: een nieuwe vacature (deal zonder kandidaat) verschijnt
  // automatisch als CONCEPT in "Op de website" — geen import nodig. Een deal die
  // al aan een bestaande Vacancy gekoppeld is, spiegelen we niet nog eens; de
  // mirror-helper her-checkt zelf op kandidaat/bestaande koppeling.
  if (!payload.vacancyId) {
    await mirrorDealToVacancy(created.id);
  }

  // Eigen notitie bij het aanmaken meteen vastleggen in het notitieblok.
  const notes = String(formData.get("notes") ?? "").trim();
  if (notes) {
    await logNote({ type: "NOTE", dealId: created.id, authorId: recruiterId, body: notes });
  }

  revalidatePath("/crm");
  revalidatePath("/online/vacatures");
  revalidatePath("/website");
  revalidatePath("/website/vacatures");
  redirect("/online/vacatures");
}

export async function updateDeal(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Onbekende deal." };

  const parsed = parseForm(DealSchema, formData);
  if (!parsed.success) return parsed.state;

  const existing = await db.deal.findUnique({ where: { id }, include: { stage: true } });
  if (!existing) return { error: "Onbekende deal." };

  const recruiterId = await currentRecruiterId();
  const { payload, stageName } = await toData(parsed.data);
  // Eigenaar-veld staat niet meer op het formulier; behoud de bestaande eigenaar
  // (of val terug op de huidige gebruiker) i.p.v. 'm leeg te maken.
  if (!payload.ownerId) payload.ownerId = existing.ownerId ?? recruiterId;

  await db.deal.update({ where: { id }, data: payload });

  if (existing.stageId !== payload.stageId) {
    await logNote({
      type: "STAGE_CHANGE",
      dealId: id,
      authorId: recruiterId,
      body: `Fase gewijzigd: ${existing.stage.name} → ${stageName}`,
    });
  }

  revalidatePath("/crm");
  revalidatePath(`/crm/deals/${id}`);
  revalidatePath("/crm/inzichten");
  // Terug naar waar je vandaan kwam: het vacature-bewerkscherm stuurt een
  // returnTo mee (bijv. /online/vacatures/<id>), anders de gewone deal-pagina.
  const returnTo = String(formData.get("returnTo") ?? "");
  if (returnTo.startsWith("/crm/") || returnTo.startsWith("/online/vacatures/")) {
    revalidatePath(returnTo);
    redirect(returnTo);
  }
  redirect(`/crm/deals/${id}`);
}

export async function deleteDeal(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await db.deal.delete({ where: { id } });
  revalidatePath("/crm");
  redirect("/crm");
}

/** Close a deal as won or lost — moves it to the matching closing stage. */
export async function closeDeal(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const outcome = String(formData.get("outcome") ?? "");
  const lostReason = String(formData.get("lostReason") ?? "").trim();
  if (!id || (outcome !== "WON" && outcome !== "LOST")) return;

  const deal = await db.deal.findUnique({ where: { id }, include: { stage: true } });
  if (!deal) return;

  const stage = await db.crmStage.findFirst({
    where: outcome === "WON" ? { isWon: true } : { isLost: true },
    orderBy: { order: "asc" },
  });
  const recruiterId = await currentRecruiterId();

  await db.deal.update({
    where: { id },
    data: {
      status: outcome,
      stageId: stage?.id ?? deal.stageId,
      probability: outcome === "WON" ? 100 : 0,
      lostReason: outcome === "LOST" ? lostReason || null : null,
      nextFollowUpAt: null,
      closedAt: new Date(),
    },
  });

  await logNote({
    type: "SYSTEM",
    dealId: id,
    authorId: recruiterId,
    body:
      outcome === "WON"
        ? "Deal gewonnen 🎉 — geplaatst."
        : `Deal verloren${lostReason ? ` — reden: ${lostReason}` : "."}`,
    sentiment: outcome === "WON" ? "POSITIVE" : "NEGATIVE",
  });

  revalidatePath("/crm");
  revalidatePath(`/crm/deals/${id}`);
  revalidatePath("/crm/inzichten");
  redirect(`/crm/deals/${id}`);
}

/** Reopen a closed deal back into the first open stage. */
export async function reopenDeal(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const stage = await db.crmStage.findFirst({
    where: { isWon: false, isLost: false, active: true },
    orderBy: { order: "asc" },
  });
  if (!stage) return;
  const recruiterId = await currentRecruiterId();
  await db.deal.update({
    where: { id },
    data: {
      status: "OPEN",
      stageId: stage.id,
      probability: stage.probability,
      lostReason: null,
      closedAt: null,
    },
  });
  await logNote({ type: "SYSTEM", dealId: id, authorId: recruiterId, body: "Deal heropend." });
  revalidatePath("/crm");
  revalidatePath(`/crm/deals/${id}`);
}

/**
 * Deze plaatsing gaat niet door, maar de kandidaat blijft goed — sluit de deal
 * (als verloren, reden "andere vacature gezocht") en stuur de recruiter terug
 * naar de talentpool om dezelfde persoon op een nieuwe vacature in de pipeline
 * te zetten. Zo verdwijnt de deal uit het open bord zonder de kandidaat af te
 * schrijven.
 */
export async function rematchDeal(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const stage = await db.crmStage.findFirst({
    where: { isLost: true },
    orderBy: { order: "asc" },
  });
  const recruiterId = await currentRecruiterId();
  await db.deal.update({
    where: { id },
    data: {
      status: "LOST",
      ...(stage ? { stageId: stage.id, probability: 0 } : {}),
      lostReason: "Andere vacature gezocht",
      closedAt: new Date(),
      nextFollowUpAt: null,
    },
  });
  await logNote({
    type: "SYSTEM",
    dealId: id,
    authorId: recruiterId,
    body: "Deze plaatsing ging niet door — kandidaat gaat naar een andere vacature.",
  });
  revalidatePath("/crm");
  revalidatePath(`/crm/deals/${id}`);
  redirect("/kandidaten");
}

// --- The notitieblok (chat) -------------------------------------------------

const NoteSchema = z.object({
  dealId: z.string().min(1),
  type: z.enum(CRM_NOTE_TYPE_VALUES).default("NOTE"),
  body: z.string().min(1, "Schrijf iets om vast te leggen"),
  sentiment: z.enum(CRM_SENTIMENT_VALUES).optional(),
  followUpAt: z.coerce.date().optional(),
});

/** Log an entry on a deal (the everything-saving chat). Optionally (re)sets the
 *  deal's next follow-up date. */
export async function addDealNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(NoteSchema, formData);
  if (!parsed.success) return parsed.state;
  const { dealId, type, body, sentiment, followUpAt } = parsed.data;
  const pinned = formData.get("pinned") === "on";
  const recruiterId = await currentRecruiterId();

  await logNote({ dealId, type, body, sentiment: sentiment ?? null, authorId: recruiterId, pinned });

  if (followUpAt) {
    await db.deal.update({ where: { id: dealId }, data: { nextFollowUpAt: followUpAt } });
  }

  revalidatePath(`/crm/deals/${dealId}`);
  revalidatePath("/crm");
  revalidatePath("/crm/opvolging");
  return {};
}

export async function togglePinNote(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const dealId = String(formData.get("dealId") ?? "");
  if (!id) return;
  const note = await db.crmNote.findUnique({ where: { id }, select: { pinned: true } });
  if (!note) return;
  await db.crmNote.update({ where: { id }, data: { pinned: !note.pinned } });
  if (dealId) revalidatePath(`/crm/deals/${dealId}`);
}

export async function deleteNote(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const dealId = String(formData.get("dealId") ?? "");
  if (!id) return;
  await db.crmNote.delete({ where: { id } });
  if (dealId) revalidatePath(`/crm/deals/${dealId}`);
}

/** Mark a deal's planned follow-up as done (clears the date, logs it). */
export async function completeDealFollowUp(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const recruiterId = await currentRecruiterId();
  await db.deal.update({ where: { id }, data: { nextFollowUpAt: null } });
  await logNote({ type: "SYSTEM", dealId: id, authorId: recruiterId, body: "Opvolging afgerond." });
  revalidatePath(`/crm/deals/${id}`);
  revalidatePath("/crm");
  revalidatePath("/crm/opvolging");
}

// --- Kandidaat in de pipeline zetten ----------------------------------------

const FromCandidateSchema = z.object({
  // Leeg = een nieuwe naam (newName) die nog niet in de talentpool staat.
  candidateId: z.string().optional(),
  newName: z.string().trim().max(120).optional(),
  spoor: z.enum(["PROJECT", "VAST"]).default("PROJECT"),
  company: z.string().min(1, "Kies of typ een bedrijf"),
  clientId: z.string().optional(),
  vacancyId: z.string().optional(),
  value: z.coerce.number().min(0).default(0),
});

/**
 * Zet een kandidaat uit de talentpool in de deal-pipeline: maak een deal aan in
 * de eerste open fase, gekoppeld aan de kandidaat, het (eigen) bedrijf en
 * optioneel de openstaande vacature. Vanaf hier stuurt de recruiter de deal door
 * de fases. Menselijke beslissing blijft leidend — dit maakt alleen de deal aan.
 */
export async function createDealFromCandidate(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseForm(FromCandidateSchema, formData);
  if (!parsed.success) return parsed.state;
  const { company, clientId, vacancyId, value, newName, spoor } = parsed.data;
  let candidateId = parsed.data.candidateId;

  // Zelf een naam ingetypt die nog niet in de talentpool staat: maak de
  // kandidaat aan (goedgekeurd — hij gaat immers de pipeline in).
  if (!candidateId) {
    if (!newName) return { error: "Kies iemand uit de talentpool of typ een naam." };
    const [firstName, ...rest] = newName.split(/\s+/);
    const nieuw = await db.candidate.create({
      data: { firstName, lastName: rest.join(" "), rating: "GOED", source: "MANUAL", spoor },
      select: { id: true },
    });
    candidateId = nieuw.id;
  }

  const candidate = await db.candidate.findUnique({
    where: { id: candidateId },
    select: { firstName: true, lastName: true, discipline: true },
  });
  if (!candidate) return { error: "Onbekende kandidaat." };

  // Eerste open fase van de pipeline.
  const stage = await db.crmStage.findFirst({
    where: { isWon: false, isLost: false, active: true },
    orderBy: { order: "asc" },
  });
  if (!stage) return { error: "Er is nog geen pipeline-fase ingesteld." };

  const recruiterId = await currentRecruiterId();
  const naam = `${candidate.firstName} ${candidate.lastName}`.trim();

  const created = await db.deal.create({
    data: {
      title: `${naam} → ${company}`,
      company,
      discipline: candidate.discipline ?? null,
      candidateId,
      clientId: clientId || null,
      vacancyId: vacancyId || null,
      stageId: stage.id,
      status: "OPEN",
      probability: stage.probability,
      value,
      positions: 1,
      source: "REFERRAL",
      ownerId: recruiterId,
    },
  });

  await logNote({
    type: "SYSTEM",
    dealId: created.id,
    authorId: recruiterId,
    body: `Kandidaat ${naam} in de pipeline gezet bij ${company}${vacancyId ? " (op een openstaande vacature)" : ""}.`,
  });

  revalidatePath("/crm");
  revalidatePath("/kandidaten");
  redirect("/crm");
}

const QuickPipelineSchema = z.object({
  candidateId: z.string().min(1),
  clientId: z.string().min(1),
  vacancyId: z.string().optional(),
  // Waar terug naartoe na afloop (de bedrijfswerkruimte).
  returnTo: z.string().optional(),
});

/**
 * Eén-klik variant: zet een kandidaat direct in de pipeline bij een bekend
 * bedrijf + (optioneel) vacature — zonder keuzemodal. Gebruikt vanuit de
 * Bedrijfswerkruimte bij een match. Idempotent: bestaat er al een open deal voor
 * dezelfde kandidaat+bedrijf, dan wordt er geen tweede aangemaakt.
 */
export async function quickAddToPipeline(formData: FormData) {
  const parsed = parseForm(QuickPipelineSchema, formData);
  if (!parsed.success) return;
  const { candidateId, clientId, vacancyId, returnTo } = parsed.data;

  const [candidate, client] = await Promise.all([
    db.candidate.findUnique({
      where: { id: candidateId },
      select: { firstName: true, lastName: true, discipline: true },
    }),
    db.client.findUnique({ where: { id: clientId }, select: { companyName: true } }),
  ]);
  if (!candidate || !client) return;

  // Al een lopende deal voor deze kandidaat bij dit bedrijf? Dan niets doen.
  const existing = await db.deal.findFirst({
    where: { candidateId, clientId, status: "OPEN" },
    select: { id: true },
  });
  const back = returnTo && returnTo.startsWith("/") ? returnTo : "/crm";
  if (existing) redirect(back);

  const stage = await db.crmStage.findFirst({
    where: { isWon: false, isLost: false, active: true },
    orderBy: { order: "asc" },
  });
  if (!stage) return;

  const recruiterId = await currentRecruiterId();
  const naam = `${candidate.firstName} ${candidate.lastName}`.trim();

  const created = await db.deal.create({
    data: {
      title: `${naam} → ${client.companyName}`,
      company: client.companyName,
      discipline: candidate.discipline ?? null,
      candidateId,
      clientId,
      vacancyId: vacancyId || null,
      stageId: stage.id,
      status: "OPEN",
      probability: stage.probability,
      value: 0,
      positions: 1,
      source: "REFERRAL",
      ownerId: recruiterId,
    },
  });

  await logNote({
    type: "SYSTEM",
    dealId: created.id,
    authorId: recruiterId,
    body: `Kandidaat ${naam} vanuit een match in de pipeline gezet bij ${client.companyName}${vacancyId ? " (op een openstaande vacature)" : ""}.`,
  });

  revalidatePath("/crm");
  revalidatePath(back);
  redirect(back);
}

/**
 * Sollicitatie → Lead in de pipeline, op de vacature waarop hij solliciteerde
 * (bedrijf, vacature en vacature-deal komen uit de vacature; geen keuzemodal).
 * Idempotent: staat de kandidaat al open op deze vacature, dan geen tweede lead.
 * De sollicitatie gaat naar Screening. Geeft true als er een lead bij kwam.
 */
async function leadVanSollicitatie(applicationId: string, recruiterId: string | null): Promise<boolean> {
  const app = await db.application.findUnique({
    where: { id: applicationId },
    select: {
      id: true, status: true, candidateId: true, vacancyId: true,
      candidate: { select: { firstName: true, lastName: true, discipline: true } },
      vacancy: { select: { title: true, discipline: true, clientId: true, companyName: true, client: { select: { companyName: true } } } },
    },
  });
  if (!app?.vacancyId || !app.vacancy) return false;
  const bestaat = await db.deal.findFirst({
    where: { candidateId: app.candidateId, vacancyId: app.vacancyId, status: "OPEN" },
    select: { id: true },
  });
  if (!bestaat) {
    const stage = await db.crmStage.findFirst({ where: { isWon: false, isLost: false, active: true }, orderBy: { order: "asc" } });
    if (!stage) return false;
    const vacatureDeal = await db.deal.findFirst({ where: { vacancyId: app.vacancyId, candidateId: null }, select: { id: true } });
    const naam = `${app.candidate.firstName} ${app.candidate.lastName}`.trim();
    const bedrijf = app.vacancy.client?.companyName ?? app.vacancy.companyName ?? app.vacancy.title;
    const created = await db.deal.create({
      data: {
        title: `${naam} → ${app.vacancy.title}`,
        company: bedrijf,
        discipline: app.candidate.discipline ?? app.vacancy.discipline ?? null,
        candidateId: app.candidateId,
        clientId: app.vacancy.clientId,
        vacancyId: app.vacancyId,
        vacatureDealId: vacatureDeal?.id ?? null,
        stageId: stage.id,
        status: "OPEN",
        probability: stage.probability,
        value: 0,
        positions: 1,
        source: "WEBSITE",
        ownerId: recruiterId,
      },
    });
    await logNote({ type: "SYSTEM", dealId: created.id, authorId: recruiterId, body: `Sollicitatie van ${naam} op "${app.vacancy.title}" als lead in de pipeline gezet.` });
  }
  if (app.status === "NEW") await db.application.update({ where: { id: app.id }, data: { status: "SCREENING" } });
  return !bestaat;
}

function terug(formData: FormData) {
  const r = String(formData.get("returnTo") ?? "");
  return r.startsWith("/") && !r.startsWith("//") ? r : "/kandidaten";
}

/** Eén sollicitatie → Lead (knop in de inbox en op de sollicitaties-pagina). */
export async function sollicitatieNaarPipeline(formData: FormData) {
  if (authRequired() && !(await currentUser())) redirect("/login");
  const id = String(formData.get("applicationId") ?? "");
  if (id) await leadVanSollicitatie(id, await currentRecruiterId());
  revalidatePath("/crm");
  revalidatePath("/vast/pipeline");
  redirect(terug(formData));
}

/** Alle nieuwe sollicitaties op één vacature in één keer als lead. */
export async function nieuweSollicitatiesNaarPipeline(formData: FormData) {
  if (authRequired() && !(await currentUser())) redirect("/login");
  const vacancyId = String(formData.get("vacancyId") ?? "");
  if (vacancyId) {
    const recruiterId = await currentRecruiterId();
    const nieuw = await db.application.findMany({ where: { vacancyId, status: "NEW" }, select: { id: true } });
    // ponytail: één voor één (idempotent per kandidaat); bulk-insert als dit ooit honderden tegelijk zijn.
    for (const a of nieuw) await leadVanSollicitatie(a.id, recruiterId);
  }
  revalidatePath("/crm");
  revalidatePath("/vast/pipeline");
  redirect(terug(formData));
}

/** Sollicitatie afwijzen (na bevestiging). Stuurt geen mail. */
export async function sollicitatieAfwijzen(formData: FormData) {
  if (authRequired() && !(await currentUser())) redirect("/login");
  const id = String(formData.get("id") ?? "");
  if (id) await db.application.update({ where: { id }, data: { status: "REJECTED" } });
  redirect(terug(formData));
}

const AssignSchema = z.object({
  dealId: z.string().min(1),
  candidateId: z.string().min(1),
  reason: z.string().optional(),
  returnTo: z.string().optional(),
});

/**
 * Koppel een kandidaat aan een BESTAANDE vacature-deal. De vacature (deal zonder
 * kandidaat) stroomt hierdoor door naar het pipeline-bord — geen nieuwe deal.
 */
export async function assignCandidateToDeal(formData: FormData) {
  const parsed = parseForm(AssignSchema, formData);
  if (!parsed.success) return;
  const { dealId, candidateId, reason, returnTo } = parsed.data;

  const [deal, candidate] = await Promise.all([
    db.deal.findUnique({ where: { id: dealId }, select: { id: true, candidateId: true, discipline: true } }),
    db.candidate.findUnique({ where: { id: candidateId }, select: { firstName: true, lastName: true, discipline: true } }),
  ]);
  if (!deal || !candidate) return;

  const recruiterId = await currentRecruiterId();
  const naam = `${candidate.firstName} ${candidate.lastName}`.trim();

  await db.deal.update({
    where: { id: dealId },
    data: {
      candidateId,
      // Als de vacature nog geen discipline had, neem die van de kandidaat over.
      ...(deal.discipline ? {} : { discipline: candidate.discipline ?? null }),
    },
  });

  await logNote({
    type: "SYSTEM",
    dealId,
    authorId: recruiterId,
    body: `Kandidaat ${naam} via AI-match aan deze vacature gekoppeld — staat nu in de pipeline.${reason ? ` (${reason})` : ""}`,
  });

  revalidatePath("/crm");
  revalidatePath("/online/vacatures");
  const back = returnTo && returnTo.startsWith("/") ? returnTo : `/crm/deals/${dealId}`;
  redirect(back);
}
