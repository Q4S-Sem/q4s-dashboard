import type { Check, ComparisonRow } from "./facturatie-checks";
import { bronVanCheck, type CheckBron } from "./facturatie-flow";
import { formatCurrency, formatHours, round2 } from "./utils";

// ---------------------------------------------------------------------------
// WAT ER NIET KLOPT, IN MENSENTAAL — één regel per afwijking, met de getallen
// erbij: "Uurtarief op de factuur € 52,00 — volgens het contract € 49,50
// (€ 2,50 te hoog)".
//
// PUUR en DETERMINISTISCH: dit bestand BESLIST niets. Het verwoordt alleen wat
// de controle-machine (src/lib/facturatie-checks.ts) al heeft uitgerekend — de
// vergelijkingsregels en de controles. Zo staat er op "Deze week", op de
// weekpagina en in de mail aan de freelancer altijd exact dezelfde zin.
// ---------------------------------------------------------------------------

export type Ernst = "fout" | "letop";

export type Afwijking = {
  /** Het id van de controle of vergelijkingsregel waar deze regel uit komt. */
  id: string;
  /** Eén regel in gewone taal — dit is wat in de lijst staat. */
  tekst: string;
  /** De toelichting van de controle; null bij een vergelijkingsregel. */
  uitleg: string | null;
  ernst: Ernst;
  /** Waar de "zo hoort het"-waarde uit komt (contract, urenstaat, …). */
  bron: CheckBron;
};

/**
 * Welke controles al verteld zijn door een vergelijkingsregel. Zonder deze
 * tabel zou "Afwijkende uren" twee keer in de lijst staan: één keer als
 * vergelijking (mét de getallen) en één keer als controle.
 */
const GEDEKT: Record<string, readonly string[]> = {
  uren: ["factuur-uren"],
  overuren: ["factuur-overuren", "timesheet-overuren"],
  weekend: ["timesheet-weekend"],
  kilometers: ["factuur-kilometers"],
  reiskosten: ["timesheet-reiskosten"],
  uurtarief: ["factuur-tarief"],
};

/** Een toeslagregel heet `toeslag-<soort>` en dekt allemaal dezelfde controle. */
const TOESLAG_CHECK = "factuur-toeslagen";

/**
 * Regels waarvan het verschil in getallen te benoemen is. Een IBAN, een
 * PO-nummer of een naam bevat ook cijfers, maar "€ 3.000 te hoog" zeggen over
 * twee rekeningnummers is onzin — vandaar een lijst in plaats van een gok.
 */
const GETALLIG = /uren|uur|tarief|bedrag|totaal|kilometer|km|toeslag|dag/i;

