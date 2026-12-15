// Pure logica achter "CV opmaak" (v2): het vaste Q4S-contactblok dat op élk CV
// komt, de inkort-regels die een bron-CV tot maximaal twee A4 terugbrengen, de
// profieltekst-kop, en de mappen/weergaven van de lijst. Geen database en geen
// `server-only`, dus client-importeerbaar en los te testen.
//
// Eén plek voor deze regels, want ze worden op drie plaatsen gebruikt: de PDF
// (cv-pdf.ts), het Word-document (cv-docx.ts) en de pagina zelf.

import { DISCIPLINES, labelFor } from "./domain";
import { CV_SECTIONS, DEFAULT_SECTION_ORDER, type CvSectionKey } from "./cv-template";
import { cvLabels, type CvTaal } from "./cv-taal";
import type {
  CvCertificate,
  CvEducation,
  CvExperience,
  CvLanguage,
  CvProfileData,
} from "./cv-profile";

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

/**
 * De regel "Eerdere opdrachten: …" onder de werkervaring, of null als er niets
 * is weggelaten. Wordt uit `verborgen` AFGELEID en niet opgeslagen: zo klopt hij
 * ook nadat de editor een functie heeft teruggezet of juist weggehaald.
 *
 * Alleen het woord ervoor hangt aan de taal van het CV; de klussen zelf komen
 * uit het CV en vertaalt de recruiter zelf (zie cv-taal.ts).
 */
