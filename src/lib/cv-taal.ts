import type { CvSectionKey } from "./cv-template";

/**
 * DE TAAL VAN HET CV — Nederlands of Engels.
 *
 * Een opdrachtgever in de offshore vraagt het CV geregeld in het Engels. Dat is
 * één knop in de editor (zie de rail in CvEditor.tsx), en die knop doet precies
 * twee dingen:
 *
 * 1. ALLE VASTE TEKST VAN HET DOCUMENT GAAT MEE. Niet alleen de sectiekoppen,
 *    ook de kop linksboven, "Beschikbaar:", "x jaar ervaring", de regel
 *    "Eerdere opdrachten", het kopje boven het contactblok, de anonimiseer-noot
 *    en het paginanummer. Alles wat de renderers zélf op papier zetten staat
 *    hieronder; staat het hier niet, dan komt het uit het CV zelf.
 * 2. DE TEKSTEN VAN DE KANDIDAAT VERTAALT DE RECRUITER ZELF. Er gaat voor een
 *    Engels CV niets extra's naar een AI- of vertaaldienst: bij het omschakelen
 *    krijg je de Nederlandse teksten als beginpunt en typ je ze op het vel om.
 *    De Nederlandse versie blijft daarbij staan (zie `wisselTaal` in
 *    cv-layout.ts) — teruggaan naar Nederlands geeft hem onveranderd terug.
 *
 * Alleen het DOCUMENT heeft een taal. Het dashboard eromheen (de rail, de
 * knoppen, de tooltips) blijft Nederlands; dat is de taal van de app.
 *
 * Geen `server-only` en geen afhankelijkheden: deze tabel wordt zowel door de
 * PDF-renderer (server én browser), het Word-document als het A4-vel in de editor
 * gelezen.
 */

export const CV_TALEN = [
  { id: "nl", label: "Nederlands", kort: "NL" },
  { id: "en", label: "Engels", kort: "EN" },
] as const;

export type CvTaal = (typeof CV_TALEN)[number]["id"];

export function isCvTaal(v: string | null | undefined): v is CvTaal {
  return CV_TALEN.some((t) => t.id === v);
}

/** Wat er van het CV in de taal van het document staat — en nergens anders. */
export type CvLabels = {
  /** De kop linksboven op het document; de renderers zetten hem in kapitalen. */
  profiel: string;
  /** Achter de sectietitel op een vervolgpagina: "WERKERVARING (VERVOLG)". */
  vervolg: string;
  /** De sectiekoppen op het vel en in de PDF. */
  secties: Record<CvSectionKey, string>;
  /** In Word is meer breedte, dus staan er twee koppen voluit. */
  wordCertificaten: string;
  wordSkills: string;
  /** Kopje boven de eigen gegevens van de kandidaat (CV op naam). */
  kandidaat: string;
  /** Kopje boven het vaste Q4S-contactblok. */
  contact: string;
  /** "Over" in "Over Jan" — alleen het woord ervoor. */
  over: string;
  /** Wat eroverheen gaat als de naam niet op het CV mag ("Over de kandidaat"). */
  overAnoniem: string;
  /** Het woord vóór de beschikbaarheid in de meta-regel. */
  beschikbaar: string;
  /** Het woord ná het aantal jaren in de meta-regel. */
  jaarErvaring: string;
  /** De regel onder de werkervaring met de oudere klussen. */
  eerdere: string;
  /** De voetregel rechts: "Pagina 2 van 3". */
  pagina: string;
  paginaVan: string;
};

export const CV_LABELS: Record<CvTaal, CvLabels> = {
  nl: {
    profiel: "Kandidaatprofiel",
    vervolg: "vervolg",
    secties: {
      summary: "Profiel",
      certificates: "Certificaten",
      experience: "Werkervaring",
      education: "Opleidingen",
      skills: "Vaardigheden",
      languages: "Talen",
    },
    wordCertificaten: "Certificaten & kwalificaties",
    wordSkills: "Vaktechnische skills",
    kandidaat: "Kandidaat",
    contact: "Uw contactpersoon",
    over: "Over",
    overAnoniem: "Over de kandidaat",
    beschikbaar: "Beschikbaar",
    jaarErvaring: "jaar ervaring",
    eerdere: "Eerdere opdrachten",
    pagina: "Pagina",
    paginaVan: "van",
  },
  en: {
    profiel: "Candidate profile",
    vervolg: "continued",
    secties: {
      summary: "Profile",
      certificates: "Certifications",
      experience: "Work experience",
      education: "Education",
      skills: "Skills",
      languages: "Languages",
    },
    wordCertificaten: "Certifications & qualifications",
    wordSkills: "Technical skills",
    kandidaat: "Candidate",
    contact: "Your contact",
    over: "About",
    overAnoniem: "About the candidate",
    beschikbaar: "Available",
    jaarErvaring: "years of experience",
    eerdere: "Earlier assignments",
    pagina: "Page",
    paginaVan: "of",
  },
};

/** De labels van een taal; een onbekende/ontbrekende taal is Nederlands. */
export function cvLabels(taal: CvTaal | null | undefined): CvLabels {
  return isCvTaal(taal) ? CV_LABELS[taal] : CV_LABELS.nl;
}

/**
 * De regel onder het contactblok van een geanonimiseerd CV. Staat hier en niet
 * in de renderers, zodat de PDF, het Word-document en het vel in de editor
 * dezelfde zin tonen.
 */
export function anoniemNoot(taal: CvTaal, bedrijf: string): string {
  return taal === "en"
    ? `This CV has been anonymised. Full details and an introduction are arranged through ${bedrijf}.`
    : `Dit CV is geanonimiseerd. Volledige gegevens en een kennismaking lopen via ${bedrijf}.`;
}

/** "Pagina 2 van 3" / "Page 2 of 3". */
export function paginaRegel(taal: CvTaal, nr: number, totaal: number): string {
  const l = cvLabels(taal);
  return `${l.pagina} ${nr} ${l.paginaVan} ${totaal}`;
}
