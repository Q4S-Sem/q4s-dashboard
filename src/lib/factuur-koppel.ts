import { TOLERANTIE_AANTAL, TOLERANTIE_EUR, type ComparisonRow } from "./facturatie-checks";
import { formatCurrency, formatHours, round2 } from "./utils";

// ---------------------------------------------------------------------------
// INKOOP ↔ VERKOOP: welke factuur van een freelancer hoort bij welke factuur
// die wij de klant stuurden, en wat is de marge daartussen?
//
// PUUR — geen Prisma, geen React, geen `new Date()`. De lijsten /facturatie/inkoop
// en /facturatie/verkoop halen op, dit bestand koppelt en rekent. Zo zeggen beide
// lijsten altijd dezelfde marge over hetzelfde paar.
//
// De koppeling gaat op PLAATSING + PERIODE: dezelfde persoon bij dezelfde klant
// in dezelfde week/maand. Niet op bedrag (dan zouden juist de afwijkingen — het
// hele punt van deze lijsten — elkaar niet meer vinden).
// ---------------------------------------------------------------------------

/** Welke kant een regel is: de factuur van de freelancer of onze verkoopfactuur. */
export type Kant = "inkoop" | "verkoop";

/** Het minimum dat nodig is om een tegenhanger te vinden en marge te rekenen. */
export type KoppelRij = {
  /** De plaatsing (persoon bij klant); null = niets om aan te koppelen. */
  placementId: string | null;
  /** Elke periode die deze factuur beslaat ("2026-W48"); leeg = onbekend. */
  periodes: readonly string[];
  /** Bedrag EXCLUSIEF btw — de maat waarin wij marge rekenen. */
  exclBtw: number;
};

/** "2026-W48" — dezelfde weeksleutel die de hele facturatie gebruikt. */
export function weekSleutel(jaar: number, isoWeek: number): string {
  return `${jaar}-W${String(isoWeek).padStart(2, "0")}`;
}

/** De sleutel waarop de twee kanten elkaar vinden; null = niet te koppelen.
 *  De pijp kan in geen van beide delen voorkomen, dus hij scheidt eenduidig. */
export function koppelSleutel(placementId: string | null, periode: string | null): string | null {
  if (!placementId || !periode) return null;
  return [placementId, periode].join("|");
}

export type KoppelIndex<T> = {
  /** Per plaatsing+periode; een verzamelfactuur staat onder elk van zijn perioden. */
  perSleutel: Map<string, T[]>;
  /** Per plaatsing — de terugval voor een factuur zonder periode. */
  perPlaatsing: Map<string, T[]>;
};

/** Zet de tegenhangers in twee opzoektabellen (één keer per lijst, niet per rij). */
export function koppelIndex<T extends KoppelRij>(rijen: readonly T[]): KoppelIndex<T> {
  const perSleutel = new Map<string, T[]>();
  const perPlaatsing = new Map<string, T[]>();
  for (const r of rijen) {
    if (!r.placementId) continue;
    const bij = perPlaatsing.get(r.placementId) ?? [];
    bij.push(r);
    perPlaatsing.set(r.placementId, bij);
    for (const periode of r.periodes) {
      const k = koppelSleutel(r.placementId, periode);
      if (!k) continue;
      const lijst = perSleutel.get(k) ?? [];
      lijst.push(r);
      perSleutel.set(k, lijst);
    }
  }
  return { perSleutel, perPlaatsing };
}

export type Koppeling<T> = {
  /** De factuur aan de andere kant; null = die is er (nog) niet. */
  tegen: T | null;
  /**
   * Verkoop excl. btw − inkoop excl. btw. null = geen tegenhanger, of de
   * tegenhanger is een verzamelfactuur over meer perioden (dan is het verschil
   * geen marge van déze periode en liegen we liever niet).
   */
  marge: number | null;
  /** De tegenhanger beslaat meer perioden dan deze regel. */
  verzameld: boolean;
};

const GEEN: Koppeling<never> = { tegen: null, marge: null, verzameld: false };

/**
 * De tegenhanger van één factuur:
 *   1. exact dezelfde plaatsing + periode (de normale, wekelijkse situatie);
 *   2. staat er geen periode op, dan de plaatsing — maar alleen als er precies
 *      één kandidaat is (bij meer zou het gokken worden).
 * Anders niets: de lijst toont dan "nog geen verkoop" / "nog geen inkoop".
 */
export function koppelEen<T extends KoppelRij>(
  rij: KoppelRij,
  index: KoppelIndex<T>,
  kant: Kant,
): Koppeling<T> {
  if (!rij.placementId) return GEEN;
  let tegen: T | null = null;
  for (const periode of rij.periodes) {
    const k = koppelSleutel(rij.placementId, periode);
    const hit = k ? index.perSleutel.get(k) : undefined;
    if (hit && hit.length > 0) {
      tegen = hit[0];
      break;
    }
  }
  if (!tegen && rij.periodes.length === 0) {
    const kandidaten = index.perPlaatsing.get(rij.placementId) ?? [];
    if (kandidaten.length === 1) tegen = kandidaten[0];
  }
  if (!tegen) return GEEN;

  const verzameld = tegen.periodes.length > Math.max(1, rij.periodes.length);
  const marge = verzameld
    ? null
    : round2(kant === "inkoop" ? tegen.exclBtw - rij.exclBtw : rij.exclBtw - tegen.exclBtw);
  return { tegen, marge, verzameld };
}

