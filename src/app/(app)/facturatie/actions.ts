"use server";

import { splitsUrenstaatEnFactuur } from "@/lib/pdf-splitsen";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { isAdminSession } from "@/lib/session";
import { isAIConfigured, isVisionConfigured } from "@/lib/ai";
import { ensureAiKeysLoaded } from "@/lib/ai-keys";
import { runInboxExtraction } from "@/lib/inbox-extract";
import { matchPersoon, runExpenseExtraction } from "@/lib/expense-extract";
import {
  extractReceivedInvoiceFromFile,
  toReceivedInvoiceFormValues,
  type InvoiceExtracted,
} from "@/lib/invoice-extract";
import { akkoordWeken, legHistorischVast } from "@/lib/facturatie-akkoord";
import { HISTORIE_ENTITY } from "@/lib/historie-import";
import { vulGroteBestanden } from "@/lib/groot-bestand-server";
import {
  FACTURATIE_ENTITY,
  OPPAK_KEY,
  getWeekDossier,
  resolveWeek,
  weekEntityId,
} from "@/lib/facturatie-week";
import { currentUser } from "@/lib/session";
import { dubbelBesluit, weekBeslissing, wekenInPeriode } from "@/lib/facturatie-volgende";
import { nameMatches } from "@/lib/name-match";
import { syncPlaatsingStatus } from "@/lib/plaatsing-status";
import { weekSlotVanDatum } from "@/lib/week-koppeling";
import { weekSlotVanKey } from "@/lib/wizard-weeknav";
import {
  MAX_UPLOAD_BYTES,
  deleteInboxUpload,
  deleteReceivedUpload,
  saveInboxBytes,
  saveReceivedBytes,
  saveExpenseBytes,
} from "@/lib/uploads";

// ---------------------------------------------------------------------------
// De acties van het weekoverzicht (/facturatie).
//
// REVIEW-FIRST: uploaden en uitlezen raken de administratie niet aan behalve dat
// de factuur van een ZZP'er METEEN als `ReceivedInvoice` (status NEW) wordt
// geregistreerd — Optie A, zodat hij nooit "kwijt" is (zie de skill-notities).
// NEW = ontvangen, niet goedgekeurd en niet betaalbaar; dat wordt hij pas met de
// expliciete akkoord-knop.
//
// Er wordt NOOIT gemaild, nooit betaald en nooit een self-billing inkoopfactuur
// gemaakt. Het uitlezen gaat via de BESTAANDE paden (runInboxExtraction voor
// urenstaten, extractReceivedInvoiceFromFile voor facturen), dus de leer-lus en
// de controlevlaggen werken gewoon.
// ---------------------------------------------------------------------------

export type UploadState = {
  /** Wat er gelukt is, in gewoon Nederlands. */
  melding?: string;
  /** Wat er niet lukte — nooit stilzwijgend. */
  fouten?: string[];
  error?: string;
  /** Het bestand hoort bij een andere, nog open week: ga daarheen. */
  naarWeek?: string;
};

