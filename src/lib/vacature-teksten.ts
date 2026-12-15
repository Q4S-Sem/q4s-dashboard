// ---------------------------------------------------------------------------
// DE TEKST VAN EEN VACATURE PER KANAAL: website (lang), LinkedIn (kort) en de
// handmatige kanalen. Pure laag onder het tabblad Tekst van het
// vacature-dossier, zodat één vacature overal dezelfde tekst oplevert.
//
// Niets nieuws verzonnen: de website-secties zijn de velden die ook op q4s.nl
// staan (`Vacancy.summary` · `responsibilities` · `requirements` · `niceToHave`)
// en de LinkedIn-post komt uit het bestaande vaste format
// (`src/lib/linkedin-template.ts`, AIDA) — hier wordt alleen de invoer ervoor
// klaargezet.
// ---------------------------------------------------------------------------

import {
  LINKEDIN_MAX,
  Q4S_CONTACT_EMAIL,
  Q4S_CONTACT_PHONE,
  vacatureUrl,
  type PostInput,
} from "./linkedin-template";

/** De kanalen van de flow; open bevat alleen de vaste bestemming voor handmatig plaatsen. */
export const KANALEN = [
  { id: "WEBSITE", label: "Website", wat: "de lange tekst op q4s.nl", max: null },
  { id: "LINKEDIN", label: "LinkedIn", wat: "korte post, afbeelding erbij", max: LINKEDIN_MAX },
  { id: "INSTAGRAM", label: "Instagram", wat: "korte tekst bij een beeld", max: 2200, open: "https://www.instagram.com/" },
  { id: "TIKTOK", label: "TikTok", wat: "tekst onder een video", max: 2200, open: "https://www.tiktok.com/tiktokstudio/upload" },
] as const;

export type Kanaal = (typeof KANALEN)[number]["id"];

/** De tekstvelden van een vacature, los van waar ze vandaan komen. */
export type VacatureTekst = {
  functie: string;
  /** Discipline-waarde (DISCIPLINES) of vrije tekst. */
  discipline: string;
  plaats: string;
  dienstverband: string;
  vergoeding: string;
  duur: string;
  samenvatting: string;
  /** Eén werkzaamheid per regel. */
  werkzaamheden: string;
  /** Eén eis per regel. */
  eisen: string;
  /** Eén pluspunt per regel. */
  pre: string;
  /** De slug van de website-vacature; zonder slug wijst de link naar het overzicht. */
  slug: string | null;
  /** De tekst zoals hij binnenkwam (handmatig of uit een VMS). */
  ruweTekst: string;
};

/** Regels uit een tekstveld — zoals de publieke pagina ze toont. */
export function regels(s: string | null | undefined): string[] {
  return (s ?? "")
    .split("\n")
    .map((r) => r.trim().replace(/^[-•*]\s*/, ""))
    .filter(Boolean);
}

export type TekstSectie = {
  titel: string;
  /** Eén regel = lopende tekst, meer regels = een opsomming. */
  regels: string[];
  /** Hoort deze sectie bij de drie die de website nodig heeft? */
  nodig: boolean;
};

/**
 * De secties zoals ze op q4s.nl onder elkaar staan. De eerste drie zijn de
 * secties die stap Tekst van de flow aftelt (zie `TEKST_SECTIES` in
 * online-flow.ts); Pré is optioneel.
 */
export function websiteSecties(t: VacatureTekst): TekstSectie[] {
  return [
    { titel: "Over de functie", regels: regels(t.samenvatting), nodig: true },
    { titel: "Werkzaamheden", regels: regels(t.werkzaamheden), nodig: true },
    { titel: "Functie-eisen", regels: regels(t.eisen), nodig: true },
    { titel: "Pré", regels: regels(t.pre), nodig: false },
  ];
}

/** Hoeveel van de nodige secties gevuld zijn — de stand van stap Tekst. */
export function gevuldeSecties(t: VacatureTekst): number {
  return websiteSecties(t).filter((s) => s.nodig && s.regels.length > 0).length;
}

/** De secties die nog leeg zijn, met hun naam — voor "nog nodig: …". */
export function missendeSecties(t: VacatureTekst): string[] {
  return websiteSecties(t)
    .filter((s) => s.nodig && s.regels.length === 0)
    .map((s) => s.titel);
}

/** De websitetekst als één blok om te kopiëren (kopjes + opsommingen). */
export function websiteTekst(t: VacatureTekst): string {
  const blokken = [t.functie, [t.plaats, t.dienstverband, t.vergoeding, t.duur].filter(Boolean).join(" · ")]
    .filter(Boolean)
    .map((r) => r.trim());
  for (const s of websiteSecties(t)) {
    if (s.regels.length === 0) continue;
    const body = s.regels.length === 1 ? s.regels[0] : s.regels.map((r) => `- ${r}`).join("\n");
    blokken.push(`${s.titel}\n${body}`);
  }
  return blokken.join("\n\n");
}

/**
 * De invoer voor de LinkedIn-post. "Wat bieden wij" blijft leeg: dan vult het
 * vaste format de Q4S-punten in, zodat elke post hetzelfde aanbod toont.
 */
export function postInput(t: VacatureTekst, bedrijf: string): PostInput {
  return {
    title: t.functie,
    discipline: t.discipline,
    location: t.plaats,
    employmentType: t.dienstverband,
    salary: t.vergoeding,
    responsibilities: regels(t.werkzaamheden),
    requirements: regels(t.eisen),
    profile: "",
    offer: [],
    summary: t.samenvatting,
    applyUrl: vacatureUrl(t.slug),
    companyName: bedrijf || "Q4S",
    contactName: "",
    contactEmail: Q4S_CONTACT_EMAIL,
    contactPhone: Q4S_CONTACT_PHONE,
  };
}
