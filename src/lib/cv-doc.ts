import type { CvProfile } from "@prisma/client";
import type { CompanySettings } from "./settings";
import { cvContactRegels, eerdereRegel, kortCv, overKop, type Ingekort } from "./cv-layout";
import { anoniemNoot, cvLabels, type CvLabels, type CvTaal } from "./cv-taal";
import {
  cvCertificateSchema,
  cvEducationSchema,
  cvExperienceSchema,
  cvLanguageSchema,
  parseSection,
  type CvCertificate,
  type CvEducation,
  type CvExperience,
  type CvLanguage,
  type CvProfileData,
} from "./cv-profile";

/**
 * De laatste bewerking vóór het papier: CvProfile (database) → CvDoc (wat er
 * letterlijk op het CV komt te staan). Hier wordt geanonimiseerd.
 *
 * PDF (cv-pdf.ts) en Word (cv-docx.ts) renderen ALLEBEI uit deze ene CvDoc. Dat
 * is bewust: anders lopen twee layouts uit elkaar en stuur je een klant een Word
 * met gegevens die de PDF juist verbergt.
 *
 * Hier wordt ook de TAAL van het document vastgelegd: `labels` bevat elk vast
 * woord dat een renderer op papier zet (zie cv-taal.ts), zodat geen van de drie
 * renderers nog een eigen Nederlandse string hoeft te kennen.
 */

export type CvDoc = {
  /** Weergavenaam: volledig, of "Jan D." bij anonimiseren. */
  displayName: string;
  headline: string;
  /** Regels onder de naam: locatie · beschikbaar · X jaar ervaring. */
  metaLine: string;
  /** Kop boven de profieltekst: "Over Jan" / "Over de kandidaat". */
  summaryLabel: string;
  summary: string;
  skills: string[];
  languages: CvLanguage[];
  experience: CvExperience[];
  /** "Eerdere opdrachten: …" — de oudere klussen op één regel, of null. */
  earlierLine: string | null;
  education: CvEducation[];
  certificates: CvCertificate[];
  /** Kop boven het contactblok. */
  contactLabel: string;
  /** Het vaste Q4S-contactblok (zie CV_CONTACT) — staat op élk CV. */
  contactLines: string[];
  /** Eigen contactgegevens van de kandidaat; leeg bij een anoniem CV. */
  candidateLines: string[];
  companyName: string;
  footerLine: string;
  anonymized: boolean;
  /** De zin onder het contactblok van een anoniem CV; null op een CV op naam. */
  anonymNote: string | null;
  /** De taal van het document (niet van de app) — zie cv-taal.ts. */
  taal: CvTaal;
  /** Elk vast woord dat een renderer afdrukt, in de taal van het document. */
  labels: CvLabels;
};

function compact(items: (string | null | undefined)[]): string[] {
  return items.filter((x): x is string => Boolean(x && x.trim())).map((x) => x.trim());
}

/**
 * "Jan de Vries" → "Jan D.". Tussenvoegsels (de/van/der…) horen bij de achternaam
 * en verdwijnen dus mee; anders lekt "Jan de V." alsnog een stukje identiteit.
 * Eén naamdeel → onveranderd (er valt niets te verbergen).
 */
export function anonymizeName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return fullName.trim();
  const first = parts[0];
  const last = parts[parts.length - 1];
  return `${first} ${last.charAt(0).toUpperCase()}.`;
}

// Contactgegevens die in vrije tekst kunnen zitten. Een geanonimiseerd CV waar de
// AI het 06-nummer in de profielschets heeft gezet, is niet geanonimiseerd — dus
// schrobben we ook summary en bullets, niet alleen de contactvelden.
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const URL_RE = /\b(?:https?:\/\/|www\.)\S+/gi;
// Telefoonnummers: 9+ cijfers, eventueel met spaties/streepjes/haakjes/landcode.
const PHONE_RE = /(?:\+\d{1,3}[\s-]?)?(?:\(0\)[\s-]?)?(?:\d[\s-]?){9,}\d/g;

