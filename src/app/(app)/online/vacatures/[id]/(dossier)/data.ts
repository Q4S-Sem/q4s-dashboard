import { cache } from "react";
import { db } from "@/lib/db";
import { DISCIPLINES, EMPLOYMENT_TYPES, labelFor } from "@/lib/domain";
import { withMarktconformFallback } from "@/lib/markttarief";
import type { OnlineRij } from "@/lib/online-flow";
import { gevuldeSecties, type VacatureTekst } from "@/lib/vacature-teksten";

// ---------------------------------------------------------------------------
// HET VACATURE-DOSSIER: één vacature met de vier stappen van de flow als
// tabbladen (Gegevens · Tekst · Website · Social).
//
// Eén dossier voor twee soorten vacatures, want zo staan ze ook in de lijst:
//  - een vacature-deal uit de werving (`Deal`), met zijn website-vacature;
//  - een losse website-vacature (`Vacancy`) zonder deal: zelf geplakt,
//    geïmporteerd of uit de vacaturehub opgepakt.
// De route-id is dus óf een deal-id óf een vacature-id; we zoeken eerst de deal.
//
// De layout (kop + tabs + rail) en het geopende tabblad vragen hetzelfde
// dossier op; `cache` dedupliceert dat binnen één request.
// ---------------------------------------------------------------------------

const VACATURE_INCLUDE = {
  client: { select: { id: true, companyName: true } },
  vmsConnector: { select: { name: true } },
  socialPosts: { orderBy: { createdAt: "desc" }, take: 20 },
  deals: { where: { durationText: { not: null } }, orderBy: { updatedAt: "desc" }, take: 1, select: { durationText: true } },
  _count: { select: { applications: true } },
} as const;

export type DossierPost = {
  id: string;
  titel: string;
  platform: string;
  status: string;
  tekst: string | null;
  gepostOp: Date | null;
};

export type VacatureDossier = {
  /** De id waarmee dit dossier open staat (de deal, anders de vacature). */
  id: string;
  dealId: string | null;
  vacatureId: string | null;
  functie: string;
  discipline: string | null;
  vakgebied: string | null;
  opdrachtgever: string | null;
  klantId: string | null;
  plaats: string | null;
  posities: number;

  // --- Werving (alleen bij een vacature-deal) ---
  kandidaatId: string | null;
  kandidaat: string | null;
  fase: string | null;
  faseKleur: string | null;
  start: Date | null;
  contactpersoon: { id: string; naam: string } | null;

  // --- Praktisch ---
  dienstverband: string | null;
  uren: number | null;
  duur: string | null;
  tarief: string | null;
  ervaring: string | null;
  opleiding: string | null;
  certificaten: string | null;

  // --- Tekst ---
  /** Precies wat op q4s.nl staat; leeg als er nog geen website-vacature is. */
  siteTekst: VacatureTekst;
  /** Waarmee je werkt: de site-tekst, aangevuld met wat de vacature zelf heeft. */
  werkTekst: VacatureTekst;
  /** Hoeveel van de drie nodige secties op de website gevuld zijn. */
  websiteGevuld: number;

  // --- Website ---
  websiteStatus: string | null;
  slug: string | null;
  bekeken: number;
  gepubliceerdOp: Date | null;
  sollicitaties: number;

  // --- Social ---
  /** De klaargezette LinkedIn-tekst op de vacature, als die er is. */
  linkedinTekst: string | null;
  posts: DossierPost[];

  // --- Herkomst ---
  bron: string | null;
  relevantie: string | null;
  relevantieReden: string | null;
  aangemaakt: Date;
  bijgewerkt: Date;
};

const schoon = (s: string | null | undefined): string => (s ?? "").trim();
const ofNull = (s: string | null | undefined): string | null => schoon(s) || null;

/** Lege tekstvelden van het ene aanvullen met die van het andere. */
function vulAan(basis: VacatureTekst, extra: Partial<VacatureTekst>): VacatureTekst {
  const uit = { ...basis };
  for (const k of Object.keys(uit) as (keyof VacatureTekst)[]) {
    if (k === "slug") continue;
    if (!schoon(uit[k] as string)) (uit[k] as string) = schoon(extra[k] as string);
  }
  return uit;
}

