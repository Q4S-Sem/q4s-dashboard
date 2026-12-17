// Pure logica achter de contractenlijst (v2): de mappen per soort document, de
// weergaven, de statuspil, het verval (einddatum + 30-dagen-drempel), het
// dossiersignaal (contract/KvK/ID) en de meldingsregel. Geen database, dus
// client-importeerbaar en los te testen.
//
// Eén regel is óf een opgesteld document, óf een persoon die er nog géén heeft
// (dan is "Nog op te stellen" de status). Zo blijft zichtbaar van wie het
// contract ontbreekt — dat was de kern van de oude mappenlijst.

import { labelFor, CONTRACT_STATUSES } from "./domain";
import { type Toon } from "./lijst";

/**
 * Waar de regel vandaan komt:
 * `zzp`/`los` = een overeenkomst van opdracht (Contract), met of zonder persoon
 * in het dashboard · `personeel` = iemand in loondienst (Employee) met zijn
 * getekende contract als dossierstuk · `offerte`/`arbeid` = een opgeslagen
 * document (DocConcept) · `klant` = het dossier van een bedrijf, met de
 * overeenkomsten die daar liggen.
 */
export type ContractSoort = "zzp" | "los" | "personeel" | "offerte" | "arbeid" | "klant";

export const SOORT_LABEL: Record<ContractSoort, string> = {
  zzp: "ZZP / gedetacheerd",
  los: "Nieuw persoon",
  personeel: "Eigen personeel",
  offerte: "Offerte",
  arbeid: "Arbeidsovereenkomst",
  klant: "Klantdossier",
};

/** Het kapitaaltje achter de naam in de lijst. ZZP is de regel → geen label. */
export const SOORT_BADGE: Record<ContractSoort, string | null> = {
  zzp: null,
  los: "nieuw persoon",
  personeel: "loondienst",
  offerte: "offerte",
  arbeid: "arbeidscontract",
  klant: "bedrijf",
};

export type ContractBestand = { id: string; titel: string; soort: string; href: string; wanneer: string };

// ---------------------------------------------------------------------------
// Dekking per plaatsing: hangt er een getekend stuk onder dit werk? Twee kanten,
// want een plaatsing heeft er twee nodig: de overeenkomst MET de persoon en de
// opdracht/overeenkomst VAN de klant. Beide worden apart beoordeeld en nooit
// afgeleid uit een los dossierstuk dat bij iets anders hoort — zie
// `dekkingVanContracten` (alleen stukken die aan DEZE plaatsing hangen) en
// `isKlantOvereenkomst` (alleen stukken uit het dossier van DEZE klant).
// ---------------------------------------------------------------------------

export type DekkingStand = "getekend" | "opgesteld" | "nakijken" | "ontbreekt";

/** Eén lopende plaatsing met beide kanten van de dekking. */
export type PlaatsingDekking = {
  id: string;
  titel: string;
  klant: string | null;
  /** Overeenkomst van opdracht met de persoon, voor déze plaatsing. */
  persoon: DekkingStand;
  /** Overeenkomst/opdracht in het dossier van déze klant. */
  klantstuk: DekkingStand;
};

/** Eén contract zoals de dekking het nodig heeft (alleen status + handtekening). */
export type DekkingStuk = { status: string | null; getekend: boolean };

/**
 * De stand van één kant: getekend telt alleen als het stuk zelf getekend is (of
 * er een getekend exemplaar aan hangt). Een concept/verstuurd stuk is
 * "opgesteld" — zichtbaar werk, maar nog geen dekking.
 */
export function dekkingVanContracten(stukken: readonly DekkingStuk[]): DekkingStand {
  if (stukken.some((s) => s.status === "SIGNED" || s.getekend)) return "getekend";
  return stukken.length > 0 ? "opgesteld" : "ontbreekt";
}

export const DEKKING_LABEL: Record<DekkingStand, string> = {
  getekend: "getekend",
  nakijken: "in dossier · controleer",
  opgesteld: "opgesteld, nog niet getekend",
  ontbreekt: "ontbreekt",
};

