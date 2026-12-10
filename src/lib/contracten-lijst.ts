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
 * document (DocConcept).
 */
export type ContractSoort = "zzp" | "los" | "personeel" | "offerte" | "arbeid";

export const SOORT_LABEL: Record<ContractSoort, string> = {
  zzp: "ZZP / gedetacheerd",
  los: "Nieuw persoon",
  personeel: "Eigen personeel",
  offerte: "Offerte",
  arbeid: "Arbeidsovereenkomst",
};

/** Het kapitaaltje achter de naam in de lijst. ZZP is de regel → geen label. */
export const SOORT_BADGE: Record<ContractSoort, string | null> = {
  zzp: null,
  los: "nieuw persoon",
  personeel: "loondienst",
  offerte: "offerte",
  arbeid: "arbeidscontract",
};

export type ContractBestand = { id: string; titel: string; soort: string; href: string; wanneer: string };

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
  /** Bestanden die je direct kunt openen. */
  bestanden: ContractBestand[];
  /** Nieuw contract, al voor-ingevuld met zijn gegevens (GET-pagina). */
  nieuwHref: string | null;
  /** Waar je een bestand kunt uploaden (GET-pagina), als die er is. */
  uploadHref: string | null;
  laatsteWijziging: string;
};

// ---------------------------------------------------------------------------
// De mappen: één per soort document, want dat is hoe de eigenaar ze bewaart.
// ---------------------------------------------------------------------------

export type ContractMap = "overeenkomst" | "offerte" | "arbeidsovereenkomst";

export const MAPPEN = [
  {
    id: "overeenkomst",
    label: "Overeenkomsten van opdracht",
    uitleg: "ZZP'ers en gedetacheerden",
    /** Waarop de regels binnen deze map gebundeld worden. */
    groepKop: "Klant / project",
  },
  {
    id: "offerte",
    label: "Offertes",
    uitleg: "Aanbiedingen aan bedrijven en klanten",
    groepKop: "Bedrijf",
  },
  {
    id: "arbeidsovereenkomst",
    label: "Arbeidsovereenkomsten",
    uitleg: "Mensen in loondienst",
    groepKop: "Persoon",
  },
] as const;
export type MapOptie = (typeof MAPPEN)[number];

const MAP_VAN_SOORT: Record<ContractSoort, ContractMap> = {
  zzp: "overeenkomst",
  los: "overeenkomst",
  personeel: "arbeidsovereenkomst",
  offerte: "offerte",
  arbeid: "arbeidsovereenkomst",
};

/** In welke map deze regel hoort. */
export function mapVan(r: Pick<ContractRij, "soort">): ContractMap {
  return MAP_VAN_SOORT[r.soort];
}

export function isMap(v: string | null | undefined): v is ContractMap {
  return MAPPEN.some((m) => m.id === v);
}

/**
 * De groepskop binnen een map: het bedrijf waar het werk zit (overeenkomsten en
 * offertes) of de persoon zelf (arbeidsovereenkomsten). Zonder klant valt een
 * overeenkomst terug op het bedrijf van de opdrachtnemer.
 */
export function groepVan(r: ContractRij): string {
  if (mapVan(r) === "arbeidsovereenkomst") return r.naam.trim() || "Zonder naam";
  return r.klant?.trim() || r.sub?.trim() || "Zonder klant";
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

/** Heeft deze regel een (getekend of geüpload) contract in huis? */
export function compleet(r: ContractRij): boolean {
  return r.status === "SIGNED" || r.dossier.contract;
}

/**
 * Lijkt dit stuk nú te gelden? Getekend of verstuurd, of er ligt een getekend
 * exemplaar in het dossier. Een concept dat verloopt is geen alarm.
 */
export function geldend(r: Pick<ContractRij, "status" | "dossier">): boolean {
  return r.status === "SIGNED" || r.status === "SENT" || r.dossier.contract;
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
  if (r.dossier.contract) return { label: "Geüpload", toon: "groen" };
  return r.soort === "personeel"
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
  if (w === "getekend") return compleet(r);
  if (w === "vervalt") return vraagtAandacht(r, nu);
  if (w === "zonder") return !compleet(r) && r.status === null;
  return true;
}

/** Hoeveel van de drie dossierstukken er zijn — voor het signaal in de lijst. */
export function dossierSignaal(r: ContractRij): Pil {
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
    overeenkomst: leeg(),
    offerte: leeg(),
    arbeidsovereenkomst: leeg(),
  };
  for (const r of rijen) {
    const t = uit[mapVan(r)];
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
