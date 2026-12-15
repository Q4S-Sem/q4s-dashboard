/**
 * De indeling van de twee lijstschermen van de facturatie: Verkoopfacturen
 * (/facturatie/verkoop) en Inkoop & betalingen (/facturatie/inkoop).
 *
 * PUUR — geen database, geen React. De tabbladen, hun tellers en de bulkacties
 * op de server draaien exact dezelfde predicaten, zodat "wat je ziet" en "wat er
 * gebeurt" nooit uit elkaar kunnen lopen.
 *
 * Er wordt hier NIETS besloten over geld of status: dit bestand sorteert alleen
 * bestaande rijen in bakjes.
 */

import { urenWijkenAf, type TimesheetFactuurInvoer, type TimesheetKoppeling } from "./inkoop-timesheet";
import type { Toon } from "./lijst";

// ===========================================================================
// Verkoopfacturen
// ===========================================================================

export type VerkoopTab =
  | "alles"
  | "concept"
  | "klaar"
  | "verzonden"
  | "telaat"
  | "betaald"
  | "geannuleerd";

/** De tabbladen in schermvolgorde, met hun Nederlandse label. */
export const VERKOOP_TABS: { key: VerkoopTab; label: string }[] = [
  { key: "alles", label: "Alles" },
  { key: "concept", label: "Concept" },
  { key: "klaar", label: "Klaar om te verzenden" },
  { key: "verzonden", label: "Verzonden" },
  { key: "telaat", label: "Te laat" },
  { key: "betaald", label: "Betaald" },
  { key: "geannuleerd", label: "Geannuleerd" },
];

/** Alleen de ruwe status en de vervaldatum bepalen in welk bakje een factuur valt. */
export type VerkoopRij = {
  /** De RUWE status uit de database: DRAFT | READY | SENT | PAID | CANCELLED. */
  status: string;
  dueDate: Date | string;
};

function tijd(value: Date | string): number {
  const t = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(t) ? t : 0;
}

/**
 * Te laat = verstuurd naar de klant én de vervaldatum is gepasseerd. Een concept
 * of een betaalde factuur is nooit te laat: daar valt niets te innen.
 */
export function isVerkoopTeLaat(row: VerkoopRij, now: Date): boolean {
  return row.status === "SENT" && tijd(row.dueDate) < now.getTime();
}

/**
 * De status zoals hij op het scherm hoort te staan: een verstuurde factuur over
 * de vervaldatum leest als "OVERDUE". Voor de badge, nooit voor een actie — die
 * kijken altijd naar de ruwe status.
 */
export function verkoopWeergaveStatus(row: VerkoopRij, now: Date): string {
  return isVerkoopTeLaat(row, now) ? "OVERDUE" : row.status;
}

/**
 * Hoort deze factuur bij dit tabblad? "Te laat" is bewust een DOORSNEDE van
 * "Verzonden" (dezelfde factuur staat in allebei) — zo mis je een te late
 * factuur niet doordat je op Verzonden klikt, en zie je hem apart als je er
 * achteraan wilt.
 */
export function hoortBijVerkoopTab(row: VerkoopRij, tab: VerkoopTab, now: Date): boolean {
  switch (tab) {
    case "alles":
      return true;
    case "concept":
      return row.status === "DRAFT";
    case "klaar":
      return row.status === "READY";
    case "verzonden":
      return row.status === "SENT";
    case "telaat":
      return isVerkoopTeLaat(row, now);
    case "betaald":
      return row.status === "PAID";
    case "geannuleerd":
      return row.status === "CANCELLED";
  }
}

/** Het aantal per tabblad — precies wat `hoortBijVerkoopTab` zou tonen. */
export function verkoopTellingen<T extends VerkoopRij>(
  rows: T[],
  now: Date,
): Record<VerkoopTab, number> {
  const out = {} as Record<VerkoopTab, number>;
  for (const tab of VERKOOP_TABS) {
    out[tab.key] = rows.filter((r) => hoortBijVerkoopTab(r, tab.key, now)).length;
  }
  return out;
}

// ===========================================================================
// Inkoop (de facturen die ZZP'ers zelf sturen)
// ===========================================================================

export type InkoopBucket = "controleren" | "tebetalen" | "betaald" | "afwijking";
export type InkoopTab = "alles" | InkoopBucket | "declaraties";