export const getVacatureDossier = cache(async (id: string): Promise<VacatureDossier | null> => {
  const deal = await db.deal.findUnique({
    where: { id },
    include: {
      stage: { select: { name: true, color: true } },
      client: { select: { id: true, companyName: true } },
      primaryContact: { select: { id: true, firstName: true, lastName: true } },
      vacancy: { include: VACATURE_INCLUDE },
    },
  });

  const vacature = deal
    ? deal.vacancy
    : await db.vacancy.findUnique({ where: { id }, include: VACATURE_INCLUDE });
  if (!deal && !vacature) return null;

  // Kandidaatnaam: Deal.candidateId heeft geen relatie in het schema.
  const kandidaat = deal?.candidateId
    ? await db.candidate.findUnique({
        where: { id: deal.candidateId },
        select: { id: true, firstName: true, lastName: true },
      })
    : null;

  const discipline = deal?.discipline ?? vacature?.discipline ?? null;
  const opdrachtgever =
    deal?.client?.companyName ??
    vacature?.client?.companyName ??
    ofNull(deal?.company) ??
    ofNull(vacature?.companyName);
  const duur = ofNull(deal?.durationText) ?? ofNull(vacature?.deals[0]?.durationText);
  const dienstverband = deal?.employmentType
    ? labelFor(EMPLOYMENT_TYPES, deal.employmentType)
    : ofNull(vacature?.employmentType);

  const siteTekst: VacatureTekst = {
    functie: vacature?.title ?? deal?.title ?? "",
    discipline: discipline ?? "",
    plaats: schoon(vacature?.location),
    dienstverband: schoon(vacature?.employmentType),
    vergoeding: schoon(vacature?.salary),
    duur: duur ?? "",
    samenvatting: schoon(vacature?.summary),
    werkzaamheden: schoon(vacature?.responsibilities),
    eisen: schoon(vacature?.requirements),
    pre: schoon(vacature?.niceToHave),
    slug: vacature?.slug ?? null,
    ruweTekst: schoon(vacature?.rawText),
  };

  // Waarmee je werkt: de website-tekst voorop, aangevuld met wat de vacature
  // zelf al heeft (de recruiter of de scanner vulde die velden in).
  const werkTekst = vulAan(siteTekst, {
    functie: deal?.title ?? "",
    plaats: schoon(deal?.location),
    dienstverband: dienstverband ?? "",
    vergoeding: schoon(deal?.rateText),
    werkzaamheden: schoon(deal?.responsibilities),
    eisen: schoon(deal?.requirements),
    pre: schoon(deal?.niceToHave),
  });

  return {
    id,
    dealId: deal?.id ?? null,
    vacatureId: vacature?.id ?? null,
    functie: deal?.title ?? vacature?.title ?? "Vacature",
    discipline,
    vakgebied: discipline ? labelFor(DISCIPLINES, discipline) : null,
    opdrachtgever,
    klantId: deal?.client?.id ?? vacature?.client?.id ?? null,
    plaats: deal?.location ?? ofNull(vacature?.location),
    posities: deal?.positions ?? 1,

    kandidaatId: kandidaat?.id ?? null,
    kandidaat: kandidaat ? `${kandidaat.firstName} ${kandidaat.lastName ?? ""}`.trim() : null,
    fase: deal?.stage.name ?? null,
    faseKleur: deal?.stage.color ?? null,
    start: deal?.expectedCloseDate ?? null,
    contactpersoon: deal?.primaryContact
      ? {
          id: deal.primaryContact.id,
          naam: `${deal.primaryContact.firstName} ${deal.primaryContact.lastName ?? ""}`.trim(),
        }
      : null,

    dienstverband,
    uren: deal?.hoursPerWeek ?? null,
    duur,
    tarief: deal ? withMarktconformFallback(deal.rateText, deal.discipline) : ofNull(vacature?.salary),
    ervaring: ofNull(deal?.experienceText),
    opleiding: ofNull(deal?.educationLevel),
    certificaten: ofNull(deal?.certificates),

    siteTekst,
    werkTekst,
    websiteGevuld: vacature ? gevuldeSecties(siteTekst) : 0,

    websiteStatus: vacature?.status ?? null,
    slug: vacature?.slug ?? null,
    bekeken: vacature?.views ?? 0,
    gepubliceerdOp: vacature?.publishedAt ?? null,
    sollicitaties: vacature?._count.applications ?? 0,

    linkedinTekst: ofNull(vacature?.linkedinPost),
    posts: (vacature?.socialPosts ?? []).map((p) => ({
      id: p.id,
      titel: p.title,
      platform: p.platform,
      status: p.status,
      tekst: p.content,
      gepostOp: p.publishedAt,
    })),

    bron: ofNull(vacature?.vmsConnector?.name),
    relevantie: vacature?.relevance ?? null,
    relevantieReden: ofNull(vacature?.relevanceReason),
    aangemaakt: deal?.createdAt ?? vacature?.createdAt ?? new Date(),
    bijgewerkt:
      deal && vacature
        ? vacature.updatedAt > deal.updatedAt
          ? vacature.updatedAt
          : deal.updatedAt
        : (deal?.updatedAt ?? vacature?.updatedAt ?? new Date()),
  };
});

/**
 * Dit dossier als rij van de flow, zodat de stappen hier met exact dezelfde
 * regels gezet worden als op het overzicht (`standen` uit online-flow.ts).
 */
export function rijVan(d: VacatureDossier): OnlineRij {
  return {
    id: d.id,
    functie: d.functie,
    discipline: d.discipline,
    opdrachtgever: d.opdrachtgever,
    plaats: d.plaats,
    posities: d.posities,
    dealId: d.dealId,
    vacatureId: d.vacatureId,
    slug: d.slug,
    tekstGevuld: d.websiteGevuld,
    websiteStatus: d.websiteStatus,
    bekeken: d.bekeken,
    sollicitaties: d.sollicitaties,
    linkedinTekst: Boolean(d.linkedinTekst),
    posts: d.posts.map((p) => ({ platform: p.platform, status: p.status })),
    start: d.start?.toISOString() ?? null,
    bijgewerkt: d.bijgewerkt.toISOString(),
  };
}
