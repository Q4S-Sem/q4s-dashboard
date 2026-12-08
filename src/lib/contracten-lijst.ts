// Pure logica achter de contractenlijst (v2): de weergaven, de statuspil, het
// dossiersignaal (contract/KvK/ID) en de periode-pil. Geen database, dus
// client-importeerbaar en los te testen.
//
// Eén regel is óf een opgesteld contract, óf een persoon die er nog géén heeft
// (dan is "Nog op te stellen" de status). Zo blijft zichtbaar van wie het
// contract ontbreekt — dat was de kern van de oude mappenlijst.

import { labelFor, CONTRACT_STATUSES } from "./domain";
import { type Toon } from "./lijst";

/** ZZP/gedetacheerd · een los contract voor een nog niet gekoppeld persoon · eigen loondienst. */
export type ContractSoort = "zzp" | "los" | "personeel";

export const SOORT_LABEL: Record<ContractSoort, string> = {
  zzp: "ZZP / gedetacheerd",
  los: "Nieuw persoon",
  personeel: "Eigen personeel",
};

export type ContractBestand = { id: string; titel: string; soort: string; href: string; wanneer: string };

export type ContractRij = {
  /** Uniek: het contract-id, of `persoon:<id>` als er nog geen contract is. */
  sleutel: string;
  contractId: string | null;
  /** Waar de regel naartoe linkt: het contract, of het dossier van de persoon. */
  href: string;
  soort: ContractSoort;
  naam: string;
  /** Bedrijfsnaam (ZZP) of functietitel (eigen personeel). */
  sub: string | null;
  kvk: string | null;
  nummer: string | null;
  /** DRAFT | FINAL | SENT | SIGNED, of null als er nog geen contract is. */
  status: string | null;
  /** Dagtarief (vrije tekst van het contract) of het maandsalaris, al opgemaakt. */
  tarief: string | null;
  /** ISO-datums van de looptijd. */
  start: string | null;
  eind: string | null;
  /** Vrije-tekst projectduur, als er geen einddatum is. */
  duur: string | null;
  /** Waar hij werkt: de derde / eindklant / het project. */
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

export const WEERGAVEN = [
  { id: "alle", label: "Alle" },
  { id: "concept", label: "Concept" },
  { id: "tekenen", label: "Te tekenen" },
  { id: "getekend", label: "Getekend" },
  { id: "loopt", label: "Loopt af" },
  { id: "zonder", label: "Zonder contract" },
] as const;
export type Weergave = (typeof WEERGAVEN)[number]["id"];

/** Binnen hoeveel dagen een contract "loopt af" heet. */
export const LOOPT_AF_DAGEN = 60;

/** Hele kalenderdagen tot een datum; negatief = al voorbij. */
export function dagenTot(iso: string, nu: Date = new Date()): number {
  const dagnummer = (d: Date) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000);
  return dagnummer(new Date(iso)) - dagnummer(nu);
}

/** Heeft deze regel een (getekend of geüpload) contract in huis? */
export function compleet(r: ContractRij): boolean {
  return r.status === "SIGNED" || r.dossier.contract;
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

/** De periode-pil: "over 12 d" als het contract afloopt, "7 d afgelopen" erna. */
export function periodePil(r: ContractRij, nu: Date = new Date()): Pil {
  if (!r.eind) return { label: r.duur?.trim() || "Geen einddatum", toon: "grijs" };
  const dagen = dagenTot(r.eind, nu);
  if (dagen < 0) return { label: `${-dagen} d afgelopen`, toon: "grijs" };
  if (dagen === 0) return { label: "loopt vandaag af", toon: "amber" };
  if (dagen <= LOOPT_AF_DAGEN) return { label: `over ${dagen} d`, toon: "amber" };
  if (dagen < 365) return { label: `over ${Math.round(dagen / 30.4)} mnd`, toon: "groen" };
  return { label: `over ${Math.floor(dagen / 365)} jaar`, toon: "groen" };
}

/** Loopt dit contract binnen 60 dagen af (en is het nog niet voorbij)? */
export function looptAf(r: ContractRij, nu: Date = new Date()): boolean {
  if (!r.eind) return false;
  const dagen = dagenTot(r.eind, nu);
  return dagen >= 0 && dagen <= LOOPT_AF_DAGEN;
}

export function inWeergave(r: ContractRij, w: Weergave, nu: Date = new Date()): boolean {
  if (w === "concept") return r.status === "DRAFT";
  if (w === "tekenen") return r.status === "FINAL" || r.status === "SENT";
  if (w === "getekend") return compleet(r);
  if (w === "loopt") return looptAf(r, nu);
  if (w === "zonder") return !compleet(r) && r.status === null;
  return true;
}

/** Hoeveel van de drie dossierstukken er zijn — voor het signaal in de lijst. */
export function dossierSignaal(r: ContractRij): Pil {
  // Bij eigen personeel vragen we alleen het contract; KvK/ID horen bij ZZP.
  if (r.soort === "personeel") {
    return r.dossier.contract ? { label: "Contract", toon: "groen" } : { label: "Geen contract", toon: "amber" };
  }
  const er = [r.dossier.contract || r.status === "SIGNED", r.dossier.kvk, r.dossier.id].filter(Boolean).length;
  if (er === 3) return { label: "3 van 3", toon: "groen" };
  if (er === 0) return { label: "0 van 3", toon: "amber" };
  return { label: `${er} van 3`, toon: "amber" };
}

/** Welke van de drie stukken ontbreken, als tekst voor een tooltip. */
export function ontbreekt(r: ContractRij): string[] {
  if (r.soort === "personeel") return r.dossier.contract ? [] : ["Contract"];
  return [
    !(r.dossier.contract || r.status === "SIGNED") && "Getekend contract",
    !r.dossier.kvk && "KvK-uittreksel",
    !r.dossier.id && "ID",
  ].filter((x): x is string => Boolean(x));
}

/** Alles waarop de zoekbalk mag matchen, als één kleine letters-string. */
export function zoekTekst(r: ContractRij): string {
  return [r.naam, r.sub, r.kvk, r.nummer, r.klant, SOORT_LABEL[r.soort], r.status ? labelFor(CONTRACT_STATUSES, r.status) : null]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** Sorteerwaarde van de periode: wat het eerst afloopt bovenaan, zonder datum onderaan. */
export function periodeRang(r: ContractRij, nu: Date = new Date()): number {
  return r.eind ? dagenTot(r.eind, nu) : Number.MAX_SAFE_INTEGER;
}

/** De totalen boven de lijst. */
export function totalen(rijen: ContractRij[], nu: Date = new Date()) {
  return {
    contracten: rijen.filter((r) => r.contractId).length,
    tekenen: rijen.filter((r) => inWeergave(r, "tekenen", nu)).length,
    zonder: rijen.filter((r) => inWeergave(r, "zonder", nu)).length,
  };
}