export const INKOOP_TABS: { key: InkoopTab; label: string }[] = [
  { key: "controleren", label: "Te controleren" },
  { key: "tebetalen", label: "Te betalen" },
  { key: "betaald", label: "Betaald" },
  { key: "afwijking", label: "Afwijking" },
  { key: "alles", label: "Alle facturen" },
  { key: "declaraties", label: "Declaraties" },
];

export type InkoopRij = {
  /** NEW | APPROVED | PAID | DISPUTED. */
  status: string;
  /** Klopt het bedrag met de urenstaat? null = (nog) niet te vergelijken. */
  matched: boolean | null;
};

/**
 * Elke ontvangen factuur zit in PRECIES ÉÉN bakje. De live vergelijking met de
 * urenstaat (`matched`, berekend in src/lib/received-invoices.ts) is leidend
 * bóven de opgeslagen status: een factuur die weer klopt schuift vanzelf naar
 * "te betalen", en een betaalde factuur valt nooit terug naar een afwijking.
 *
 *   PAID                           → betaald      (eindstation)
 *   DISPUTED, of matched === false → afwijking    (wacht op een nieuwe factuur)
 *   APPROVED                       → tebetalen    (goedgekeurd, mag naar SEPA)
 *   anders (NEW / geen periode)    → controleren  (eerst nakijken)
 */
export function inkoopBucket(row: InkoopRij): InkoopBucket {
  if (row.status === "PAID") return "betaald";
  if (row.status === "DISPUTED" || row.matched === false) return "afwijking";
  if (row.status === "APPROVED") return "tebetalen";
  return "controleren";
}

export function hoortBijInkoopTab(row: InkoopRij, tab: InkoopTab): boolean {
  if (tab === "declaraties") return false;
  if (tab === "alles") return true;
  return inkoopBucket(row) === tab;
}

/** Het aantal per tabblad. Declaraties tellen hier niet mee (andere bron). */
export function inkoopTellingen<T extends InkoopRij>(rows: T[]): Record<InkoopBucket | "alles", number> {
  return {
    alles: rows.length,
    controleren: rows.filter((r) => inkoopBucket(r) === "controleren").length,
    tebetalen: rows.filter((r) => inkoopBucket(r) === "tebetalen").length,
    betaald: rows.filter((r) => inkoopBucket(r) === "betaald").length,
    afwijking: rows.filter((r) => inkoopBucket(r) === "afwijking").length,
  };
}

/**
 * Mag deze ontvangen factuur mee in het SEPA-bestand? Alleen een goedgekeurde
 * factuur die ook écht klopt — een afwijking los je eerst op. Dit spiegelt wat
 * `buildSepaForPayables` (betalingen.ts) ophaalt, zodat de knop nooit meer belooft
 * dan er daadwerkelijk in het bestand komt.
 */
export function isInkoopBetaalbaar(row: InkoopRij): boolean {
  return inkoopBucket(row) === "tebetalen";
}

// ===========================================================================
// Vervaldatum als mensentaal ("over 5 dagen", "10 dagen te laat")
// ===========================================================================

export type VervalLabel = { tekst: string; toon: "rood" | "oranje" | "grijs" | "groen" };

const DAG = 86_400_000;
function dagNummer(d: Date): number {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAG);
}

/**
 * Hoe staat het met de betaling? Betaald → "betaald"; anders afstand tot de
 * vervaldatum in hele kalenderdagen. Binnen 3 dagen = oranje, daarna rood.
 */
export function vervalLabel(dueDate: Date | string | null, betaald: boolean, now: Date): VervalLabel {
  if (betaald) return { tekst: "betaald", toon: "groen" };
  if (!dueDate) return { tekst: "geen vervaldatum", toon: "grijs" };
  const dagen = dagNummer(new Date(dueDate)) - dagNummer(now);
  if (dagen === 0) return { tekst: "vandaag", toon: "oranje" };
  if (dagen === 1) return { tekst: "morgen", toon: "oranje" };
  if (dagen > 1) return { tekst: `over ${dagen} dagen`, toon: dagen <= 3 ? "oranje" : "grijs" };
  return { tekst: dagen === -1 ? "1 dag te laat" : `${-dagen} dagen te laat`, toon: "rood" };
}

/** Vervaldatum van een ZZP-factuur: factuurdatum + betaaltermijn (dagen). */
export function inkoopVervaldatum(issueDate: Date | null, termijnDagen: number): Date | null {
  if (!issueDate) return null;
  const d = new Date(issueDate);
  d.setDate(d.getDate() + termijnDagen);
  return d;
}

