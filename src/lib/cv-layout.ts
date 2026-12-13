// Pure logica achter "CV opmaak" (v2): het vaste Q4S-contactblok dat op élk CV
// komt, de inkort-regels die een bron-CV tot maximaal twee A4 terugbrengen, de
// profieltekst-kop, en de mappen/weergaven van de lijst. Geen database en geen
// `server-only`, dus client-importeerbaar en los te testen.
//
// Eén plek voor deze regels, want ze worden op drie plaatsen gebruikt: de PDF
// (cv-pdf.ts), het Word-document (cv-docx.ts) en de pagina zelf.

import { DISCIPLINES, labelFor } from "./domain";
import type { CvExperience, CvProfileData } from "./cv-profile";

// ---------------------------------------------------------------------------
// Het contactblok op het CV
// ---------------------------------------------------------------------------

/**
 * Wie de opdrachtgever belt als hij deze man wil. Bewust VAST en niet de
 * ingelogde gebruiker: elk Q4S-CV dat de deur uit gaat komt bij dezelfde
 * recruiter terecht, ook als een collega het CV heeft opgemaakt.
 *
 * Twee e-mailadressen met opzet: het persoonlijke adres voor wie Gjil zelf wil,
 * en info@ zodat een reactie nooit blijft liggen als hij een week weg is.
 */
export const CV_CONTACT = {
  naam: "Gjil de Jong",
  functie: "Recruiter",
  telefoon: "+31 6 83859566",
  email: "gjil.dejong@q4s.nl",
  algemeen: "info@q4s.nl",
  website: "q4s.nl",
} as const;

/**
 * Hetzelfde nummer staat onder elke vacaturepost (zie linkedin-template.ts, dat
 * het hiervandaan haalt): één bron, zodat een nieuw 06-nummer niet op de helft
 * van de uitingen blijft staan.
 */
export const Q4S_CONTACT_PHONE: string = CV_CONTACT.telefoon;

/** Het contactblok als regels, in de volgorde waarin het op het CV staat. */
export function cvContactRegels(): string[] {
  return [
    `${CV_CONTACT.naam} · ${CV_CONTACT.functie}`,
    CV_CONTACT.telefoon,
    CV_CONTACT.email,
    CV_CONTACT.algemeen,
    CV_CONTACT.website,
  ];
}

// ---------------------------------------------------------------------------
// Korter: het Q4S-CV past op twee A4
// ---------------------------------------------------------------------------

/**
 * De plafonds achter "een stukje korter" (eigenaar, 2026-12-13). De AI-prompt
 * vraagt er al om (zie CV_EXTRACT_PROMPT), maar dit is de harde grens erachter —
 * ook voor profielen die al in de database staan.
 *
 * Volgorde = belangrijkheid: de AI levert nieuwste/sterkste eerst, dus afkappen
 * aan de staart gooit het minst relevante weg.
 */
export const CV_KORT = {
  /** Functies op het CV zelf; de rest wordt één regel "Eerdere opdrachten". */
  functies: 5,
  /** Bullets bij de twee nieuwste functies … */
  bulletsRecent: 4,
  /** … en bij de functies daaronder. */
  bulletsOud: 3,
  /** Hoeveel functies er hoogstens in de regel "Eerdere opdrachten" passen. */
  eerdere: 6,
  bulletTekens: 180,
  skills: 12,
  certificaten: 10,
  opleidingen: 3,
  talen: 4,
  /** De profieltekst bovenaan: 3 à 4 zinnen, niet een halve pagina. */
  samenvatting: 620,
} as const;