export function dekkingPil(stand: DekkingStand): Pil {
  return {
    label: DEKKING_LABEL[stand],
    toon: stand === "getekend" ? "groen" : stand === "ontbreekt" ? "rood" : "amber",
  };
}

/**
 * Lijkt dit stuk in een klantdossier een overeenkomst/opdracht te zijn?
 * `ClientDocument` kent geen categorie, dus de titel is het enige houvast. Bewust
 * nauw: een urenstaat of factuur in hetzelfde dossier mag nooit als
 * klantcontract doorgaan.
 */
export function isKlantOvereenkomst(titel: string): boolean {
  return /\b(contract|overeenkomst|opdracht|opdrachtbevestiging|raamovereenkomst|inhuur|purchase ?order)/i.test(
    titel,
  );
}

/** Hoeveel lopende plaatsingen missen aan één of beide kanten een getekend stuk. */
export function plaatsingGaten(plaatsingen: readonly PlaatsingDekking[]): number {
  return plaatsingen.filter((p) => p.persoon !== "getekend" || p.klantstuk !== "getekend").length;
}

export type ContractRij = {
  /** Uniek: het contract-id, of `persoon:<id>` als er nog geen contract is. */
  sleutel: string;
  contractId: string | null;
  /** Waar de regel naartoe linkt: het document, of het dossier van de persoon. */
  href: string;
  soort: ContractSoort;
  naam: string;
  /** Bedrijfsnaam (ZZP), functietitel (loondienst) of het onderwerp (offerte). */
  sub: string | null;
  kvk: string | null;
  nummer: string | null;
  /** DRAFT | FINAL | SENT | SIGNED, of null als er nog geen document is. */
  status: string | null;
  /** Dagtarief/uurtarief (vrije tekst) of het salaris, al opgemaakt. */
  tarief: string | null;
  /** ISO-datums van de looptijd. */
  start: string | null;
  eind: string | null;
  /** Vrije-tekst projectduur, als er geen einddatum is. */
  duur: string | null;
  /** Waar het werk zit: de derde / eindklant / het project / de klant. */
  klant: string | null;
  /** Dossierstukken van deze persoon: getekend of geüpload contract, KvK-uittreksel, ID. */
  dossier: { contract: boolean; kvk: boolean; id: boolean };
  /** Opgevolgd door een nieuwer stuk voor dezelfde persoon en plaatsing → archief. */
  vervangen: boolean;
  /** Lopende plaatsingen onder deze regel, met de dekking aan beide kanten. */
  plaatsingen: PlaatsingDekking[];
  /** Bestanden die je direct kunt openen. */
  bestanden: ContractBestand[];
  /** Nieuw contract, al voor-ingevuld met zijn gegevens (GET-pagina). */
  nieuwHref: string | null;
  /** Waar je een bestand kunt uploaden (GET-pagina), als die er is. */
  uploadHref: string | null;
  laatsteWijziging: string;
};

// ---------------------------------------------------------------------------
// De mappen: waar het stuk hoort, niet wat voor soort het is. Personen en
// bedrijven zijn de twee dossiers die de eigenaar bijhoudt; offertes staan apart
// omdat ze nog geen afspraak zijn, en het archief vangt wat niet meer geldt.
// ---------------------------------------------------------------------------

export type ContractMap = "personen" | "bedrijven" | "offertes" | "archief";

export const MAPPEN = [
  {
    id: "personen",
    label: "Personen",
    uitleg: "ZZP'ers, gedetacheerden en loondienst",
    /** Waarop de regels binnen deze map gebundeld worden. */
    groepKop: "Persoon",
  },
  {
    id: "bedrijven",
    label: "Bedrijven",
    uitleg: "Klantdossiers met hun overeenkomsten",
    groepKop: "Bedrijf",
  },
  {
    id: "offertes",
    label: "Offertes",
    uitleg: "Aanbiedingen, nog geen afspraak",
    groepKop: "Bedrijf",
  },
  {
    id: "archief",
    label: "Archief",
    uitleg: "Verlopen of vervangen door een nieuwer stuk",
    groepKop: "Persoon",
  },
] as const;
export type MapOptie = (typeof MAPPEN)[number];

