import type { CvProfile } from "@prisma/client";
import type { CompanySettings } from "./settings";
import { cvContactRegels, kortCv, overKop, type Ingekort } from "./cv-layout";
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

/** De voetregel: wie de afzender is, met adres en KvK — niet het 06-nummer. */
function footer(settings: CompanySettings, companyName: string): string {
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
 * Bouw het CV zoals het naar de opdrachtgever gaat.
 *
 * Bij `anonymize` (standaard aan, zie het CvProfile-model): achternaam → initiaal,
 * kandidaat-contactgegevens eruit en vrije tekst geschrobd. Het contactblok is
 * ALTIJD dat van Q4S (CV_CONTACT): de opdrachtgever belt de recruiter, ook als
 * het CV op naam staat. Zonder anonimiseren komen de eigen gegevens van de
 * kandidaat er als apart blokje bij, zodat er niets verloren gaat.
 */
export function buildCvDoc(
  profile: CvProfile,
  settings: CompanySettings,
  candidate?: CandidateContact | null,
): CvDoc {
  const { data, eerdereOpdrachten } = kortCv(profileToData(profile));
  const anon = profile.anonymize;

  const clean = (s: string) => (anon ? scrubContacts(s) : s);

  const metaParts = compact([
    data.location,
    data.availability ? `Beschikbaar: ${data.availability}` : "",
    data.yearsExperience != null ? `${data.yearsExperience} jaar ervaring` : "",
  ]);

  const companyName = settings.companyName || "Q4S";
  const displayName = anon ? anonymizeName(data.fullName) : data.fullName;

  return {
    displayName,
    headline: data.headline,
    metaLine: metaParts.join("  ·  "),
    summaryLabel: overKop(displayName, anon),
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
    contactLabel: "Uw contactpersoon",
    contactLines: cvContactRegels(),
    candidateLines: anon ? [] : compact([candidate?.email, candidate?.phone, candidate?.linkedinUrl]),
    companyName,
    footerLine: footer(settings, companyName),
    anonymized: anon,
  };
}

/** Wat er van het bron-CV af is gevallen — de editor zet het terug (T3). */
export function cvWeggelaten(profile: CvProfile): Ingekort["verborgen"] {
  return kortCv(profileToData(profile)).verborgen;
}

/**
 * Bestandsnaam voor de download: "Q4S-CV-Jan-D.pdf".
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
  return `Q4S-CV-${safe || "kandidaat"}.${ext}`;
}