/** Afkappen op een woordgrens, met een beletselteken. */
function kort(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1).replace(/\s+\S*$/, "")}…` : s;
}

/** "QA/QC Inspector bij Mammoet (2018 – 2020)" — één oudere klus op één regel. */
export function klusRegel(e: CvExperience): string {
  const wie = [e.role, e.employer].filter(Boolean).join(" bij ");
  return e.period ? `${wie || "Opdracht"} (${e.period})` : wie || "Opdracht";
}

export type Ingekort = {
  /** Wat er op het CV komt. */
  data: CvProfileData;
  /** Functies die van het CV af zijn — in de editor weer terug te zetten. */
  verborgen: CvExperience[];
  /** "Eerdere opdrachten: …", of null als er niets is weggelaten. */
  eerdereOpdrachten: string | null;
};

/**
 * Bron-CV → wat er op het Q4S-CV past. Houdt de nieuwste {@link CV_KORT.functies}
 * functies vol, perst de bullets terug en vat de rest samen tot één regel. Wat
 * wegvalt gaat niet verloren: het komt in `verborgen` terug, zodat de editor
 * "Verborgen: 3 functies — tonen" kan aanbieden.
 */
export function kortCv(data: CvProfileData): Ingekort {
  const houden = data.experience.slice(0, CV_KORT.functies);
  const verborgen = data.experience.slice(CV_KORT.functies);
  const regels = verborgen.slice(0, CV_KORT.eerdere).map(klusRegel).filter(Boolean);

  return {
    data: {
      ...data,
      summary: kort(data.summary, CV_KORT.samenvatting),
      skills: data.skills.slice(0, CV_KORT.skills),
      languages: data.languages.slice(0, CV_KORT.talen),
      experience: houden.map((e, i) => ({
        ...e,
        bullets: e.bullets
          .slice(0, i < 2 ? CV_KORT.bulletsRecent : CV_KORT.bulletsOud)
          .map((b) => kort(b, CV_KORT.bulletTekens)),
      })),
      education: data.education.slice(0, CV_KORT.opleidingen),
      certificates: data.certificates.slice(0, CV_KORT.certificaten),
    },
    verborgen,
    eerdereOpdrachten: regels.length ? `Eerdere opdrachten: ${regels.join(" · ")}` : null,
  };
}

// ---------------------------------------------------------------------------
// De profieltekst bovenaan ("Over Jan")
// ---------------------------------------------------------------------------

/** De voornaam uit een weergavenaam ("Jan D." → "Jan"). */
export function voornaam(naam: string): string {
  return naam.trim().split(/\s+/).filter(Boolean)[0] ?? "";
}

/**
 * De kop boven de profieltekst. Bij een geanonimiseerd CV mag de voornaam er
 * niet in staan — "Over Jan" boven een CV van "Jan D." verraadt niets, maar het
 * leest als een slordigheid, en bij een naam van één deel lekt het wél.
 */
export function overKop(naam: string, anoniem: boolean): string {
  const v = anoniem ? "" : voornaam(naam);
  return v ? `Over ${v}` : "Over de kandidaat";
}

// ---------------------------------------------------------------------------
// De lijst: één regel per gemaakt Q4S-CV
// ---------------------------------------------------------------------------

export type CvRij = {
  id: string;
  /** De naam zoals hij op het CV staat (al geanonimiseerd als dat aanstaat). */
  naam: string;
  /** De volledige naam, voor zoeken — ook als het CV anoniem is. */
  volledigeNaam: string;
  functie: string | null;
  kandidaatId: string | null;
  kandidaatNaam: string | null;
  /** Discipline-code van de kandidaat (`DISCIPLINES`), of null bij een los CV. */
  discipline: string | null;
  anoniem: boolean;
  /** ISO-datum van de laatste wijziging. */
  bijgewerkt: string;
  /** Bestandsnaam van het bron-CV, puur ter herleiding. */
  bron: string | null;
  /** Aantal functies op het CV — het snel-paneel toont de omvang. */
  functies: number;
  certificaten: number;
};

export const CV_WEERGAVEN = [
  { id: "alle", label: "Alle" },
  { id: "anoniem", label: "Anoniem" },
  { id: "opnaam", label: "Op naam" },
  { id: "week", label: "Deze week" },
] as const;
export type CvWeergave = (typeof CV_WEERGAVEN)[number]["id"];

export function isCvWeergave(v: string | null | undefined): v is CvWeergave {
  return CV_WEERGAVEN.some((w) => w.id === v);
}

export function inWeergave(r: CvRij, w: CvWeergave, nu: Date = new Date()): boolean {
  if (w === "anoniem") return r.anoniem;
  if (w === "opnaam") return !r.anoniem;
  if (w === "week") return nu.getTime() - new Date(r.bijgewerkt).getTime() < 7 * 86_400_000;
  return true;
}

/** Alles waarop de zoekbalk mag matchen, als één kleine-letters-string. */
export function zoekTekst(r: CvRij): string {
  return [r.naam, r.volledigeNaam, r.functie, r.kandidaatNaam, r.bron, disciplineLabel(r.discipline)]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function disciplineLabel(code: string | null): string {
  if (!code) return "";
  const l = labelFor(DISCIPLINES, code);
  return l && l !== "—" ? l : code;
}

// ---------------------------------------------------------------------------
// De mappen. AFGELEID uit bestaande velden en dus niet opgeslagen: een echte
// map aanmaken of een CV verplaatsen vraagt een schemawijziging, en dat kan pas
// bij livegang (in de pagina een `NogNiet`).
//
// Bewust GEEN map "Concept / Goedgekeurd": `CvProfile` heeft geen status-veld,
// en een map verzinnen die altijd leeg is, is erger dan geen map.
// ---------------------------------------------------------------------------

/** `alle` · `anoniem` · `los` · `vak:<code>` · `maand:<jjjj-mm>`. */
export type CvMapId = string;

export type CvMap = { id: CvMapId; label: string; aantal: number };
export type CvMapGroep = { kop: string; mappen: CvMap[] };

const MAANDEN = [
  "januari", "februari", "maart", "april", "mei", "juni",
  "juli", "augustus", "september", "oktober", "november", "december",
];

/** ISO-datum → "2026-12" (lokale tijd, zoals de lijst de datum ook toont). */
export function maandSleutel(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** "2026-12" → "december 2026". */
export function maandLabel(sleutel: string): string {
  const [jaar, maand] = sleutel.split("-");
  const naam = MAANDEN[Number(maand) - 1];
  return naam ? `${naam} ${jaar}` : sleutel;
}

/** Zit dit CV in deze map? Een onbekende map-id toont alles (nooit een leeg scherm). */
export function inMap(r: CvRij, id: CvMapId): boolean {
  if (id === "anoniem") return r.anoniem;
  if (id === "los") return r.kandidaatId === null;
  if (id.startsWith("vak:")) return (r.discipline ?? "") === id.slice(4);
  if (id.startsWith("maand:")) return maandSleutel(r.bijgewerkt) === id.slice(6);
  return true;
}

/**
 * De mappenboom links op de pagina, met aantallen. Vakgebieden staan in de
 * volgorde van `DISCIPLINES` (zodat de boom niet verspringt als er één CV
 * bijkomt) en maanden nieuwste eerst. Lege mappen komen er niet in.
 */
export function cvMappen(rijen: readonly CvRij[]): CvMapGroep[] {
  const tel = (f: (r: CvRij) => boolean) => rijen.filter(f).length;

  const vakken: CvMap[] = DISCIPLINES.map((d) => ({
    id: `vak:${d.value}`,
    label: d.label,
    aantal: tel((r) => r.discipline === d.value),
  })).filter((m) => m.aantal > 0);

  const maanden = [...new Set(rijen.map((r) => maandSleutel(r.bijgewerkt)))]
    .sort()
    .reverse()
    .map((s) => ({ id: `maand:${s}`, label: maandLabel(s), aantal: tel((r) => maandSleutel(r.bijgewerkt) === s) }));

  const bijzonder: CvMap[] = [
    { id: "anoniem", label: "Anoniem", aantal: tel((r) => r.anoniem) },
    { id: "los", label: "Zonder kandidaat", aantal: tel((r) => r.kandidaatId === null) },
  ].filter((m) => m.aantal > 0);

  return [
    { kop: "Alles", mappen: [{ id: "alle", label: "Alle CV's", aantal: rijen.length }] },
    { kop: "Vakgebied", mappen: vakken },
    { kop: "Bijgewerkt", mappen: maanden },
    { kop: "Bijzonder", mappen: bijzonder },
  ].filter((g) => g.mappen.length > 0);
}