const MAP_VAN_SOORT: Record<ContractSoort, ContractMap> = {
  zzp: "personen",
  los: "personen",
  personeel: "personen",
  arbeid: "personen",
  offerte: "offertes",
  klant: "bedrijven",
};

/**
 * Hoort dit stuk in het archief? Alleen als het niet meer geldt: de einddatum is
 * voorbij, of er ligt een nieuwer stuk voor dezelfde persoon en plaatsing. Een
 * lopend contract dat al een jaar niet is aangeraakt is NIET oud genoeg — dat
 * blijft gewoon in zijn eigen map staan.
 */
export function isArchief(
  r: Pick<ContractRij, "eind" | "vervangen">,
  nu: Date = new Date(),
): boolean {
  return r.vervangen || vervalStand(r, nu) === "verlopen";
}

/** In welke map deze regel hoort. Het archief gaat vóór de eigen map. */
export function mapVan(
  r: Pick<ContractRij, "soort" | "eind" | "vervangen">,
  nu: Date = new Date(),
): ContractMap {
  return isArchief(r, nu) ? "archief" : MAP_VAN_SOORT[r.soort];
}

/** De oude mapnamen uit gedeelde links en bladwijzers (?map=overeenkomst). */
const OUDE_MAPPEN: Record<string, ContractMap> = {
  overeenkomst: "personen",
  arbeidsovereenkomst: "personen",
  offerte: "offertes",
};

export function isMap(v: string | null | undefined): v is ContractMap {
  return MAPPEN.some((m) => m.id === v);
}

/** De map uit de URL, met de oude namen vertaald zodat links blijven werken. */
export function mapUitUrl(v: string | null | undefined): ContractMap | null {
  if (isMap(v)) return v;
  return (v ? OUDE_MAPPEN[v] : null) ?? null;
}

/**
 * De groepskop binnen een map: de persoon zelf (personen en archief) of het
 * bedrijf (bedrijven en offertes). Zonder klant valt een offerte terug op het
 * onderwerp van de regel.
 */
export function groepVan(r: ContractRij, nu: Date = new Date()): string {
  const map = mapVan(r, nu);
  if (map === "bedrijven") return r.naam.trim() || "Zonder naam";
  if (map === "offertes") return r.klant?.trim() || r.sub?.trim() || "Zonder klant";
  return r.naam.trim() || "Zonder naam";
}

/**
 * Welke stukken zijn opgevolgd door een nieuwer exemplaar voor dezelfde persoon
 * én dezelfde plaatsing? Alleen stukken die écht gelden tellen mee: een concept
 * vervangt niets, want dat is nog niet afgesproken.
 */
export type ContractVolgorde = {
  id: string;
  /** Wat één reeks is: persoon + plaatsing. Verschillend werk = eigen reeks. */
  reeks: string;
  status: string | null;
  /** Waarop de volgorde bepaald wordt (startdatum, anders aanmaakdatum). */
  vanaf: string;
};

export function vervangenIds(stukken: readonly ContractVolgorde[]): Set<string> {
  const uit = new Set<string>();
  const perReeks = new Map<string, ContractVolgorde[]>();
  for (const s of stukken) {
    if (s.status === "DRAFT" || s.status === null) continue;
    const lijst = perReeks.get(s.reeks);
    if (lijst) lijst.push(s);
    else perReeks.set(s.reeks, [s]);
  }
  for (const lijst of perReeks.values()) {
    if (lijst.length < 2) continue;
    // Het nieuwste stuk blijft staan; alles daarvóór is opgevolgd. Zelfde datum?
    // Dan wint het getekende exemplaar — nooit een getekend stuk archiveren
    // omdat er toevallig een tweede met dezelfde startdatum naast ligt.
    const nieuwste = lijst.reduce((a, b) =>
      b.vanaf !== a.vanaf ? (b.vanaf > a.vanaf ? b : a) : b.status === "SIGNED" && a.status !== "SIGNED" ? b : a,
    );
    for (const s of lijst) if (s.id !== nieuwste.id && nieuwste.status === "SIGNED" && (s.status !== "SIGNED" || s.vanaf < nieuwste.vanaf)) uit.add(s.id);
  }
  return uit;
}