export function eerdereRegel(
  verborgen: readonly CvExperience[],
  taal: CvTaal = "nl",
): string | null {
  const regels = verborgen.slice(0, CV_KORT.eerdere).map(klusRegel).filter(Boolean);
  return regels.length ? `${cvLabels(taal).eerdere}: ${regels.join(" · ")}` : null;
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
    eerdereOpdrachten: eerdereRegel(verborgen),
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
export function overKop(naam: string, anoniem: boolean, taal: CvTaal = "nl"): string {
  const l = cvLabels(taal);
  const v = anoniem ? "" : voornaam(naam);
  return v ? `${l.over} ${v}` : l.overAnoniem;
}

// ---------------------------------------------------------------------------
// De editor: het CV als werkstuk
//
// Alles wat de editor (`/cv-opmaak/[id]`) met het CV kan, staat hier als pure
// functie: één object in, één nieuw object uit. Twee redenen:
//
// 1. CTRL+Z. De editor houdt simpelweg een rij `CvWerk`-objecten bij. Dat werkt
//    alleen als geen enkele bewerking het bestaande object aanpast.
// 2. v2 IS ALLEEN-LEZEN (zie ALLEEN_LEZEN in src/proxy.ts). Er is dus geen
//    server-action die deze regels kan afdwingen; ze moeten in de browser
//    kloppen én los te testen zijn.
// ---------------------------------------------------------------------------

/**
 * Het CV zoals het in de editor staat. Bewust één plat object (en geen losse
 * useStates): "één stap terug" moet één stap terug zijn, niet vijf.
 */
export type CvWerk = {
  /** Wat er op het vel staat. AL INGEKORT — `kortCv` is hier al overheen. */
  data: CvProfileData;
  /** Functies die (nu) niet op het CV staan, maar terug te zetten zijn. */
  verborgen: CvExperience[];
  anoniem: boolean;
  foto: boolean;
  /** Secties in volgorde; wat er niet in staat, komt niet op het CV. */
  secties: CvSectionKey[];
  /**
   * De taal van het CV: bepaalt de vaste teksten van het document (koppen,
   * "Beschikbaar:", het paginanummer — zie cv-taal.ts) en wélke teksten je op het
   * vel aan het bewerken bent.
   */
  taal: CvTaal;
  /**
   * De teksten van de ándere taal, geparkeerd terwijl je in deze taal werkt.
   * Null zolang er maar één taalversie is. Zie {@link wisselTaal}.
   */
  anderetaal: CvTeksten | null;
};

/** De inhoud van één taalversie: wat er op het vel staat, plus wat eraf is. */
export type CvTeksten = {
  data: CvProfileData;
  verborgen: CvExperience[];
};

export const LEGE_FUNCTIE: CvExperience = {
  employer: "",
  role: "",
  period: "",
  location: "",
  bullets: [""],
};
export const LEEG_CERTIFICAAT: CvCertificate = { name: "", issuer: "", year: "" };
export const LEGE_OPLEIDING: CvEducation = { school: "", degree: "", period: "" };
export const LEGE_TAAL: CvLanguage = { name: "", level: "" };

/**
 * Een bestaand CV-profiel → het beginpunt van de editor. De inkort-regels
 * draaien hier één keer; wat eraf valt komt in `verborgen` en is met
 * {@link toonFunctie} terug te zetten.
 */
export function cvWerkVan(
  data: CvProfileData,
  anoniem: boolean,
  foto: boolean,
  secties: readonly CvSectionKey[] = DEFAULT_SECTION_ORDER,
  taal: CvTaal = "nl",
): CvWerk {
  const ingekort = kortCv(data);
  return {
    data: ingekort.data,
    verborgen: ingekort.verborgen,
    anoniem,
    foto,
    secties: [...secties],
    taal,
    anderetaal: null,
  };
}

// --- De taal van het CV -----------------------------------------------------

/** Diepe kopie van één taalversie: twee talen mogen nooit dezelfde lijst delen. */
function kopieerTeksten(t: CvTeksten): CvTeksten {
  return {
    data: {
      ...t.data,
      skills: [...t.data.skills],
      languages: t.data.languages.map((l) => ({ ...l })),
      experience: t.data.experience.map((e) => ({ ...e, bullets: [...e.bullets] })),
      education: t.data.education.map((o) => ({ ...o })),
      certificates: t.data.certificates.map((c) => ({ ...c })),
    },
    verborgen: t.verborgen.map((e) => ({ ...e, bullets: [...e.bullets] })),
  };
}

/** De inhoud van de taalversie waar je nu in werkt. */
export function teksten(werk: CvWerk): CvTeksten {
  return { data: werk.data, verborgen: werk.verborgen };
}

/**
 * Omschakelen tussen Nederlands en Engels.
 *
 * De taal die je verlaat wordt geparkeerd (`anderetaal`) en komt onveranderd
 * terug als je teruggaat — ook nadat je het Engelse CV helemaal hebt omgetypt.
 * Daar is het hele mechanisme voor: een recruiter die even een Engels CV maakt,
 * mag het Nederlandse niet kwijtraken.
 *
 * De éérste keer dat je naar een taal gaat die er nog niet is, krijg je de
 * teksten van de huidige taal als beginpunt — een kopie, dus bewerken raakt het
 * origineel niet. Vertalen doet de recruiter zelf op het vel: er gaat voor een
 * Engels CV niets naar een AI- of vertaaldienst.
 */
export function wisselTaal(werk: CvWerk, taal: CvTaal): CvWerk {
  if (taal === werk.taal) return werk;
  const naar = werk.anderetaal ?? kopieerTeksten(teksten(werk));
  return {
    ...werk,
    taal,
    data: naar.data,
    verborgen: naar.verborgen,
    anderetaal: teksten(werk),
  };
}

/**
 * De Nederlandse teksten, in welke taal je ook aan het werk bent.
 *
 * Nederlands is wat er in de map staat: `CvProfile` heeft geen taalkolom, dus
 * een Engelse versie kán er niet naast bewaard worden. Zou "Opslaan in map" de
 * Engelse teksten wegschrijven, dan was het Nederlandse CV van die kandidaat
 * onomkeerbaar weg — en dat is precies wat niemand bedoelt met "even een Engels
 * CV maken". Het Engelse CV is daarom het PDF-bestand dat je downloadt.
 */
export function nederlandseTeksten(werk: CvWerk): CvTeksten {
  if (werk.taal === "nl") return teksten(werk);
  return werk.anderetaal ?? teksten(werk);
}

// --- Lijstjes: verplaatsen, weghalen, erbij ---------------------------------

/** Eén plek op of neer. Buiten de lijst → ongewijzigd (knop aan de rand). */
export function verschuif<T>(lijst: readonly T[], van: number, richting: -1 | 1): T[] {
  const naar = van + richting;
  const uit = [...lijst];
  if (van < 0 || van >= uit.length || naar < 0 || naar >= uit.length) return uit;
  [uit[van], uit[naar]] = [uit[naar], uit[van]];
  return uit;
}

export function zonder<T>(lijst: readonly T[], i: number): T[] {
  return lijst.filter((_, k) => k !== i);
}

/** Nieuw item ná positie `i`; `-1` zet het vooraan. */
export function naIndex<T>(lijst: readonly T[], i: number, item: T): T[] {
  const uit = [...lijst];
  uit.splice(Math.max(0, Math.min(uit.length, i + 1)), 0, item);
  return uit;
}

export function vervang<T>(lijst: readonly T[], i: number, item: T): T[] {
  return lijst.map((x, k) => (k === i ? item : x));
}

// --- Functies verbergen en terugzetten --------------------------------------

/**
 * Een verborgen functie terug op het CV. Onderaan de werkervaring, want de
 * weggelaten functies zijn per definitie de oudste (zie {@link kortCv}).
 */
export function toonFunctie(werk: CvWerk, i: number): CvWerk {
  const f = werk.verborgen[i];
  if (!f) return werk;
  return {
    ...werk,
    data: { ...werk.data, experience: [...werk.data.experience, f] },
    verborgen: zonder(werk.verborgen, i),
  };
}

/**
 * Een functie van het CV af. Hij wordt NIET weggegooid maar verborgen: de
 * eigenaar haalt een functie weg om het CV kort te houden, niet om hem kwijt te
 * raken — en de regel "Eerdere opdrachten" vangt hem meteen op.
 */
export function verbergFunctie(werk: CvWerk, i: number): CvWerk {
  const f = werk.data.experience[i];
  if (!f) return werk;
  return {
    ...werk,
    data: { ...werk.data, experience: zonder(werk.data.experience, i) },
    verborgen: [f, ...werk.verborgen],
  };
}

/** Alle verborgen functies in één keer terug op het CV. */
export function toonAlleFuncties(werk: CvWerk): CvWerk {
  return {
    ...werk,
    data: { ...werk.data, experience: [...werk.data.experience, ...werk.verborgen] },
    verborgen: [],
  };
}

/**
 * Wat er van de editor in de map hoort als je op "Opslaan in map" klikt: de
 * inhoud van het vel, mét de verborgen functies er weer achteraan.
 *
 * Verbergen is een keuze over dít vel — het inkorten houdt het CV op twee
 * kantjes — en geen opdracht om die opdrachten uit het profiel te gooien. Zou
 * alleen `werk.data` opgeslagen worden, dan raakte een kandidaat bij elke
 * opmaakbeurt zijn oudste werkervaring kwijt, onomkeerbaar.
 *
 * De sectievolgorde, de taal en de pasfoto-keuze blijven er bewust buiten: daar
 * heeft model CvProfile geen kolom voor (zie prisma/schema.prisma) en een
 * schemawijziging hoort niet bij deze knop. Sta je in het Engels, dan gaan dus de
 * NEDERLANDSE teksten de map in — zie {@link nederlandseTeksten}.
 */
export function cvOpslaanData(werk: CvWerk): CvProfileData {
  return toonAlleFuncties({ ...werk, ...nederlandseTeksten(werk) }).data;
}

// --- Secties: weglaten, terugzetten, verplaatsen ----------------------------

export function sectieAan(werk: CvWerk, k: CvSectionKey): boolean {
  return werk.secties.includes(k);
}

/** Hoeveel er in een sectie staat — de rail toont dat, en "leeg" is een hint. */
export function sectieAantal(werk: CvWerk, k: CvSectionKey): number {
  const d = werk.data;
  if (k === "summary") return d.summary.trim() ? 1 : 0;
  if (k === "certificates") return d.certificates.length;
  if (k === "experience") return d.experience.length;
  if (k === "education") return d.education.length;
  if (k === "skills") return d.skills.length;
  return d.languages.length;
}

/**
 * Een sectie die terugkomt, komt op zijn eigen plek terug — niet onderaan.
 * Anders zet je "Certificaten" even uit en staat hij ineens achter Opleidingen.
 *
 * "Eigen plek" = direct ná de laatste sectie die in de standaardvolgorde vóór
 * hem hoort. Dat werkt ook als de volgorde intussen is omgegooid: Certificaten
 * landt dan achter de profieltekst, waar hij ook staat als er níéts is verzet.
 */
function terugOpPlek(secties: readonly CvSectionKey[], k: CvSectionKey): CvSectionKey[] {
  const rang = (s: CvSectionKey) => DEFAULT_SECTION_ORDER.indexOf(s);
  let na = 0;
  secties.forEach((s, i) => {
    if (rang(s) < rang(k)) na = i + 1;
  });
  return [...secties.slice(0, na), k, ...secties.slice(na)];
}

export function wisselSectie(werk: CvWerk, k: CvSectionKey): CvWerk {
  const aan = sectieAan(werk, k);
  return {
    ...werk,
    secties: aan ? werk.secties.filter((s) => s !== k) : terugOpPlek(werk.secties, k),
  };
}

/**
 * Een sectie op of neer. Alleen binnen de eigen kolom: "Vaardigheden" staat in
 * de smalle zijkolom (zie ZIJ_SECTIES in cv-pdf.ts) en kan dus nooit tussen
 * "Certificaten" en "Werkervaring" belanden — daar zou hij gewoon verdwijnen.
 */
export function verschuifSectie(werk: CvWerk, k: CvSectionKey, richting: -1 | 1): CvWerk {
  const kolom = werk.secties.filter((s) => inZijkolom(s) === inZijkolom(k));
  const van = kolom.indexOf(k);
  const nieuw = verschuif(kolom, van, richting);
  if (nieuw[van] === k) return werk;
  // De andere kolom blijft staan waar hij staat: alleen de eigen kolom wordt
  // in zijn eigen volgorde teruggezet.
  const rij = [...nieuw];
  return {
    ...werk,
    secties: werk.secties.map((s) => (inZijkolom(s) === inZijkolom(k) ? (rij.shift() as CvSectionKey) : s)),
  };
}

/** Staat deze sectie in de smalle zijkolom? Moet gelijk lopen met cv-pdf.ts. */
export function inZijkolom(k: CvSectionKey): boolean {
  return k === "skills" || k === "languages";
}

/** De secties die nu niet op het CV staan — de rail biedt ze aan om terug te zetten. */
export function weggelatenSecties(werk: CvWerk): { key: CvSectionKey; label: string }[] {
  return CV_SECTIONS.filter((s) => !sectieAan(werk, s.key)).map((s) => ({ key: s.key, label: s.label }));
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
// De mappen. AFGELEID uit bestaande velden en dus niet opgeslagen: vakgebied,
// maand en de twee bijzondere mappen volgen de gegevens zelf.
//
// Zelf een map maken en er CV's in zetten kan óók — maar dat staat los van deze
// boom: `CvProfile` heeft geen mapveld, dus die indeling zit per gebruiker in
// `localStorage` (zie cv-mappen.ts, en de uitleg die de pagina erbij zet).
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