export type BetaalPlanning = Record<"teLaat" | "dezeWeek" | "later", { aantal: number; bedrag: number }>;

/**
 * Wat moet er wanneer betaald worden? Alleen openstaande facturen zonder
 * afwijking (afwijking = eerst een nieuwe factuur). Vervaldatum = factuurdatum
 * + termijn; zonder factuurdatum telt hij als "later".
 */
export function betaalPlanning<T extends InkoopRij & { amount: number; issueDate: Date | null }>(
  rows: T[],
  termijnDagen: number,
  now: Date,
): BetaalPlanning {
  const p: BetaalPlanning = {
    teLaat: { aantal: 0, bedrag: 0 },
    dezeWeek: { aantal: 0, bedrag: 0 },
    later: { aantal: 0, bedrag: 0 },
  };
  for (const r of rows) {
    const b = inkoopBucket(r);
    if (b === "betaald" || b === "afwijking") continue;
    const due = inkoopVervaldatum(r.issueDate, termijnDagen);
    const dagen = due ? dagNummer(due) - dagNummer(now) : Infinity;
    const vak = dagen < 0 ? p.teLaat : dagen <= 7 ? p.dezeWeek : p.later;
    vak.aantal++;
    vak.bedrag = Math.round((vak.bedrag + r.amount) * 100) / 100;
  }
  return p;
}

// ===========================================================================
// De drie lijsten van de nieuwe stijl: Inkoop, Verkoop en Bonnetjes
//
// Elke lijst heeft zijn eigen weergaven met een teller. De weergaven hergebruiken
// de bakjes hierboven (`inkoopBucket`, `hoortBijVerkoopTab`), zodat de nieuwe
// lijst en de bulkacties op de server nooit iets anders zeggen.
// ===========================================================================

/** Binnen zoveel dagen vervalt = "nu betalen" (de weergave Te betalen). */
export const BETAAL_VENSTER_DAGEN = 7;

// --- Inkoop (de facturen die freelancers ons sturen) -----------------------

/** Eén regel op /facturatie/inkoop. Voldoet aan `KoppelRij` (factuur-koppel.ts). */
export type InkoopLijstRij = InkoopRij & {
  id: string;
  /** Het nummer van hún factuur; null = er stond geen nummer op. */
  nummer: string | null;
  naam: string;
  klantNaam: string | null;
  placementId: string | null;
  periodes: readonly string[];
  periodeLabel: string;
  /** Bedrag incl. btw, zoals zij het stuurden. */
  bedrag: number;
  btwOnbekend?: boolean;
  verdeling?: { week: string; bedrag: number | null }[];
  /** Bedrag excl. btw — waarmee de marge gerekend wordt. */
  exclBtw: number;
  /** Factuurdatum; null = die stond er niet op. */
  datum: Date | null;
  /** Factuurdatum + betaaltermijn; null = zonder factuurdatum niet te bepalen. */
  vervalt: Date | null;
  heeftBestand: boolean;
  /** Uren en tarief zoals ze op HÚN factuur staan; null = niet uitgelezen. */
  urenFactuur: number | null;
  tariefFactuur: number | null;
  /** Kilometers zoals op HÚN factuur; null = niet vermeld. */
  kmFactuur: number | null;
  /** De urenstaten van de weken die deze factuur beslaat (inkoop-timesheet.ts). */
  timesheets: TimesheetKoppeling;
  /** De "zo hoort het"-kant: uren van de urenstaat en het tarief uit het contract. */
  urenStaat: number | null;
  tariefContract: number | null;
  /** Wat wij over deze periode verwachten te betalen (excl. btw, uit de urenstaat). */
  verwachtExcl: number | null;
  /** Dagtarief in plaats van uurtarief (Placement.rateUnit). */
  dagtarief: boolean;
  poContract: string | null;
  poFactuur: string | null;
  ibanDossier: string | null;
  ibanFactuur: string | null;
};

export const INKOOP_WEERGAVEN = [
  { id: "alle", label: "Alle" },
  { id: "controleren", label: "Te controleren" },
  { id: "afwijking", label: "Afwijking" },
  { id: "urenafwijking", label: "Uren wijken af" },
  { id: "goedgekeurd", label: "Goedgekeurd" },
  { id: "tebetalen", label: "Te betalen" },
  { id: "betaald", label: "Betaald" },
] as const;
export type InkoopWeergave = (typeof INKOOP_WEERGAVEN)[number]["id"];