/** "€ 1.234,50 p/u" → 1234.5. null als er geen bruikbaar getal in staat. */
export function getalUit(tekst: string | null | undefined): number | null {
  const m = /-?\d[\d.\s ]*(?:,\d+)?/.exec(tekst ?? "");
  if (!m) return null;
  const n = Number(m[0].replace(/[\s .]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** "€ 2,50 te hoog" / "2 uur te laag" — het verschil in de eenheid van de regel. */
function verschilTekst(verschil: number, voorbeeld: string): string {
  const bedrag = voorbeeld.includes("€");
  const groot = Math.abs(round2(verschil));
  return `${bedrag ? formatCurrency(groot) : `${formatHours(groot)} uur`} te ${verschil > 0 ? "hoog" : "laag"}`;
}

/**
 * Eén vergelijkingsregel als zin. De factuur is "gevonden"; het contract (of
 * anders de urenstaat) is "zo hoort het". Is er maar één kant bekend, dan zegt
 * de zin dat ook in plaats van een verschil te verzinnen.
 */
export function vergelijkingTekst(r: ComparisonRow): string {
  const gevonden = r.invoice?.trim() || null;
  const verwacht = r.contract?.trim() || r.timesheet?.trim() || null;
  const bron = r.contract?.trim() ? "volgens het contract" : "volgens de urenstaat";
  if (!gevonden) {
    return verwacht ? `${r.label} ontbreekt op de factuur — ${bron} ${verwacht}` : `${r.label} ontbreekt op de factuur`;
  }
  if (!verwacht) return `${r.label} op de factuur ${gevonden} — niets om mee te vergelijken`;

  const a = GETALLIG.test(`${r.key} ${r.label}`) ? getalUit(gevonden) : null;
  const b = a === null ? null : getalUit(verwacht);
  const verschil = a !== null && b !== null && round2(a - b) !== 0 ? verschilTekst(a - b, gevonden) : null;
  return `${r.label} op de factuur ${gevonden} — ${bron} ${verwacht}${verschil ? ` (${verschil})` : ""}`;
}

export type AfwijkingInvoer = {
  checks: readonly Check[];
  comparison: readonly ComparisonRow[];
  timesheetOntvangen: boolean;
  factuurOntvangen: boolean;
  /** Iemand in loondienst stuurt geen eigen factuur — dan is dat geen afwijking. */
  factuurNvt: boolean;
  /** Controle-id's die een mens al bewust heeft afgevinkt; die vallen weg. */
  akkoorden?: readonly string[];
};

/**
 * Alles wat er aan deze week niet klopt, belangrijkste bovenaan: eerst de
 * ontbrekende documenten, dan de vergelijkingen mét getallen, dan de overige
 * controles. Fouten staan altijd boven opmerkingen.
 *
 * Een week zonder afwijkingen geeft een lege lijst — dat is precies wat de
 * lege-staat van het scherm nodig heeft.
 */
export function afwijkingen(x: AfwijkingInvoer): Afwijking[] {
  const akkoord = new Set(x.akkoorden ?? []);
  const uit: Afwijking[] = [];

  // 1. Ontbrekende documenten. Voor de urenstaat bestaat geen eigen controle
  //    (zonder staat valt er niets te toetsen), dus die regel maken we hier.
  if (!x.timesheetOntvangen) {
    uit.push({
      id: "timesheet-ontbreekt",
      tekst: "Timesheet ontbreekt",
      uitleg: "Er is nog geen urenstaat van deze week binnen, dus er valt niets te controleren.",
      ernst: "fout",
      bron: "urenstaat",
    });
  }

  // 2. De vergelijkingen die niet kloppen — die hebben de getallen erbij.
  const gedekt = new Set<string>();
  for (const r of x.comparison) {
    if (r.ok) continue;
    for (const id of GEDEKT[r.key] ?? []) gedekt.add(id);
    if (r.key.startsWith("toeslag-")) gedekt.add(TOESLAG_CHECK);
    uit.push({
      id: `vergelijking-${r.key}`,
      tekst: vergelijkingTekst(r),
      uitleg: null,
      ernst: "fout",
      bron: r.contract?.trim() ? "contract" : "urenstaat",
    });
  }

  // 3. De overige controles, met hun eigen kop en toelichting.
  for (const c of x.checks) {
    if (c.level === "ok" || akkoord.has(c.id) || gedekt.has(c.id)) continue;
    if (c.id === "factuur-ontbreekt" && x.factuurNvt) continue;
    uit.push({
      id: c.id,
      tekst: c.title,
      uitleg: c.detail,
      ernst: c.level === "error" ? "fout" : "letop",
      bron: bronVanCheck(c),
    });
  }

  // Fouten eerst, binnen dezelfde ernst de volgorde hierboven (stabiel).
  return uit
    .map((a, i) => ({ a, i }))
    .sort((p, q) => (p.a.ernst === q.a.ernst ? p.i - q.i : p.a.ernst === "fout" ? -1 : 1))
    .map(({ a }) => a);
}

/** De samenvatting naast een persoon: "2 fouten · 1 let op". */
export function afwijkingSamenvatting(lijst: readonly Afwijking[]): string {
  const fouten = lijst.filter((a) => a.ernst === "fout").length;
  const letop = lijst.length - fouten;
  const delen = [
    fouten > 0 ? `${fouten} ${fouten === 1 ? "fout" : "fouten"}` : null,
    letop > 0 ? `${letop} let op` : null,
  ].filter(Boolean);
  return delen.length > 0 ? delen.join(" · ") : "alles in orde";
}