function tekst(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

/** "YYYY-MM-DD" → Date (lokale middernacht); alles anders → null. */
function parseDatum(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** NL-notatie ("3.146,00") → number; onleesbaar of leeg → null. */
function parseBedrag(value: string): number | null {
  const s = value.trim().replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function herlaad() {
  revalidatePath("/facturatie");
  revalidatePath("/facturatie/inkoop");
  revalidatePath("/", "layout");
}

// ===========================================================================
// Uploaden — urenstaten en facturen erbij slepen
// ===========================================================================

/**
 * Voeg handmatig bestanden toe aan deze week. `soort` bepaalt de route:
 *
 *  • TIMESHEET → precies dezelfde weg als /inbox en de mail-intake: opslaan als
 *    `TimesheetInbox` + `runInboxExtraction`. Lukt de naam-match niet, dan blijft
 *    `consultantId` leeg en komt hij op het overzicht als "Niet gekoppeld".
 *  • FACTUUR  → `extractReceivedInvoiceFromFile` en bij precies één naam-treffer
 *    direct als `ReceivedInvoice` (NEW) registreren, gekoppeld aan deze week.
 *    Geen of meerdere treffers → in de wachtrij `FacturatieUpload`, met een
 *    persoonkiezer op het overzicht.
 */
/** "file" = urenstaat, "factuur" = ZZP-factuur. Het maakt niet uit in welk vak een
 *  gecombineerd bestand (urenstaat + factuur) landt: de AI meldt bij het uitlezen of
 *  het andere deel er óók in zit (bevatFactuur / bevatUrenstaat), en dan zet `ookAls`
 *  hetzelfde bestand nog een keer in de rij als het andere soort. Geen extra AI-call
 *  voor gewone bestanden. */
type UploadSoort = "TIMESHEET" | "FACTUUR";
async function soortenVan(_formData: FormData, echt: (naam: string) => File[]) {
  const rij = [
    ...echt("file").map((file) => ({ file, soort: "TIMESHEET" as UploadSoort })),
    ...echt("factuur").map((file) => ({ file, soort: "FACTUUR" as UploadSoort })),
  ];
  await ensureAiKeysLoaded();
  // PDF met urenstaat- én factuurpagina's: knippen in twee bestanden, elk apart
  // uitgelezen — ongeacht in welk vak hij gezet is.
  const uit: typeof rij = [];
  for (const r of rij) {
    const delen = r.file.size <= MAX_UPLOAD_BYTES ? await splitsUrenstaatEnFactuur(r.file) : null;
    if (delen) uit.push({ file: delen.urenstaat, soort: "TIMESHEET" }, { file: delen.factuur, soort: "FACTUUR" });
    else uit.push(r);
  }
  return uit;
}
/** Parallel verwerken; wat er tijdens een ronde bijkomt (ookAls) gaat in de volgende ronde. */
async function inRondes<T>(rij: T[], f: (t: T) => Promise<void>) {
  for (let van = 0; van < rij.length; ) {
    const tot = rij.length;
    await Promise.all(rij.slice(van, tot).map(f));
    van = tot;
  }
}

function ookAls(rij: { file: File; soort: UploadSoort; extra?: boolean }[], file: File, soort: UploadSoort) {
  // extra = "zit er misschien óók in": lukt dat niet, dan is dat geen fout voor de gebruiker.
  if (!rij.some((r) => r.file === file && r.soort === soort)) rij.push({ file, soort, extra: true });
}
async function urenstaatBevatFactuur(inboxId: string): Promise<boolean> {
  const item = await db.timesheetInbox.findUnique({ where: { id: inboxId }, select: { extractedJson: true } });
  try {
    return Boolean(item?.extractedJson && JSON.parse(item.extractedJson).bevatFactuur === true);
  } catch {
    return false;
  }
}

export async function uploadBestanden(
  _prev: UploadState,
  formData: FormData,
): Promise<UploadState> {
  try {
    await vulGroteBestanden(formData);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const weekKey = resolveWeek(tekst(formData, "week"), new Date()).key;
  // Twee sleepvlakken in één formulier: "file" = urenstaten, "factuur" = ZZP-facturen.
  // Elk bestand wordt op de naam die de AI leest aan de juiste persoon gekoppeld.
  const echt = (naam: string) =>
    formData.getAll(naam).filter((f): f is File => f instanceof File && f.size > 0);
  const bestanden = await soortenVan(formData, echt);

  if (bestanden.length === 0) return { error: "Kies of sleep eerst één of meer bestanden." };

  await ensureAiKeysLoaded();
  const fouten: string[] = [];
  let gelukt = 0;

  // Alle bestanden tegelijk uitlezen (niet na elkaar) — scheelt de helft van de wachttijd.
  const verwerk = async ({ file, soort, extra }: { file: File; soort: UploadSoort; extra?: boolean }) => {
    if (file.size > MAX_UPLOAD_BYTES) {
      fouten.push(
        `${file.name}: te groot (max. ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB).`,
      );
      return;
    }
    try {
      // inRondes pakt ook op wat ookAls er tijdens het uitlezen achteraan zet.
      if (soort === "TIMESHEET") {
        if (await urenstaatBevatFactuur(await voegUrenstaatToe(file))) ookAls(bestanden, file, "FACTUUR");
      } else if (await voegFactuurToe(file, weekKey)) ookAls(bestanden, file, "TIMESHEET");
      gelukt++;
    } catch (e) {
      if (extra) return; // het "misschien óók"-deel bleek er niet in te zitten
      fouten.push(`${file.name}: ${e instanceof Error ? e.message : "kon niet verwerkt worden"}.`);
    }
  };
  await inRondes(bestanden, verwerk);

  herlaad();
  return {
    melding:
      gelukt > 0
        ? `${gelukt} ${gelukt === 1 ? "bestand" : "bestanden"} toegevoegd en uitgelezen. Controleer de regels hieronder.`
        : undefined,
    fouten: fouten.length > 0 ? fouten : undefined,
  };
}

/** Eén urenstaat via het bestaande inbox-pad (inclusief AI-uitlezing).
 *  `persoon` = vanuit iemands dossier geüpload: dan hoort hij bij die persoon. */
async function voegUrenstaatToe(
  file: File,
  persoon?: { consultantId: string; placementId: string | null },
): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const fileName = await saveInboxBytes(bytes, file.name);
  const created = await db.timesheetInbox.create({
    data: {
      source: "UPLOAD",
      status: "NEW",
      fileName,
      originalName: file.name,
      mimeType: file.type || "application/octet-stream",
      size: bytes.length,
      consultantId: persoon?.consultantId ?? null,
      placementId: persoon?.placementId ?? null,
    },
  });
  if (!isAIConfigured() && !isVisionConfigured()) {
    throw new Error("er is geen AI ingesteld om urenstaten uit te lezen — vul de uren handmatig in");
  }
  // Mislukt het uitlezen, dan blijft het item staan (status NEW) en vult de mens
  // de uren zelf in; de melding gaat wel naar de gebruiker.
  await runInboxExtraction(created.id);
  return created.id;
}

/**
 * Uploaden vanuit het dossier van ÉÉN persoon: urenstaat en/of factuur horen dan
 * zeker bij die persoon — geen naam-matching, dus ook nooit "Niet gekoppeld".
 * Daarna draait de controle vanzelf opnieuw (de pagina rendert vers).
 */
export async function uploadVoorPersoon(_prev: UploadState, formData: FormData): Promise<UploadState> {
  try {
    await vulGroteBestanden(formData);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const consultantId = tekst(formData, "consultantId");
  const placementId = tekst(formData, "placementId") || null;
  const weekKey = resolveWeek(tekst(formData, "week"), new Date()).key;
  if (!consultantId) return { error: "Onbekende persoon." };
  const persoon = await db.consultant.findUnique({ where: { id: consultantId }, select: { id: true } });
  if (!persoon) return { error: "Onbekende persoon." };

  const echt = (naam: string) =>
    formData.getAll(naam).filter((f): f is File => f instanceof File && f.size > 0);
  const bestanden = await soortenVan(formData, echt);
  if (bestanden.length === 0) return { error: "Kies of sleep eerst een urenstaat of factuur." };

  await ensureAiKeysLoaded();
  const fouten: string[] = [];
  let gelukt = 0;
  let naarWeek: string | undefined;
  // Welke week staat er ECHT op het document, en is die al verwerkt?
  const beslis = async (gelezenWeek: string | null | undefined) => {
    if (!gelezenWeek || gelezenWeek === weekKey || !placementId) return "zelfde" as const;
    const d = await getWeekDossier(placementId, gelezenWeek);
    return weekBeslissing(weekKey, gelezenWeek, Boolean(d && (d.row.vastgelegd || d.row.gefactureerd)));
  };
  const weekNr = (key: string) => Number(key.split("-W")[1]);
  // Alle bestanden tegelijk uitlezen (niet na elkaar) — scheelt de helft van de wachttijd.
  const verwerk = async ({ file, soort, extra }: { file: File; soort: UploadSoort; extra?: boolean }) => {
    if (file.size > MAX_UPLOAD_BYTES) {
      fouten.push(`${file.name}: te groot (max. ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB).`);
      return;
    }
    try {
      if (soort === "TIMESHEET") {
        const inboxId = await voegUrenstaatToe(file, { consultantId, placementId });
        if (await urenstaatBevatFactuur(inboxId)) ookAls(bestanden, file, "FACTUUR");
        const item = await db.timesheetInbox.findUnique({ where: { id: inboxId }, select: { extractedWeekStart: true, fileName: true } });
        const gelezen = weekSlotVanDatum(item?.extractedWeekStart)?.key;
        const besluit = await beslis(gelezen);
        if (besluit === "verkeerd" && item) {
          // Ruwe scan van een al verwerkte week: weggooien, er is niets geboekt.
          await db.timesheetInbox.delete({ where: { id: inboxId } });
          await deleteInboxUpload(item.fileName).catch(() => {});
          fouten.push(`Verkeerde weekstaat ingezet: dit is week ${weekNr(gelezen!)}, en die is al verwerkt. Zet de urenstaat van week ${weekNr(weekKey)} erin`);
          return;
        }
        if (besluit === "verder") naarWeek = gelezen;
      } else {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const mimeType = file.type || "application/octet-stream";
        const fileName = await saveReceivedBytes(bytes, file.name);
        // De urenstaat van deze week (als die er al is) als controle op het aantal uren.
        const verwachteUren = placementId ? (await getWeekDossier(placementId, weekKey))?.geld?.uren ?? null : null;
        const gelezen = await extractReceivedInvoiceFromFile({
          base64: Buffer.from(bytes).toString("base64"),
          originalName: file.name,
          mimeType,
          verwachteUren,
        });
        if (!gelezen.ok) throw new Error(gelezen.message);
        const fv = toReceivedInvoiceFormValues(gelezen.data, new Date());
        const fWeken = wekenInPeriode(fv.periodStart, fv.periodEnd);
        // Verzamelfactuur die deze week óók dekt hoort gewoon hier.
        const factuurWeek = fWeken.includes(weekKey) ? weekKey : fWeken[0];
        const besluit = await beslis(factuurWeek);
        if (besluit === "verkeerd") {
          await deleteReceivedUpload(fileName).catch(() => {});
          fouten.push(`Verkeerde factuur ingezet: dit is week ${weekNr(factuurWeek!)}, en die is al verwerkt. Zet de factuur van week ${weekNr(weekKey)} erin`);
          return;
        }
        if (besluit === "verder") naarWeek = factuurWeek;
        await registreerOntvangenFactuur({
          consultantId,
          weekKey,
          data: gelezen.data,
          bestand: { fileName, originalName: file.name, mimeType, size: bytes.length },
        });
        await onthoudBedrijfsgegevens(consultantId, gelezen.data);
        if (gelezen.data.bevatUrenstaat) ookAls(bestanden, file, "TIMESHEET");
      }
      gelukt++;
    } catch (e) {
      if (extra) return; // het "misschien óók"-deel bleek er niet in te zitten
      fouten.push(`${file.name}: ${e instanceof Error ? e.message : "kon niet verwerkt worden"}.`);
    }
  };
  await inRondes(bestanden, verwerk);

  herlaad();
  if (placementId) revalidatePath(`/facturatie/${placementId}/${weekKey}`);
  return {
    melding: gelukt > 0 ? "Uitgelezen en gecontroleerd — kijk hieronder of alles klopt." : undefined,
    fouten: fouten.length > 0 ? fouten : undefined,
    naarWeek:
      naarWeek && placementId
        ? `/facturatie/${placementId}/${naarWeek}?andereWeek=${weekNr(naarWeek)}&van=${weekNr(weekKey)}`
        : undefined,
  };
}

/**
 * Eén ZZP-factuur: uitlezen, en bij precies één naam-treffer direct registreren.
 * Het register-slot: bestaat er al een factuur van DEZELFDE persoon met HETZELFDE
 * nummer, dan wordt die rij bijgewerkt in plaats van een dubbele aangemaakt (een
 * al betaalde factuur blijft PAID).
 */
/** Geeft true als de AI in hetzelfde bestand óók een urenstaat zag. */
async function voegFactuurToe(file: File, weekKey: string): Promise<boolean> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = file.type || "application/octet-stream";
  const fileName = await saveReceivedBytes(bytes, file.name);

  const gelezen = await extractReceivedInvoiceFromFile({
    base64: Buffer.from(bytes).toString("base64"),
    originalName: file.name,
    mimeType,
  });

  if (gelezen.ok && !gelezen.data.invoiceNumber?.trim() && !(gelezen.data.totalAmount > 0) && !(gelezen.data.amountExclVat > 0)) {
    await deleteReceivedUpload(fileName).catch(() => {});
    throw new Error("geen factuur gevonden in dit bestand (geen factuurnummer en geen bedrag)");
  }
  if (!gelezen.ok) {
    await db.facturatieUpload.create({
      data: {
        weekKey,
        fileName,
        originalName: file.name,
        mimeType,
        size: bytes.length,
        reason: `${gelezen.message} Kies zelf de persoon en controleer de gegevens.`,
      },
    });
    return false;
  }

  if (!gelezen.matchedConsultantId) {
    await db.facturatieUpload.create({
      data: {
        weekKey,
        fileName,
        originalName: file.name,
        mimeType,
        size: bytes.length,
        extractedName: gelezen.data.name?.trim() || null,
        extractedJson: JSON.stringify(gelezen.data),
        reason:
          gelezen.candidates.length > 1
            ? `De naam "${gelezen.data.name}" past bij meerdere mensen (${gelezen.candidates
                .map((c) => c.name)
                .join(", ")}) — kies de juiste.`
            : `De naam "${gelezen.data.name || "onbekend"}" op de factuur hoort bij niemand in het dossier — kies zelf de persoon.`,
      },
    });
    return gelezen.data.bevatUrenstaat === true;
  }

  await registreerOntvangenFactuur({
    consultantId: gelezen.matchedConsultantId,
    weekKey,
    data: gelezen.data,
    bestand: { fileName, originalName: file.name, mimeType, size: bytes.length },
  });
  return gelezen.data.bevatUrenstaat === true;
}

/**
 * Registreer (of werk bij) de factuur van een freelancer als `ReceivedInvoice`.
 * Dit is de inkoop (Optie A) — er wordt NOOIT een self-billing inkoopfactuur
 * gemaakt. Status blijft NEW: goedkeuren doet de akkoord-knop.
 */
async function registreerOntvangenFactuur(args: {
  consultantId: string;
  weekKey: string;
  data: InvoiceExtracted;
  bestand: { fileName: string; originalName: string; mimeType: string; size: number };
}): Promise<string> {
  const { consultantId, data, bestand } = args;
  const velden = toReceivedInvoiceFormValues(data, new Date());
  // Geen nummer én geen bedrag = dit was geen factuur (bv. een urenstaat met de
  // Q4S-voet). Nooit registreren: anders overschrijft hij de échte factuur van de week.
  if (!velden.number?.trim() && !(parseBedrag(velden.amount) ?? 0)) {
    throw new Error("geen factuur gevonden in dit bestand (geen factuurnummer en geen bedrag)");
  }
  // De week komt van de FACTUUR zelf (periode of weeknummer), niet van het scherm
  // waarop hij binnenkwam; alleen zonder periode valt hij terug op die week.
  // Verzamelfactuur (periode over meerdere weken): GEEN vaste weeksleutel, dan
  // hoort hij via de periode bij élke week erin (facturatie-week.ts).
  const weken = wekenInPeriode(velden.periodStart, velden.periodEnd);
  const weekKey: string | null = weken.length > 1 ? null : (weken[0] ?? args.weekKey);
  const bedrag = parseBedrag(velden.amount) ?? 0;
  const btw = parseBedrag(velden.vatAmount ?? "");
  const km = parseBedrag(velden.kilometers);

  const rij = {
    consultantId,
    number: velden.number || null,
    issueDate: parseDatum(velden.issueDate),
    periodStart: parseDatum(velden.periodStart),
    periodEnd: parseDatum(velden.periodEnd),
    amount: bedrag,
    vatAmount: btw !== null && btw > 0 ? btw : null,
    kilometers: km !== null && km > 0 ? km : null,
    countForVat: true,
    weekKey,
    extractedJson: JSON.stringify(data),
    notes: velden.notes || null,
    fileName: bestand.fileName,
    originalName: bestand.originalName,
    mimeType: bestand.mimeType,
    size: bestand.size,
  };

  // REGISTER-SLOT: dezelfde persoon + hetzelfde factuurnummer is dezelfde factuur.
  const nummer = (velden.number || "").trim();
  const bestaand = nummer
    ? await db.receivedInvoice.findFirst({
        where: { consultantId, number: { equals: nummer, mode: "insensitive" } },
        select: { id: true, status: true },
      })
    : null;

  if (bestaand) {
    await db.receivedInvoice.update({
      where: { id: bestaand.id },
      data: bestaand.status === "PAID" ? { ...rij, status: "PAID" } : rij,
    });
    return bestaand.id;
  }
  // ÉÉN FACTUUR PER PERSOON PER WEEK: anders telt de week dubbel ("Dubbele facturatie").
  // Ook een verzamelfactuur die (een van) deze weken al dekt telt als "dezelfde".
  const dekt = weken.length ? weken : weekKey ? [weekKey] : [];
  const eerste = dekt.length ? weekSlotVanKey(dekt[0]) : null;
  const laatste = dekt.length ? weekSlotVanKey(dekt[dekt.length - 1]) : null;
  const zelfdeWeek = await db.receivedInvoice.findFirst({
    where: {
      consultantId,
      OR: [
        { weekKey: { in: dekt } },
        ...(eerste && laatste
          ? [{
              weekKey: null,
              periodStart: { lte: new Date(`${laatste.monday}T23:59:59`) },
              periodEnd: { gte: new Date(`${eerste.monday}T00:00:00`) },
            }]
          : []),
      ],
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true, number: true, fileName: true },
  });
  if (zelfdeWeek) {
    const weekNr = dekt.map((k) => Number(k.split("-W")[1])).join("+");
    if (dubbelBesluit(zelfdeWeek.status) === "blokkeer") {
      await deleteReceivedUpload(bestand.fileName).catch(() => {});
      throw new Error(
        `voor week ${weekNr} staat al een goedgekeurde factuur${zelfdeWeek.number ? ` (${zelfdeWeek.number})` : ""} — niet dubbel ingezet. Verkeerd? Klik Opnieuw in het dossier van deze week en zet de juiste erin`,
      );
    }
    // Nog open: de nieuwe factuur vervangt de oude (laatste versie wint).
    await db.receivedInvoice.update({ where: { id: zelfdeWeek.id }, data: rij });
    if (zelfdeWeek.fileName && zelfdeWeek.fileName !== bestand.fileName) {
      await deleteReceivedUpload(zelfdeWeek.fileName).catch(() => {});
    }
    return zelfdeWeek.id;
  }
  const created = await db.receivedInvoice.create({ data: { ...rij, status: "NEW" } });
  return created.id;
}

// ===========================================================================
// Losse uploads koppelen of weggooien
// ===========================================================================

/** Koppel een niet-gematchte upload aan een persoon. */
export async function koppelLosseUpload(formData: FormData) {
  const weekKey = resolveWeek(tekst(formData, "week"), new Date()).key;
  const id = tekst(formData, "id");
  const soort = tekst(formData, "soort");
  const consultantId = tekst(formData, "consultantId");
  if (!id || !consultantId) redirect(`/facturatie?week=${weekKey}&fout=koppelen`);

  if (soort === "timesheet") {
    // De scan bij de persoon zetten; met precies één actieve plaatsing koppelen
    // we die er meteen aan, anders laat de dossierpagina de keuze.
    const actief = await db.placement.findMany({
      where: { consultantId, status: "ACTIVE" },
      select: { id: true },
    });
    await db.timesheetInbox.update({
      where: { id },
      data: { consultantId, placementId: actief.length === 1 ? actief[0].id : null },
    });
  } else {
    const los = await db.facturatieUpload.findUnique({ where: { id } });
    if (!los) redirect(`/facturatie?week=${weekKey}&fout=koppelen`);
    const data = los.extractedJson
      ? (JSON.parse(los.extractedJson) as InvoiceExtracted)
      : null;
    if (data) {
      await onthoudBedrijfsgegevens(consultantId, data);
      const ok = await registreerOntvangenFactuur({
        consultantId,
        weekKey: los.weekKey ?? weekKey,
        data,
        bestand: {
          fileName: los.fileName,
          originalName: los.originalName,
          mimeType: los.mimeType,
          size: los.size,
        },
      }).catch(() => null);
      if (!ok) {
        // Al een goedgekeurde factuur voor die week: deze losse upload is dubbel.
        await db.facturatieUpload.delete({ where: { id } });
        redirect(`/facturatie?week=${weekKey}&tab=bestanden&fout=dubbel`);
      }
    } else {
      // Niet uitgelezen: wél registreren (zodat hij niet kwijt is), maar leeg —
      // de mens vult de bedragen op het dossier aan.
      await db.receivedInvoice.create({
        data: {
          consultantId,
          status: "NEW",
          amount: 0,
          countForVat: true,
          weekKey: los.weekKey ?? weekKey,
          fileName: los.fileName,
          originalName: los.originalName,
          mimeType: los.mimeType,
          size: los.size,
          notes: "Handmatig gekoppeld; de factuur is niet automatisch uitgelezen.",
        },
      });
    }
    await db.facturatieUpload.delete({ where: { id } });
  }

  herlaad();
  redirect(`/facturatie?week=${weekKey}&gekoppeld=1`);
}

/** Gooi een losse (nog niet geboekte) upload weg. */
export async function verwijderLosseUpload(formData: FormData) {
  const weekKey = resolveWeek(tekst(formData, "week"), new Date()).key;
  const id = tekst(formData, "id");
  const soort = tekst(formData, "soort");
  if (!id) redirect(`/facturatie?week=${weekKey}`);

  if (soort === "timesheet") {
    // Alleen een RUWE scan zonder urenstaat mag weg — nooit een geboekte week.
    const item = await db.timesheetInbox.findUnique({
      where: { id },
      select: { fileName: true, status: true, timesheetId: true },
    });
    if (item && !item.timesheetId && ["NEW", "EXTRACTED", "REJECTED"].includes(item.status)) {
      await db.timesheetInbox.delete({ where: { id } });
      await deleteInboxUpload(item.fileName).catch(() => {});
    }
  } else {
    const los = await db.facturatieUpload.findUnique({ where: { id }, select: { fileName: true } });
    if (los) {
      await db.facturatieUpload.delete({ where: { id } });
      await deleteReceivedUpload(los.fileName).catch(() => {});
    }
  }

  herlaad();
  redirect(`/facturatie?week=${weekKey}&verwijderd=1`);
}

// ===========================================================================
// "N groene weken verwerken"
// ===========================================================================

/**
 * Leg alle groene weken van deze week vast. De controle wordt server-side
 * OPNIEUW gedraaid (akkoordWeken → getWeekDossier → evaluateFacturatieWeek):
 * wat de browser meestuurt is alleen de week, nooit of een week goed was.
 */
export async function verwerkGroeneWeken(formData: FormData) {
  const weekKey = resolveWeek(tekst(formData, "week"), new Date()).key;
  const samenvatting = await akkoordWeken({ weekKey });

  herlaad();
  revalidatePath("/facturatie/verkoop");

  const params = new URLSearchParams({ week: weekKey, verwerkt: String(samenvatting.verwerkt) });
  if (samenvatting.facturen.length > 0) {
    params.set("facturen", String(samenvatting.facturen.length));
  }
  if (samenvatting.overgeslagen.length > 0) {
    params.set("overgeslagen", String(samenvatting.overgeslagen.length));
  }
  redirect(`/facturatie?${params.toString()}`);
}

/**
 * De mens koppelde een factuur handmatig: zet zijn bedrijfsnaam/KvK/btw/IBAN van
 * die factuur bij de ZZP'er, zodat de volgende factuur vanzelf matcht. Alleen
 * LEGE velden — wat al in het dossier staat wordt nooit overschreven.
 */
async function onthoudBedrijfsgegevens(consultantId: string, data: InvoiceExtracted): Promise<void> {
  const c = await db.consultant.findUnique({
    where: { id: consultantId },
    select: { firstName: true, lastName: true, companyName: true, kvkNumber: true, vatNumber: true, iban: true },
  });
  if (!c) return;
  const naam = data.name?.trim();
  // Alleen als bedrijfsnaam bewaren als het NIET gewoon zijn eigen naam is.
  const isBedrijf = naam && !nameMatches(c, naam);
  const vul = {
    ...(!c.companyName?.trim() && isBedrijf ? { companyName: naam } : {}),
    ...(!c.kvkNumber?.trim() && data.kvkNumber?.trim() ? { kvkNumber: data.kvkNumber.trim() } : {}),
    ...(!c.vatNumber?.trim() && data.vatId?.trim() ? { vatNumber: data.vatId.trim() } : {}),
    ...(!c.iban?.trim() && data.iban?.trim() ? { iban: data.iban.trim() } : {}),
  };
  if (Object.keys(vul).length > 0) {
    await db.consultant.update({ where: { id: consultantId }, data: vul });
    await syncPlaatsingStatus({ consultantId }); // misschien is de plaatsing nu compleet
  }
}

// ===========================================================================
// "Oppakken" — wie gaat er achter deze afwijking aan
// ===========================================================================

/**
 * Zet je naam bij een afwijking, zodat een collega er niet óók achteraan belt.
 * Dit verandert niets aan de administratie: het is dezelfde aantekening-mechaniek
 * als "fouten geaccepteerd" (één `Activity` per week met sourceKey `oppak`), en
 * hij verdwijnt vanzelf met de week — `verwijderEnOpnieuw` en `verwijderStuk`
 * ruimen de aantekeningen van die week al op.
 *
 * De naam komt van de SESSIE, nooit uit het formulier: je kunt dus niet namens
 * een ander oppakken.
 */
export async function pakAfwijkingOp(formData: FormData) {
  const weekKey = resolveWeek(tekst(formData, "week"), new Date()).key;
  const terug = (params: Record<string, string>) =>
    `/facturatie?${new URLSearchParams({ week: weekKey, stap: "uitzonderingen", bron: "echt", ...params })}`;

  const placementId = tekst(formData, "placementId");
  if (!placementId) redirect(terug({ fout: "oppakken" }));

  const user = await currentUser();
  if (!user) redirect("/login");
  const naam = user.name?.trim() || user.email?.trim();
  if (!naam) redirect(terug({ fout: "oppakken" }));

  const entityId = weekEntityId(placementId, weekKey);
  const bestaand = await db.activity.findFirst({
    where: { entityType: FACTURATIE_ENTITY, entityId, sourceKey: OPPAK_KEY },
    select: { id: true },
  });
  if (bestaand) {
    // Al opgepakt: de laatste die klikt is degene die ermee bezig is.
    await db.activity.update({ where: { id: bestaand.id }, data: { body: naam, authorId: user.id } });
  } else {
    await db.activity.create({
      data: {
        entityType: FACTURATIE_ENTITY,
        entityId,
        kind: "LOG",
        type: "NOTE",
        body: naam,
        sourceKey: OPPAK_KEY,
        authorId: user.id,
      },
    });
  }

  revalidatePath("/facturatie");
  redirect(terug({ opgepakt: "1" }));
}

// ===========================================================================
// Automatische timesheet-herinnering aan/uit (standaard UIT)
// ===========================================================================

export async function zetHerinnering(formData: FormData) {
  if (!(await isAdminSession())) redirect("/facturatie?fout=rechten");
  const aan = tekst(formData, "aan") === "1";
  await db.companySettings.upsert({
    where: { id: "default" },
    update: { timesheetReminderEnabled: aan },
    create: { id: "default", timesheetReminderEnabled: aan },
  });
  revalidatePath("/facturatie");
}

// ===========================================================================
// Historie importeren (beheerder) — /facturatie/historie
// ===========================================================================

export type HistorieUitslag = { status: "ok" | "overgeslagen" | "fout"; tekst: string };

/**
 * De plaatsing van deze persoon die in die week liep (ook als hij nu is afgelopen).
 * ponytail: liep er volgens het dashboard nog geen (plaatsing later ingevoerd dan
 * de echte start), dan zijn eerste plaatsing; per klant kiezen als iemand vóór
 * zijn eerste plaatsing bij een andere klant werkte.
 */
async function plaatsingInWeek(consultantId: string, weekKey: string): Promise<string | null> {
  const slot = weekSlotVanKey(weekKey);
  if (!slot) return null;
  const maandag = new Date(`${slot.monday}T00:00:00`);
  const zondag = new Date(maandag.getTime() + 7 * 86_400_000 - 1);
  const p = await db.placement.findFirst({
    where: { consultantId, startDate: { lte: zondag }, OR: [{ endDate: null }, { endDate: { gte: maandag } }] },
    orderBy: { startDate: "desc" },
    select: { id: true },
  });
  if (p) return p.id;
  const eerste = await db.placement.findFirst({ where: { consultantId }, orderBy: { startDate: "asc" }, select: { id: true } });
  return eerste?.id ?? null;
}

/**
 * Eén archiefbestand (oude urenstaat en/of ZZP-factuur) inlezen via de gewone
 * uitleespaden en de afgelopen weken die het raakt vastleggen als afgehandeld
 * (legHistorischVast): niets gemaild, betaald of op een verkoopfactuur gezet.
 * Geen ZZP'er of plaatsing herkend (bv. een leveranciersfactuur) → overgeslagen,
 * er blijft niets van achter. Per bestand een Activity, dus opnieuw draaien is veilig.
 */
export async function importeerHistorisch(formData: FormData): Promise<HistorieUitslag> {
  if (!(await isAdminSession())) return { status: "fout", tekst: "Alleen voor beheerders." };
  try {
    await vulGroteBestanden(formData);
  } catch (e) {
    return { status: "fout", tekst: (e as Error).message };
  }
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { status: "fout", tekst: "Geen bestand ontvangen." };
  if (file.size > MAX_UPLOAD_BYTES) return { status: "overgeslagen", tekst: "te groot" };
  const nogFactureren = tekst(formData, "nogFactureren") === "1";
  const bon = tekst(formData, "soort") === "bon";
  const sleutel = `${bon ? "bon:" : ""}${file.name}:${file.size}`;
  const gedaan = await db.activity.findFirst({
    where: { entityType: HISTORIE_ENTITY, sourceKey: sleutel, NOT: { body: { startsWith: "geen week herkend" } } },
    select: { id: true },
  });
  if (gedaan) {
    return { status: "overgeslagen", tekst: "al eerder ingelezen" };
  }

  if (bon) return importeerHistorischeBon(file, sleutel);

  const start = new Date();
  const weken = new Map<string, { placementId: string; weekKey: string }>();
  const betaald = new Set<string>();
  const meldingen: string[] = [];
  const week = (placementId: string, weekKey: string) =>
    weken.set(`${placementId}|${weekKey}`, { placementId, weekKey });

  const urenstaat = async (deel: File): Promise<boolean> => {
    await voegUrenstaatToe(deel).catch((e) => meldingen.push(`urenstaat: ${(e as Error).message}`));
    // Ook de kopieën van een verzamelstaat ("… (week van YYYY-MM-DD)").
    const items = await db.timesheetInbox.findMany({
      where: { createdAt: { gte: start }, originalName: { startsWith: deel.name }, timesheetId: null },
      select: { id: true, fileName: true, consultantId: true, extractedWeekStart: true, extractedJson: true },
    });
    let bevatFactuur = false;
    for (const item of items) {
      const weekKey = weekSlotVanDatum(item.extractedWeekStart)?.key;
      const placementId = item.consultantId && weekKey ? await plaatsingInWeek(item.consultantId, weekKey) : null;
      if (!item.consultantId || !weekKey || !placementId) {
        await db.timesheetInbox.delete({ where: { id: item.id } });
        await deleteInboxUpload(item.fileName).catch(() => {});
        meldingen.push(`urenstaat ${weekKey ?? "zonder week"}: geen ZZP'er met plaatsing herkend — overgeslagen`);
        continue;
      }
      week(placementId, weekKey);
      try {
        bevatFactuur ||= Boolean(item.extractedJson && JSON.parse(item.extractedJson).bevatFactuur === true);
      } catch {}
    }
    return bevatFactuur;
  };

  const factuur = async (deel: File): Promise<boolean> => {
    const bytes = new Uint8Array(await deel.arrayBuffer());
    const mimeType = deel.type || "application/octet-stream";
    const fileName = await saveReceivedBytes(bytes, deel.name);
    const gelezen = await extractReceivedInvoiceFromFile({
      base64: Buffer.from(bytes).toString("base64"),
      originalName: deel.name,
      mimeType,
    });
    if (!gelezen.ok || !gelezen.matchedConsultantId) {
      await deleteReceivedUpload(fileName).catch(() => {});
      meldingen.push(`factuur${gelezen.ok && gelezen.data.name ? ` van ${gelezen.data.name}` : ""}: geen ZZP'er herkend`);
      return true; // geen ZZP-factuur → misschien een losse urenstaat
    }
    const consultantId = gelezen.matchedConsultantId;
    const datumWeek = weekSlotVanDatum(toReceivedInvoiceFormValues(gelezen.data, new Date()).issueDate)?.key;
    let id: string;
    try {
      id = await registreerOntvangenFactuur({
        consultantId,
        weekKey: datumWeek ?? resolveWeek(null, new Date()).key,
        data: gelezen.data,
        bestand: { fileName, originalName: deel.name, mimeType, size: bytes.length },
      });
    } catch (e) {
      // Urenstaat met de Q4S-voet (KvK/IBAN) leest als factuur zonder nummer/bedrag.
      await deleteReceivedUpload(fileName).catch(() => {});
      meldingen.push(`factuur: ${(e as Error).message}`);
      return true;
    }
    const inv = await db.receivedInvoice.findUnique({
      where: { id },
      select: { createdAt: true, status: true, weekKey: true, periodStart: true, periodEnd: true, fileName: true },
    });
    // Nog niet goedgekeurd = historisch afgehandeld → betaald. APPROVED laat de mens zelf betalen.
    if (inv?.status === "NEW") betaald.add(id);
    let gekoppeld = 0;
    for (const weekKey of inv?.weekKey ? [inv.weekKey] : wekenInPeriode(inv?.periodStart, inv?.periodEnd)) {
      const placementId = await plaatsingInWeek(consultantId, weekKey);
      if (!placementId) continue;
      week(placementId, weekKey);
      gekoppeld++;
    }
    if (!gekoppeld && inv && inv.createdAt >= start) {
      // Geen week of plaatsing: niet als losse open factuur laten slingeren.
      await db.receivedInvoice.delete({ where: { id } });
      if (inv.fileName) await deleteReceivedUpload(inv.fileName).catch(() => {});
      meldingen.push("factuur: geen week of plaatsing herkend — overgeslagen");
    }
    return gelezen.data.bevatUrenstaat === true;
  };

  await ensureAiKeysLoaded();
  const rij: { file: File; soort: UploadSoort; extra?: boolean }[] = await soortenVan(formData, (naam) => (naam === "factuur" ? [file] : []));
  await inRondes(rij, async ({ file: deel, soort, extra }) => {
    try {
      if (soort === "TIMESHEET") {
        if (await urenstaat(deel)) ookAls(rij, deel, "FACTUUR");
      } else if (await factuur(deel)) ookAls(rij, deel, "TIMESHEET");
    } catch (e) {
      if (!extra) meldingen.push(`${deel.name}: ${(e as Error).message}`);
    }
  });

  let vastgelegd = 0;
  for (const { placementId, weekKey } of weken.values()) {
    const reden = await legHistorischVast(placementId, weekKey, { betaald, nogFactureren });
    if (reden) meldingen.push(`${weekKey}: ${reden}`);
    else vastgelegd++;
  }

  const samenvatting = [
    weken.size ? `${vastgelegd} van ${weken.size} ${weken.size === 1 ? "week" : "weken"} vastgelegd` : "geen week herkend",
    ...meldingen,
  ].join(" · ");
  // Alleen onthouden als er iets is vastgelegd; een overgeslagen bestand mag opnieuw.
  if (weken.size) {
    await db.activity.create({
      data: { entityType: HISTORIE_ENTITY, entityId: sleutel, sourceKey: sleutel, body: samenvatting },
    });
  }
  herlaad();
  return { status: weken.size ? "ok" : "overgeslagen", tekst: samenvatting };
}

/**
 * Historische bon/declaratie: uitlezen, bij de persoon zetten wiens volledige
 * naam in de bestandsnaam of op de bon staat, anders als eigen kosten van Q4S
 * (extern). Status PAID (al afgehandeld) en nooit doorbelasten.
 */
async function importeerHistorischeBon(file: File, sleutel: string): Promise<HistorieUitslag> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const exp = await db.expense.create({
    data: {
      source: "UPLOAD",
      status: "PAID",
      fileName: await saveExpenseBytes(bytes, file.name),
      originalName: file.name,
      mimeType: file.type || "application/octet-stream",
      size: bytes.length,
    },
  });
  await ensureAiKeysLoaded();
  try {
    await runExpenseExtraction(exp.id);
  } catch (e) {
    // Niet uitgelezen: weer weg, dan mag hij bij een volgende run opnieuw.
    await db.expense.delete({ where: { id: exp.id } });
    return { status: "fout", tekst: `uitlezen mislukt: ${(e as Error).message}` };
  }
  const gelezen = await db.expense.findUnique({ where: { id: exp.id }, select: { vendor: true, description: true, amount: true } });
  const personen = await db.consultant.findMany({ select: { id: true, firstName: true, lastName: true, email: true } });
  const consultantId = matchPersoon({ tekst: [file.name, gelezen?.vendor, gelezen?.description].join(" ") }, personen);
  await db.expense.update({ where: { id: exp.id }, data: { consultantId, forQ4S: !consultantId, rebill: false } });
  const wie = consultantId ? personen.find((p) => p.id === consultantId) : null;
  const tekstUit = `${gelezen?.vendor ?? "bon"} € ${gelezen?.amount ?? 0} → ${wie ? `declaratie ${wie.firstName} ${wie.lastName}` : "eigen kosten Q4S"}`;
  await db.activity.create({ data: { entityType: HISTORIE_ENTITY, entityId: sleutel, sourceKey: sleutel, body: tekstUit } });
  revalidatePath("/facturatie/inkoop");
  return { status: "ok", tekst: tekstUit };
}