// ---------------------------------------------------------------------------
// De ronde op "Nieuw contract": in welke fase een opgesteld stuk zit. Dat is
// iets anders dan de mappen hierboven — die gaan over het sóórt document.
// ---------------------------------------------------------------------------

export type Fase = "concepten" | "klaar" | "wacht" | "getekend";

export const FASES = [
  { id: "concepten", label: "Concepten", uitleg: "Nog niet af — klik om verder te gaan." },
  { id: "klaar", label: "Te versturen", uitleg: "Stuur het zelf op (mail) en zet het dan op Verstuurd." },
  {
    id: "wacht",
    label: "Te tekenen",
    uitleg: "Verstuurd. Komt het getekend terug, upload het: het wordt één pakket in het dossier.",
  },
  { id: "getekend", label: "Getekend", uitleg: "Getekend terug en bewaard bij de juiste persoon of klant." },
] as const;

export function isFase(v: string | null | undefined): v is Fase {
  return FASES.some((f) => f.id === v);
}

/**
 * In welke fase een document zit. `READY` (een opgeslagen offerte of
 * arbeidsovereenkomst) en `FINAL` (een overeenkomst) betekenen hetzelfde:
 * klaar om te versturen.
 */
export function faseVan(status: string | null | undefined): Fase {
  if (status === "SIGNED") return "getekend";
  if (status === "SENT") return "wacht";
  if (status === "DRAFT") return "concepten";
  return "klaar";
}

/** De toon van de fasepil: getekend is af, de rest wacht nog op werk. */
export function faseToon(f: Fase): Toon {
  return f === "getekend" ? "groen" : f === "concepten" ? "grijs" : "amber";
}

/**
 * Welke fase open staat als de URL er geen noemt: de eerste waar nog werk ligt
 * (getekend is geen werk), en anders "klaar om te versturen".
 */
export function beginFase(gekozen: string | null | undefined, aantal: (f: Fase) => number): Fase {
  if (isFase(gekozen)) return gekozen;
  return FASES.find((f) => f.id !== "getekend" && aantal(f.id) > 0)?.id ?? "klaar";
}

export const WEERGAVEN = [
  { id: "alle", label: "Alle" },
  { id: "vervalt", label: "Verloopt" }, // = binnen 30 dagen (of al verlopen)
  { id: "concept", label: "Concept" },
  { id: "tekenen", label: "Te tekenen" },
  { id: "getekend", label: "Getekend" },
  { id: "zonder", label: "Zonder contract" },
] as const;
export type Weergave = (typeof WEERGAVEN)[number]["id"];

export function isWeergave(v: string | null | undefined): v is Weergave {
  return WEERGAVEN.some((w) => w.id === v);
}

/** Hoeveel dagen vóór de einddatum we waarschuwen — in de lijst én in de meldingen. */
export const VERVAL_WAARSCHUWING_DAGEN = 30;

/** Hele kalenderdagen tot een datum; negatief = al voorbij. */
export function dagenTot(iso: string, nu: Date = new Date()): number {
  const dagnummer = (d: Date) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000);
  return dagnummer(new Date(iso)) - dagnummer(nu);
}

/**
 * Een met de hand getypte datum ("31-10-2027", "31/10/2027", "2027-10-31") als
 * ISO-datum; onleesbaar of onmogelijk → null. Een arbeidsovereenkomst bewaart
 * zijn einddatum als vrije tekst, dus zonder dit zie je daar geen verval.
 */
export function vrijeDatum(tekst: string | null | undefined): string | null {
  const t = (tekst ?? "").trim();
  const nl = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(t);
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  const [jaar, maand, dag] = nl
    ? [Number(nl[3]), Number(nl[2]), Number(nl[1])]
    : iso
      ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
      : [0, 0, 0];
  if (!jaar) return null;
  const d = new Date(jaar, maand - 1, dag);
  // 31-02-2027 bestaat niet: dan rolt de datum door naar maart → afkeuren.
  if (d.getFullYear() !== jaar || d.getMonth() !== maand - 1 || d.getDate() !== dag) return null;
  return d.toISOString();
}