/** De kant van de factuur die met de urenstaten vergeleken wordt — één plek,
 *  zodat de weergave, de kolom Timesheets en het snel-paneel hetzelfde zeggen. */
export function inkoopFactuurKant(r: InkoopLijstRij): TimesheetFactuurInvoer {
  return { urenFactuur: r.urenFactuur, kmFactuur: r.kmFactuur, exclBtw: r.exclBtw };
}

/**
 * Hoort deze factuur bij deze weergave? "Te betalen" is bewust een DOORSNEDE van
 * "Goedgekeurd": het is dezelfde factuur, maar alleen als hij binnen
 * `BETAAL_VENSTER_DAGEN` vervalt (of al te laat is). Zo zie je onder Goedgekeurd
 * alles wat de controle door is, en onder Te betalen alleen wat nú moet.
 *
 * "Uren wijken af" staat los van de bakjes: het gaat over de urenstaten, niet
 * over de status — ook een al goedgekeurde factuur kan er in staan.
 */
export function inInkoopWeergave(r: InkoopLijstRij, w: InkoopWeergave, now: Date): boolean {
  if (w === "alle") return true;
  if (w === "urenafwijking") return urenWijkenAf(r.timesheets, inkoopFactuurKant(r));
  const bucket = inkoopBucket(r);
  if (w === "controleren" || w === "afwijking" || w === "betaald") return bucket === w;
  if (w === "goedgekeurd") return bucket === "tebetalen";
  // tebetalen: goedgekeurd én de vervaldatum is binnen; zonder datum nooit.
  if (bucket !== "tebetalen" || !r.vervalt) return false;
  return r.vervalt.getTime() - now.getTime() <= BETAAL_VENSTER_DAGEN * DAG;
}

/** De statuspil van een inkoopregel: wat er met deze factuur aan de hand is. */
export function inkoopLijstStatus(r: InkoopLijstRij, now: Date): { label: string; toon: Toon } {
  const bucket = inkoopBucket(r);
  if (bucket === "betaald") return { label: "Betaald", toon: "groen" };
  if (bucket === "afwijking") return { label: "Afwijking", toon: "rood" };
  if (bucket === "controleren") return { label: "Te controleren", toon: "amber" };
  const verval = vervalLabel(r.vervalt, false, now);
  return { label: verval.toon === "rood" ? verval.tekst : "Te betalen", toon: verval.toon === "rood" ? "rood" : "amber" };
}

// --- Verkoop (onze facturen aan de klant) ----------------------------------

/** Eén regel op /facturatie/verkoop. Voldoet aan `KoppelRij` (factuur-koppel.ts). */
export type VerkoopLijstRij = VerkoopRij & {
  id: string;
  nummer: string;
  klantNaam: string;
  /** De persoon op de factuur; null = meerdere of onbekend. */
  persoonNaam: string | null;
  placementId: string | null;
  periodes: readonly string[];
  periodeLabel: string;
  /** Totaal incl. btw. */
  bedrag: number;
  verdeling?: { week: string | null; bedrag: number }[];
  /** Subtotaal excl. btw — waarmee de marge gerekend wordt. */
  exclBtw: number;
  datum: Date;
  /** Uren en verkooptarief van de factuurregels; null = niet te bepalen. */
  uren: number | null;
  tarief: number | null;
  /** Dezelfde urenstaten als bij de inkoopfactuur, nu van de weken die ONZE
   *  factuurregels beslaan — zo is inkoop ↔ timesheets ↔ verkoop één keten. */
  timesheets: TimesheetKoppeling;
};

export const VERKOOP_WEERGAVEN = [
  { id: "alle", label: "Alle", tab: "alles" },
  { id: "concept", label: "Concept", tab: "concept" },
  { id: "versturen", label: "Te versturen", tab: "klaar" },
  { id: "verzonden", label: "Verzonden", tab: "verzonden" },
  { id: "telaat", label: "Te laat", tab: "telaat" },
  { id: "betaald", label: "Betaald", tab: "betaald" },
] as const;
export type VerkoopWeergave = (typeof VERKOOP_WEERGAVEN)[number]["id"];