/** Haal e-mail, telefoon en links uit vrije tekst (alleen bij anonimiseren). */
export function scrubContacts(value: string): string {
  return value
    .replace(EMAIL_RE, "[contact via Q4S]")
    .replace(URL_RE, "[link verwijderd]")
    .replace(PHONE_RE, "[contact via Q4S]")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** CvProfile-record → het bewerkbare profiel (voor het review-scherm). */
export function profileToData(p: CvProfile): CvProfileData {
  let skills: string[] = [];
  try {
    const raw: unknown = JSON.parse(p.skillsJson || "[]");
    if (Array.isArray(raw)) skills = raw.filter((s): s is string => typeof s === "string");
  } catch {
    skills = [];
  }
  return {
    fullName: p.fullName,
    headline: p.headline ?? "",
    location: p.location ?? "",
    availability: p.availability ?? "",
    summary: p.summary ?? "",
    yearsExperience: p.yearsExperience,
    skills,
    languages: parseSection(p.languagesJson, cvLanguageSchema),
    experience: parseSection(p.experienceJson, cvExperienceSchema),
    education: parseSection(p.educationJson, cvEducationSchema),
    certificates: parseSection(p.certificatesJson, cvCertificateSchema),
  };
}

type CandidateContact = {
  email?: string | null;
  phone?: string | null;
  linkedinUrl?: string | null;
};

/**
 * Wat er van de bedrijfsinstellingen op het CV terechtkomt: de naam en de
 * voetregel, verder niets. Bewust een smalle `Pick` en niet heel
 * `CompanySettings`: de editor stuurt dit naar de browser, en daar hoort geen
 * mailserver-wachtwoord tussen te kunnen glippen.
 */
export type CvAfzender = Pick<
  CompanySettings,
  "companyName" | "address" | "postalCode" | "city" | "kvkNumber" | "website"
>;

/** De voetregel: wie de afzender is, met adres en KvK — niet het 06-nummer. */
function footer(settings: CvAfzender, companyName: string): string {
  const plaats = compact([settings.postalCode, settings.city]).join(" ");
  return compact([
    companyName,
    settings.address,
    plaats,
    settings.kvkNumber ? `KvK ${settings.kvkNumber}` : "",
    settings.website,
  ]).join("  ·  ");
}

/**
 * Het CV zoals het nú is: al ingekort en al bewerkt.
 *
 * Dit is wat de editor in de browser vasthoudt (`CvWerk` in cv-layout.ts). Let
 * op: {@link cvDocVan} kort NIET nog een keer in. Dat is het hele punt — anders
 * zou een functie die je in de editor net hebt teruggezet er bij het downloaden
 * weer afvallen.
 */
export type CvDocBron = {
  data: CvProfileData;
  anonymize: boolean;
  /** Functies die van het CV af zijn → worden de regel "Eerdere opdrachten". */
  verborgen: readonly CvExperience[];
  /** De taal van het document; weggelaten = Nederlands. */
  taal?: CvTaal;
};

/**
 * Bouw het CV zoals het naar de opdrachtgever gaat.
 *
 * Bij `anonymize` (standaard aan, zie het CvProfile-model): achternaam → initiaal,
 * kandidaat-contactgegevens eruit en vrije tekst geschrobd. Het contactblok is
 * ALTIJD dat van Q4S (CV_CONTACT): de opdrachtgever belt de recruiter, ook als
 * het CV op naam staat. Zonder anonimiseren komen de eigen gegevens van de
 * kandidaat er als apart blokje bij, zodat er niets verloren gaat.
 */
export function cvDocVan(
  bron: CvDocBron,
  settings: CvAfzender,
  candidate?: CandidateContact | null,
): CvDoc {
  const { data } = bron;
  const taal: CvTaal = bron.taal ?? "nl";
  const labels = cvLabels(taal);
  const eerdereOpdrachten = eerdereRegel(bron.verborgen, taal);
  const anon = bron.anonymize;

  const clean = (s: string) => (anon ? scrubContacts(s) : s);

  const metaParts = compact([
    data.location,
    data.availability ? `${labels.beschikbaar}: ${data.availability}` : "",
    data.yearsExperience != null ? `${data.yearsExperience} ${labels.jaarErvaring}` : "",
  ]);

  const companyName = settings.companyName || "Q4S";
  const displayName = anon ? anonymizeName(data.fullName) : data.fullName;

  return {
    displayName,
    headline: data.headline,
    metaLine: metaParts.join("  ·  "),
    summaryLabel: overKop(displayName, anon, taal),
    summary: clean(data.summary),
    skills: data.skills,
    languages: data.languages,
    experience: data.experience.map((e) => ({
      ...e,
      bullets: e.bullets.map(clean).filter(Boolean),
    })),
    earlierLine: eerdereOpdrachten ? clean(eerdereOpdrachten) : null,
    education: data.education,
    certificates: data.certificates,
    contactLabel: labels.contact,
    contactLines: cvContactRegels(),
    candidateLines: anon ? [] : compact([candidate?.email, candidate?.phone, candidate?.linkedinUrl]),
    companyName,
    footerLine: footer(settings, companyName),
    anonymized: anon,
    anonymNote: anon ? anoniemNoot(taal, companyName) : null,
    taal,
    labels,
  };
}

/**
 * Het opgeslagen profiel → het CV. De inkort-regels (zie `kortCv`) draaien hier
 * één keer; wat eraf valt wordt de regel "Eerdere opdrachten".
 *
 * ALTIJD NEDERLANDS. Wat er in de map staat is de Nederlandse versie — `CvProfile`
 * heeft geen taalkolom, dus een Engels CV kan er niet náást bewaard worden. Een
 * Engels CV maak je in de editor en download je daar als PDF (zie `wisselTaal` in
 * cv-layout.ts); de PDF/Word-links van een opgeslagen profiel geven dus het
 * Nederlandse CV.
 */
export function buildCvDoc(
  profile: CvProfile,
  settings: CvAfzender,
  candidate?: CandidateContact | null,
): CvDoc {
  const { data, verborgen } = kortCv(profileToData(profile));
  return cvDocVan({ data, verborgen, anonymize: profile.anonymize }, settings, candidate);
}

/** Wat er van het bron-CV af is gevallen — de editor zet het terug (T3). */
export function cvWeggelaten(profile: CvProfile): Ingekort["verborgen"] {
  return kortCv(profileToData(profile)).verborgen;
}

/**
 * Bestandsnaam voor de download: "Q4S-CV-Jan-D.pdf", en "Q4S-CV-Jan-D-EN.pdf"
 * voor de Engelse versie — twee downloads van dezelfde kandidaat mogen elkaar in
 * de map Downloads niet overschrijven, en je wilt kunnen zien wat je doorstuurt.
 *
 * Een Content-Disposition-header is ASCII, dus accenten moeten eruit. Wél éérst
 * translitereren: kaal filteren maakte van "Michał W." het rare "Micha-W..pdf" —
 * de ł verdween en de punt van de initiaal plakte tegen de extensie.
 */
export function cvFileName(doc: CvDoc, ext: "pdf" | "docx"): string {
  const safe = doc.displayName
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L")
    .replace(/[^\w]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  const taal = doc.taal && doc.taal !== "nl" ? `-${doc.taal.toUpperCase()}` : "";
  return `Q4S-CV-${safe || "kandidaat"}${taal}.${ext}`;
}