/**
 * De ingevulde velden van een opgeslagen offerte/arbeidsovereenkomst:
 * `DocConcept.data` is een JSON-string. Kapot of geen object → leeg, want een
 * lijst mag nooit omvallen op één raar document.
 */
export function docWaarden(data: string): Record<string, string> {
  try {
    const w: unknown = JSON.parse(data);
    return w !== null && typeof w === "object" && !Array.isArray(w) ? (w as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/**
 * Is deze regel zélf een opgesteld stuk (en dus geen persoon- of bedrijfsregel
 * die laat zien dat er nog niets ligt)? Bepaalt of de dossierstukken van die
 * persoon iets over DEZE regel zeggen: bij een opgesteld stuk telt alleen zijn
 * eigen status mee. Anders maakte één oud contract in het dossier élk concept
 * van die persoon "getekend" — precies de valse meldingen die we niet willen.
 */
export function isOpgesteld(r: Pick<ContractRij, "contractId" | "soort">): boolean {
  return r.contractId !== null || r.soort === "offerte" || r.soort === "arbeid";
}

/** Heeft deze regel een (getekend of geüpload) contract in huis? */
export function compleet(r: ContractRij): boolean {
  return r.status === "SIGNED" || (!isOpgesteld(r) && r.dossier.contract);
}

/**
 * Lijkt dit stuk nú te gelden? Getekend of verstuurd — en bij een persoon- of
 * bedrijfsregel: er ligt een getekend exemplaar in het dossier. Een concept dat
 * verloopt is geen alarm, ook niet als er elders in het dossier een contract ligt.
 */
export function geldend(r: Pick<ContractRij, "status" | "dossier" | "contractId" | "soort">): boolean {
  return r.status === "SIGNED" || r.status === "SENT" || (!isOpgesteld(r) && r.dossier.contract);
}

export type Pil = { label: string; toon: Toon };

/**
 * De statuspil. Concept/definitief/verstuurd zijn "nog niet klaar" (amber),
 * getekend is groen, en zonder contract blijft het grijs — of amber bij eigen
 * personeel, want daar hóórt een getekend contract in het dossier te zitten.
 */
export function statusPil(r: ContractRij): Pil {
  if (r.status === "SIGNED") return { label: "Getekend", toon: "groen" };
  if (r.status) return { label: labelFor(CONTRACT_STATUSES, r.status), toon: "amber" };
  if (r.dossier.contract) return { label: r.soort === "klant" ? "In dossier" : "Geüpload", toon: "amber" };
  return r.soort === "personeel" || r.soort === "klant"
    ? { label: "Contract ontbreekt", toon: "amber" }
    : { label: "Nog op te stellen", toon: "grijs" };
}

// ---------------------------------------------------------------------------
// Verval: wanneer loopt het af, en moet er iemand naar kijken?
// ---------------------------------------------------------------------------

/** `geen` = onbepaalde tijd of geen einddatum bekend. */
export type VervalStand = "geen" | "verlopen" | "binnenkort" | "later";

export function vervalStand(r: Pick<ContractRij, "eind">, nu: Date = new Date()): VervalStand {
  if (!r.eind) return "geen";
  const dagen = dagenTot(r.eind, nu);
  if (dagen < 0) return "verlopen";
  return dagen <= VERVAL_WAARSCHUWING_DAGEN ? "binnenkort" : "later";
}

/** De vervalpil: rood als het voorbij is, amber binnen 30 dagen, anders rustig. */
export function vervalPil(r: Pick<ContractRij, "eind" | "duur">, nu: Date = new Date()): Pil {
  const stand = vervalStand(r, nu);
  if (stand === "geen") return { label: r.duur?.trim() || "Geen einddatum", toon: "grijs" };
  const dagen = dagenTot(r.eind!, nu);
  if (stand === "verlopen") return { label: "verlopen", toon: "rood" };
  if (stand === "binnenkort") return { label: dagen === 0 ? "vervalt vandaag" : `over ${dagen} d`, toon: "amber" };
  if (dagen < 365) return { label: `over ${Math.round(dagen / 30.4)} mnd`, toon: "groen" };
  return { label: `over ${Math.floor(dagen / 365)} jaar`, toon: "groen" };
}

/** Vervalt dit binnen 30 dagen (en is het nog niet voorbij)? */
export function vervaltBinnenkort(r: Pick<ContractRij, "eind">, nu: Date = new Date()): boolean {
  return vervalStand(r, nu) === "binnenkort";
}

/** Al over de einddatum, terwijl het stuk nog lijkt te gelden → rood. */
export function verlopenEnGeldend(r: ContractRij, nu: Date = new Date()): boolean {
  return vervalStand(r, nu) === "verlopen" && geldend(r);
}

/** Wat in de weergave "Verloopt binnen 30 dagen" hoort: bijna om, of al om. */
export function vraagtAandacht(r: ContractRij, nu: Date = new Date()): boolean {
  return vervaltBinnenkort(r, nu) || verlopenEnGeldend(r, nu);
}

export function inWeergave(r: ContractRij, w: Weergave, nu: Date = new Date()): boolean {
  if (w === "concept") return r.status === "DRAFT";
  if (w === "tekenen") return r.status === "FINAL" || r.status === "SENT";
  if (w === "getekend") return r.status === "SIGNED";
  if (w === "vervalt") return vraagtAandacht(r, nu);
  if (w === "zonder") return !compleet(r) && r.status === null;
  return true;
}

/** Hoeveel van de drie dossierstukken er zijn — voor het signaal in de lijst. */
export function dossierSignaal(r: ContractRij): Pil {
  // Een klantdossier kent maar één eis: ligt de overeenkomst met dit bedrijf er?
  if (r.soort === "klant") {
    return r.dossier.contract
      ? { label: `${r.bestanden.length} ${r.bestanden.length === 1 ? "stuk" : "stukken"}`, toon: "groen" }
      : { label: "Geen overeenkomst", toon: "amber" };
  }
  // Bij eigen personeel vragen we alleen het contract; KvK/ID horen bij ZZP.
  if (r.soort === "personeel") {
    return r.dossier.contract ? { label: "Contract", toon: "groen" } : { label: "Geen contract", toon: "amber" };
  }
  // Een opgeslagen offerte/arbeidsovereenkomst: het gaat alleen om het
  // getekende exemplaar, en zolang hij niet verstuurd is valt er niets te missen.
  if (r.soort === "offerte" || r.soort === "arbeid") {
    if (r.dossier.contract) return { label: "Getekend pakket", toon: "groen" };
    return r.status === "SENT"
      ? { label: "Wacht op handtekening", toon: "amber" }
      : { label: "Nog niet verstuurd", toon: "grijs" };
  }
  const er = [r.dossier.contract || r.status === "SIGNED", r.dossier.kvk, r.dossier.id].filter(Boolean).length;
  if (er === 3) return { label: "3 van 3", toon: "groen" };
  if (er === 0) return { label: "0 van 3", toon: "amber" };
  return { label: `${er} van 3`, toon: "amber" };
}

/** Welke van de stukken ontbreken, als tekst voor een tooltip. */
export function ontbreekt(r: ContractRij): string[] {
  if (r.soort === "klant") return r.dossier.contract ? [] : ["Getekende overeenkomst met dit bedrijf"];
  if (r.soort === "personeel") return r.dossier.contract ? [] : ["Contract"];
  if (r.soort === "offerte" || r.soort === "arbeid") return r.dossier.contract ? [] : ["Getekend exemplaar"];
  return [
    !(r.dossier.contract || r.status === "SIGNED") && "Getekend contract",
    !r.dossier.kvk && "KvK-uittreksel",
    !r.dossier.id && "ID",
  ].filter((x): x is string => Boolean(x));
}

/** Wat er in de tarief-kolom staat, per soort document. */
export function tariefLabel(soort: ContractSoort): string {
  if (soort === "personeel" || soort === "arbeid") return "Salaris";
  if (soort === "offerte") return "Uurtarief";
  if (soort === "klant") return "Tarief";
  return "Dagtarief";
}

/** Alles waarop de zoekbalk mag matchen, als één kleine letters-string. */
export function zoekTekst(r: ContractRij): string {
  return [r.naam, r.sub, r.kvk, r.nummer, r.klant, SOORT_LABEL[r.soort], r.status ? labelFor(CONTRACT_STATUSES, r.status) : null]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** Sorteerwaarde van het verval: wat het eerst afloopt bovenaan, zonder datum onderaan. */
export function vervalRang(r: ContractRij, nu: Date = new Date()): number {
  return r.eind ? dagenTot(r.eind, nu) : Number.MAX_SAFE_INTEGER;
}

/**
 * Zit er een echt stuk achter deze regel? Een opgestelde overeenkomst, een
 * opgeslagen offerte/arbeidsovereenkomst of een geüpload exemplaar — en dus
 * niet een persoon bij wie het contract nog "op te stellen" is.
 */
export function isDocument(r: ContractRij): boolean {
  return r.contractId !== null || r.soort === "offerte" || r.soort === "arbeid" || r.dossier.contract;
}

export type VervalTeller = { binnenkort: number; verlopen: number };

/** Hoeveel er bijna om zijn en hoeveel er al om zijn — voor een kop of tegel. */
export function vervalTellers(rijen: readonly ContractRij[], nu: Date = new Date()): VervalTeller {
  return {
    binnenkort: rijen.filter((r) => vervaltBinnenkort(r, nu)).length,
    verlopen: rijen.filter((r) => verlopenEnGeldend(r, nu)).length,
  };
}

export type MapTeller = VervalTeller & { aantal: number };

/** Per map: hoeveel erin zitten, hoeveel bijna om zijn en hoeveel al om zijn. */
export function mapTellers(rijen: readonly ContractRij[], nu: Date = new Date()): Record<ContractMap, MapTeller> {
  const leeg = (): MapTeller => ({ aantal: 0, binnenkort: 0, verlopen: 0 });
  const uit: Record<ContractMap, MapTeller> = {
    personen: leeg(),
    bedrijven: leeg(),
    offertes: leeg(),
    archief: leeg(),
  };
  for (const r of rijen) {
    const t = uit[mapVan(r, nu)];
    t.aantal += 1;
    if (vervaltBinnenkort(r, nu)) t.binnenkort += 1;
    if (verlopenEnGeldend(r, nu)) t.verlopen += 1;
  }
  return uit;
}

/** De totalen boven de lijst. */
export function totalen(rijen: readonly ContractRij[], nu: Date = new Date()) {
  return {
    documenten: rijen.filter(isDocument).length,
    tekenen: rijen.filter((r) => inWeergave(r, "tekenen", nu)).length,
    zonder: rijen.filter((r) => inWeergave(r, "zonder", nu)).length,
    ...vervalTellers(rijen, nu),
  };
}

// ---------------------------------------------------------------------------
// De melding "Contract vervalt" (het belletje rechtsboven). Puur, zodat de
// 30-dagen-grens op één plek staat en getest is; `src/lib/notifications.ts`
// haalt de stukken op en geeft ze hieronder door.
// ---------------------------------------------------------------------------

/** Eén document zoals de melding het nodig heeft. */
export type VervalItem = { href: string; eind: string | null; geldend: boolean };

/** Waar de melding naartoe gaat als er meerdere stukken aflopen. */
export const VERVAL_LIJST_HREF = "/contracten?weergave=vervalt";

/**
 * Wat er binnen 30 dagen vervalt (`binnenkort`) en wat al verlopen is terwijl
 * het nog lijkt te gelden (`verlopen`). Concepten tellen niet mee: die gelden
 * nog niet. Is het er maar één, dan linkt de melding naar dat stuk zelf.
 */
export function vervalMelding(items: readonly VervalItem[], nu: Date = new Date()) {
  const lopend = items.filter((i) => i.geldend && i.eind);
  const verlopen = lopend.filter((i) => dagenTot(i.eind!, nu) < 0);
  const binnenkort = lopend.filter((i) => vervaltBinnenkort(i, nu));
  const beide = [...verlopen, ...binnenkort];
  return {
    verlopen: verlopen.length,
    binnenkort: binnenkort.length,
    href: beide.length === 1 ? beide[0].href : VERVAL_LIJST_HREF,
  };
}