/** Dezelfde koppeling voor een hele lijst — `kant` is de kant van `rijen`. */
export function koppelAlle<A extends KoppelRij, B extends KoppelRij>(
  rijen: readonly A[],
  tegen: readonly B[],
  kant: Kant,
): (A & { koppel: Koppeling<B> })[] {
  const index = koppelIndex(tegen);
  return rijen.map((r) => ({ ...r, koppel: koppelEen(r, index, kant) }));
}

// ===========================================================================
// De lichte voorcontrole in het snel-paneel
// ===========================================================================

/** Codes (PO, IBAN) vergelijken we zonder spaties, streepjes en hoofdletters. */
function normCode(value: string | null | undefined): string {
  return (typeof value === "string" ? value : "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function getal(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Factuur van de freelancer naast de urenstaat en het contract, als regels voor
 * het snel-paneel (`ComparisonRow`, dezelfde vorm als de weekpagina gebruikt).
 *
 * Dit is bewust een VOORCONTROLE op wat er in de lijst beschikbaar is — de volle
 * controle-machine (src/lib/facturatie-checks.ts) draait op de weekpagina. Een
 * regel waarvan één kant onbekend is kan niet fout zijn (`ok: true`): liever
 * "niets te vergelijken" dan een valse rode cel.
 */
export function inkoopVergelijking(x: {
  urenStaat?: number | null;
  urenFactuur?: number | null;
  tariefContract?: number | null;
  tariefFactuur?: number | null;
  /** Wat wij over deze periode verwachten te betalen (excl. btw, uit de urenstaat). */
  verwachtExcl?: number | null;
  factuurExcl?: number | null;
  poContract?: string | null;
  poFactuur?: string | null;
  ibanDossier?: string | null;
  ibanFactuur?: string | null;
  /** Dagtarief: dan heet het tarief "per dag" in plaats van "per uur". */
  dagtarief?: boolean;
}): ComparisonRow[] {
  const rijen: ComparisonRow[] = [];
  const pe = x.dagtarief ? " p/dag" : " p/u";

  const urenStaat = getal(x.urenStaat);
  const urenFactuur = getal(x.urenFactuur);
  rijen.push({
    key: "uren",
    label: "Uren",
    timesheet: urenStaat === null ? null : formatHours(urenStaat),
    invoice: urenFactuur === null ? null : formatHours(urenFactuur),
    contract: null,
    ok: urenStaat === null || urenFactuur === null || Math.abs(round2(urenFactuur - urenStaat)) <= TOLERANTIE_AANTAL,
  });

  const tariefContract = getal(x.tariefContract);
  const tariefFactuur = getal(x.tariefFactuur);
  rijen.push({
    key: "tarief",
    label: "Tarief",
    timesheet: null,
    invoice: tariefFactuur === null ? null : `${formatCurrency(tariefFactuur)}${pe}`,
    contract: tariefContract === null ? null : `${formatCurrency(tariefContract)}${pe}`,
    ok:
      tariefContract === null ||
      tariefFactuur === null ||
      Math.abs(round2(tariefFactuur - tariefContract)) <= TOLERANTIE_AANTAL,
  });

  const verwacht = getal(x.verwachtExcl);
  const factuur = getal(x.factuurExcl);
  rijen.push({
    key: "bedrag",
    label: "Bedrag excl. btw",
    timesheet: verwacht === null ? null : formatCurrency(verwacht),
    invoice: factuur === null ? null : formatCurrency(factuur),
    contract: null,
    ok: verwacht === null || factuur === null || Math.abs(round2(factuur - verwacht)) <= TOLERANTIE_EUR,
  });

  const poContract = normCode(x.poContract);
  if (poContract) {
    rijen.push({
      key: "po",
      label: "PO-nummer",
      timesheet: null,
      invoice: x.poFactuur?.trim() || null,
      contract: x.poContract?.trim() || null,
      ok: normCode(x.poFactuur) === poContract,
    });
  }

  const ibanDossier = normCode(x.ibanDossier);
  const ibanFactuur = normCode(x.ibanFactuur);
  if (ibanDossier || ibanFactuur) {
    rijen.push({
      key: "iban",
      label: "IBAN",
      timesheet: null,
      invoice: x.ibanFactuur?.trim() || null,
      contract: x.ibanDossier?.trim() || null,
      ok: !ibanDossier || !ibanFactuur || ibanDossier === ibanFactuur,
    });
  }

  return rijen;
}

/** Hoeveel regels van de voorcontrole niet kloppen — het getal naast de pil. */
export function aantalAfwijkend(rijen: readonly ComparisonRow[]): number {
  return rijen.filter((r) => !r.ok).length;
}