const VERKOOP_TAB_VAN: Record<VerkoopWeergave, VerkoopTab> = {
  alle: "alles",
  concept: "concept",
  versturen: "klaar",
  verzonden: "verzonden",
  telaat: "telaat",
  betaald: "betaald",
};

/** Zelfde doorsnede-regel als de oude tabbladen: Te laat zit óók in Verzonden. */
export function inVerkoopWeergave(r: VerkoopRij, w: VerkoopWeergave, now: Date): boolean {
  return hoortBijVerkoopTab(r, VERKOOP_TAB_VAN[w], now);
}

/** De statuspil van een verkoopregel — het label van de weergavestatus. */
export function verkoopLijstStatus(r: VerkoopRij, now: Date): { label: string; toon: Toon } {
  const status = verkoopWeergaveStatus(r, now);
  if (status === "OVERDUE") return { label: vervalLabel(r.dueDate, false, now).tekst, toon: "rood" };
  if (status === "PAID") return { label: "Betaald", toon: "groen" };
  if (status === "SENT") return { label: "Verzonden", toon: "groen" };
  if (status === "READY") return { label: "Te versturen", toon: "amber" };
  if (status === "DRAFT") return { label: "Concept", toon: "amber" };
  return { label: "Geannuleerd", toon: "grijs" };
}

// --- Bonnetjes (declaraties) -----------------------------------------------

/** Eén regel op /facturatie/bonnetjes. */
export type BonLijstRij = {
  id: string;
  /** De winkel/leverancier op de bon. */
  leverancier: string;
  omschrijving: string | null;
  categorie: string;
  /** Van wie is de bon; null = nog niemand gekozen. */
  naam: string | null;
  /** De plaatsing waar de kosten bij horen (persoon bij klant); null = onbekend. */
  plaatsingLabel: string | null;
  datum: Date | null;
  vatAmount?: number | null;
  vatDeductible?: boolean;
  /** Bedrag incl. btw (zoals op de bon). */
  bedrag: number;
  /** Doorbelasten aan de klant? */
  doorbelasten: boolean;
  /** Al op een verkoopfactuurregel gezet. */
  doorbelast: boolean;
  /** NEW | APPROVED | REJECTED | PAID. */
  status: string;
  /** Eigen bedrijfskosten van Q4S (hoort bij niemand). */
  voorQ4S: boolean;
  heeftBestand: boolean;
};

export const BON_WEERGAVEN = [
  { id: "alle", label: "Alle" },
  { id: "nieuw", label: "Nieuw" },
  { id: "toewijzen", label: "Toe te wijzen" },
  { id: "doorbelasten", label: "Doorbelasten" },
  { id: "verwerkt", label: "Verwerkt" },
] as const;
export type BonWeergave = (typeof BON_WEERGAVEN)[number]["id"];

/** Een bon waar niets meer mee hoeft: uitbetaald, afgekeurd of al doorbelast. */
function bonVerwerkt(r: BonLijstRij): boolean {
  return r.status === "PAID" || r.status === "REJECTED" || r.doorbelast;
}

/**
 * De weergaven van de bonnetjes. "Toe te wijzen" en "Doorbelasten" zijn werk-
 * lijstjes en overlappen dus bewust met "Nieuw" — een nieuwe bon zonder persoon
 * staat in allebei, want hij moet beide dingen nog krijgen.
 */
export function inBonWeergave(r: BonLijstRij, w: BonWeergave): boolean {
  if (w === "alle") return true;
  if (w === "nieuw") return r.status === "NEW";
  if (w === "toewijzen") return !r.voorQ4S && r.naam === null && !bonVerwerkt(r);
  if (w === "doorbelasten") return r.doorbelasten && !r.doorbelast;
  return bonVerwerkt(r);
}

/** De statuspil van een bonnetje. */
export function bonStatus(r: BonLijstRij): { label: string; toon: Toon } {
  if (r.status === "REJECTED") return { label: "Afgekeurd", toon: "rood" };
  if (r.status === "PAID") return { label: "Uitbetaald", toon: "groen" };
  if (r.doorbelast) return { label: "Doorbelast", toon: "groen" };
  if (r.status === "APPROVED") return { label: "Goedgekeurd", toon: "groen" };
  if (!r.voorQ4S && r.naam === null) return { label: "Persoon kiezen", toon: "rood" };
  return { label: "Te beoordelen", toon: "amber" };
}
