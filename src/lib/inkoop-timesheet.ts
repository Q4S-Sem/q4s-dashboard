import { vergelijkingTekst, type Afwijking } from "./afwijking-tekst";
import { TOLERANTIE_AANTAL, TOLERANTIE_EUR, type ComparisonRow } from "./facturatie-checks";
import { wekenInPeriode } from "./facturatie-volgende";
import { TIMESHEET_STATUSES, labelFor } from "./domain";
import type { Toon } from "./lijst";
import { formatCurrency, formatHours, round2 } from "./utils";
import { ontleedWeekKey } from "./wizard-weeknav";

// ---------------------------------------------------------------------------
// INKOOPFACTUUR ↔ TIMESHEETS — bij welke urenstaten hoort de factuur die een
// freelancer ons stuurt, en kloppen de uren, de kilometers en het bedrag daarmee?
//
// De eigenaar: "Inkoopfacturen moeten verbonden zijn met de timesheets van de
// freelancers." Dit bestand is die verbinding, en niets meer: het KOPPELT en
// VERGELIJKT, het haalt niets op en het beslist niets over geld.
//
// DE KOPPELREGEL (volgorde, eerste treffer wint):
//   a) `ReceivedInvoice.weekKey` ("2026-W40") is gezet → precies die ene week.
//      Die sleutel is bij het koppelen vastgelegd en is dus het hardste bewijs.
//   b) Anders de factuurperiode (`periodStart..periodEnd`) → alle ISO-weken die
//      daarin vallen (een maandfactuur dekt er zo 4 of 5).
//   c) Anders niets: "niet gekoppeld", met de reden erbij in plaats van een gok.
// Zonder plaatsing valt er helemaal niets te koppelen — een urenstaat hangt aan
// een plaatsing, niet aan een persoon.
//
// PUUR — geen Prisma, geen React, geen `new Date()`. Het opzoeken van de
// urenstaten gebeurt in de datalaag (src/app/(app)/facturatie/koppel-data.ts);
// hier komen ze als platte `TimesheetWeek`-regels binnen. Zo zeggen de lijst
// Inkoop, de lijst Verkoop en de weekpagina altijd hetzelfde over dezelfde week.
// ---------------------------------------------------------------------------

/** Waar de weken van een factuur uit komen. */
export type KoppelBron = "weekkey" | "periode" | "regels" | "geen";

/** Hoe de koppeling tot stand kwam, in gewone taal (onder de chips/in het paneel). */
export const KOPPEL_BRON_LABEL: Record<KoppelBron, string> = {
  weekkey: "de week die bij het koppelen is vastgelegd",
  periode: "de periode op de factuur",
  regels: "de factuurregels",
  geen: "niets om op te koppelen",
};

/** Eén week van de factuur, met de urenstaat die erbij hoort. */
export type TimesheetWeek = {
  /** "2026-W48" — dezelfde weeksleutel als de rest van de facturatie. */
  week: string;
  /** Timesheet.id; null = voor deze week is er (nog) geen urenstaat. */
  timesheetId: string | null;
  /** Som van de dag-entries; null = geen urenstaat. */
  uren: number | null;
  /** Kilometers van de urenstaat; null = niet gemeld op de staat. */
  km: number | null;
  /** DRAFT | SUBMITTED | APPROVED | INVOICED; null = geen urenstaat. */
  status: string | null;
  /** Wat wij over deze week verwachten te betalen (excl. btw, uit de urenstaat). */
  verwachtExcl: number | null;
  /** Staat deze urenstaat al op een zelfgemaakte inkoopfactuur (`purchaseLine`)? */
  opInkoopfactuur: { id: string; nummer: string } | null;
  /** Staat deze urenstaat al op een verkoopfactuur (`invoiceLine`)? */
  opVerkoopfactuur: { id: string; nummer: string } | null;
  /** De weekpagina van deze week; null = geen plaatsing of Testmodus. */
  href: string | null;
};

/** Een week waarvoor geen urenstaat te vinden was — alles leeg, niets verzonnen. */
export function legeTimesheetWeek(week: string): TimesheetWeek {
  return {
    week,
    timesheetId: null,
    uren: null,
    km: null,
    status: null,
    verwachtExcl: null,
    opInkoopfactuur: null,
    opVerkoopfactuur: null,
    href: null,
  };
}

/** "2026-W48" → 48. Onleesbare sleutel → null. */
export function weekNummer(week: string): number | null {
  return ontleedWeekKey(week)?.isoWeek ?? null;
}

/** "wk 48" — hoe een week in een chip of tabelcel heet. */
export function weekLabel(week: string): string {
  const nr = weekNummer(week);
  return nr === null ? week : `wk ${nr}`;
}

// ===========================================================================
// a/b/c — welke weken beslaat deze factuur?
// ===========================================================================

/** Wat er van een inkoopfactuur nodig is om zijn weken te bepalen. */
export type FactuurPeriodeInvoer = {
  placementId: string | null;
  /** `ReceivedInvoice.weekKey` — de expliciet vastgelegde week. */
  weekKey?: string | null;
  periodStart?: Date | string | null;
  periodEnd?: Date | string | null;
};

export type WekenVanFactuur = {
  /** De weken die de factuur beslaat — ook bij `bron: "geen"`, want voor het
   *  PERIODE-LABEL ("week 45–48") zijn ze dan nog steeds bruikbaar. */
  weken: string[];
  bron: KoppelBron;
  /** Waarom er niet te koppelen valt; null = koppelen kan. */
  reden: string | null;
};

/**
 * De weken van één inkoopfactuur, volgens de koppelregel a → b → c bovenaan dit
 * bestand. Nooit raden: zonder sleutel en zonder periode komt er een reden terug
 * en geen week. `bron: "geen"` betekent "niet te koppelen" — ook als er wél
 * weken in staan (een factuur zonder plaatsing heeft een periode, maar er is
 * geen plaatsing om de urenstaat van die weken bij te zoeken).
 */
export function wekenVanFactuur(f: FactuurPeriodeInvoer): WekenVanFactuur {
  const sleutel = (f.weekKey ?? "").trim();
  const viaSleutel = ontleedWeekKey(sleutel) !== null;
  const weken = viaSleutel ? [sleutel] : wekenInPeriode(f.periodStart ?? null, f.periodEnd ?? null);
  if (!f.placementId) {
    return { weken, bron: "geen", reden: "geen plaatsing gekoppeld — een urenstaat hangt aan een plaatsing" };
  }
  if (weken.length === 0) return { weken, bron: "geen", reden: "geen week en geen periode op de factuur" };
  return { weken, bron: viaSleutel ? "weekkey" : "periode", reden: null };
}

/** De weken van een VERKOOPfactuur: die staan al in zijn regels (`invoiceLine`). */
export function wekenVanRegels(periodes: readonly string[]): WekenVanFactuur {
  const weken = periodes.filter((p) => ontleedWeekKey(p) !== null);
  if (weken.length === 0) return { weken: [], bron: "geen", reden: "geen week op de factuurregels" };
  return { weken, bron: "regels", reden: null };
}

// ===========================================================================
// De koppeling zelf
// ===========================================================================

export type TimesheetKoppeling = {
  bron: KoppelBron;
  /** Waarom er niet gekoppeld is; null = gekoppeld. */
  reden: string | null;
  /** Elke week die de factuur beslaat, in volgorde — ook de weken zonder staat. */
  weken: TimesheetWeek[];
  /** De weken zonder urenstaat (sleutels). */
  ontbreekt: string[];
  /** De weken waarvan de urenstaat al op een zelfgemaakte inkoopfactuur staat. */
  dubbel: string[];
  /** Som van de uren van de gevonden urenstaten; null = geen enkele staat. */
  uren: number | null;
  km: number | null;
  /** Som van wat wij over die weken verwachten te betalen (excl. btw). */
  verwachtExcl: number | null;
  /** Hoeveel weken een urenstaat hebben, en hoeveel de factuur beslaat. */
  gevonden: number;
  nodig: number;
  /** Elke week van de factuur heeft een urenstaat. Zegt NIETS over dubbel. */
  compleet: boolean;
};

/** Een factuur die aan niets te koppelen valt. */
export const GEEN_TIMESHEETS: TimesheetKoppeling = {
  bron: "geen",
  reden: "niet gekoppeld",
  weken: [],
  ontbreekt: [],
  dubbel: [],
  uren: null,
  km: null,
  verwachtExcl: null,
  gevonden: 0,
  nodig: 0,
  compleet: false,
};

/** Som van de bekende waarden; null als er niets bekend is (≠ som 0). */
function som(weken: readonly TimesheetWeek[], veld: (w: TimesheetWeek) => number | null): number | null {
  const waarden = weken.map(veld).filter((n): n is number => typeof n === "number" && Number.isFinite(n));
  return waarden.length > 0 ? round2(waarden.reduce((a, b) => a + b, 0)) : null;
}

/**
 * De urenstaten naast de factuur. `basis` zegt WELKE weken de factuur beslaat,
 * `zoek` levert de urenstaat van één week (null = die is er niet — dan komt de
 * week er als lege regel in, zodat je ziet dat hij hoort te bestaan).
 */
export function koppelTimesheets(
  basis: WekenVanFactuur,
  zoek: (week: string) => TimesheetWeek | null,
): TimesheetKoppeling {
  if (basis.bron === "geen" || basis.weken.length === 0) {
    return { ...GEEN_TIMESHEETS, bron: "geen", reden: basis.reden ?? "niet gekoppeld" };
  }

  const weken = basis.weken.map((w) => zoek(w) ?? legeTimesheetWeek(w));
  const metStaat = weken.filter((w) => w.timesheetId !== null);
  return {
    bron: basis.bron,
    reden: null,
    weken,
    ontbreekt: weken.filter((w) => w.timesheetId === null).map((w) => w.week),
    dubbel: weken.filter((w) => w.opInkoopfactuur !== null).map((w) => w.week),
    uren: som(metStaat, (w) => w.uren),
    km: som(metStaat, (w) => w.km),
    verwachtExcl: som(metStaat, (w) => w.verwachtExcl),
    gevonden: metStaat.length,
    nodig: weken.length,
    compleet: metStaat.length === weken.length,
  };
}

// ===========================================================================
// Vergelijken: factuur tegenover de urenstaten
// ===========================================================================

/** De kant van de factuur die we met de urenstaten vergelijken. */
export type TimesheetFactuurInvoer = {
  /** Uren zoals op HÚN factuur; null = niet uitgelezen. */
  urenFactuur?: number | null;
  /** Kilometers zoals op HÚN factuur; null = niet vermeld. */
  kmFactuur?: number | null;
  /** Bedrag excl. btw van hun factuur. */
  exclBtw?: number | null;
};

function getal(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Zijn twee aantallen gelijk binnen de tolerantie? Eén kant leeg = niet te zeggen. */
function gelijk(a: number | null, b: number | null, tolerantie = TOLERANTIE_AANTAL): boolean {
  return a === null || b === null || Math.abs(round2(a - b)) <= tolerantie;
}

/**
 * De factuur naast de urenstaten, als `ComparisonRow`s — dezelfde vorm die de
 * weekpagina en het snel-paneel al tonen (components/ui/vergelijking).
 *
 * Een regel waarvan één kant onbekend is kan niet fout zijn: liever "niets te
 * vergelijken" dan een valse rode cel. De kilometer-regel volgt de afspraak uit
 * src/lib/kilometers.ts — de urenstaat is leidend en staan er daar geen km, dan
 * vult de factuur ze aan; dat is dus geen afwijking maar de normale gang.
 */
export function timesheetVergelijking(k: TimesheetKoppeling, f: TimesheetFactuurInvoer): ComparisonRow[] {
  if (k.nodig === 0) return [];
  const rijen: ComparisonRow[] = [];

  const urenFactuur = getal(f.urenFactuur);
  rijen.push({
    key: "uren",
    label: "Uren",
    timesheet: k.uren === null ? null : formatHours(k.uren),
    invoice: urenFactuur === null ? null : formatHours(urenFactuur),
    contract: null,
    ok: gelijk(urenFactuur, k.uren),
  });

  const kmFactuur = getal(f.kmFactuur);
  const kmStaat = k.km !== null && k.km > 0 ? k.km : null;
  if (kmStaat !== null || (kmFactuur !== null && kmFactuur > 0)) {
    rijen.push({
      key: "kilometers",
      label: "Kilometers",
      timesheet: kmStaat === null ? null : formatHours(kmStaat),
      invoice: kmFactuur === null ? null : formatHours(kmFactuur),
      contract: null,
      ok: gelijk(kmFactuur, kmStaat),
    });
  }

  // Het bedrag vergelijken we alleen als de factuur er een meegeeft. De
  // VERKOOPkant doet dat bewust niet: onze verkoopprijs hoort niet gelijk te
  // zijn aan wat die week ons kost — daar gaan de uren en de km over.
  const exclBtw = getal(f.exclBtw);
  if (exclBtw !== null) {
    rijen.push({
      key: "bedrag",
      label: "Bedrag excl. btw",
      timesheet: k.verwachtExcl === null ? null : formatCurrency(k.verwachtExcl),
      invoice: formatCurrency(exclBtw),
      contract: null,
      ok: gelijk(exclBtw, k.verwachtExcl, TOLERANTIE_EUR),
    });
  }

  return rijen;
}

/** "week 48" / "week 45–48" — kort welke weken een factuur dekt. */
export function dektLabel(weken: readonly string[]): string {
  const nummers = weken.map((w) => weekNummer(w)).filter((n): n is number => n !== null);
  if (nummers.length === 0) return "geen week";
  if (nummers.length === 1) return `week ${nummers[0]}`;
  return `week ${Math.min(...nummers)}–${Math.max(...nummers)}`;
}

/** "week 46" / "week 46 en 47" / "week 45, 46 en 47" — weeksleutels als zin. */
export function wekenTekst(weken: readonly string[]): string {
  const nummers = weken.map((w) => weekNummer(w)).filter((n): n is number => n !== null);
  const delen = nummers.length > 0 ? nummers.map(String) : [...weken];
  if (delen.length === 0) return "";
  if (delen.length === 1) return `week ${delen[0]}`;
  return `week ${delen.slice(0, -1).join(", ")} en ${delen[delen.length - 1]}`;
}

/**
 * Alles wat er tussen deze factuur en de urenstaten niet klopt, in mensentaal —
 * dezelfde `Afwijking`-vorm als src/lib/afwijking-tekst.ts, zodat de lijst, het
 * paneel en de mail aan de freelancer één zin delen. Lege lijst = het sluit.
 *
 * Volgorde: eerst wat er structureel mis is (niet gekoppeld, een week zonder
 * urenstaat, een week die al op een inkoopfactuur staat), dan de verschillen in
 * getallen. De uren-regel krijgt de ontbrekende weken erachter, want dát is
 * meestal de verklaring: "Uren op de factuur 168 — volgens de urenstaat 128
 * (40 uur te hoog) (week 46 ontbreekt)".
 */
export function timesheetAfwijkingen(k: TimesheetKoppeling, f: TimesheetFactuurInvoer): Afwijking[] {
  const uit: Afwijking[] = [];

  if (k.nodig === 0) {
    uit.push({
      id: "timesheet-niet-gekoppeld",
      tekst: "Factuur niet aan een urenstaat gekoppeld",
      uitleg: `${k.reden ?? "Niet gekoppeld"}. Zonder week valt er niets met de urenstaat te vergelijken.`,
      ernst: "fout",
      bron: "urenstaat",
    });
    return uit;
  }

  if (k.ontbreekt.length > 0) {
    const een = k.ontbreekt.length === 1;
    uit.push({
      id: "timesheet-week-ontbreekt",
      tekst: `Urenstaat van ${wekenTekst(k.ontbreekt)} ontbreekt`,
      uitleg: `De factuur beslaat ${k.nodig} ${k.nodig === 1 ? "week" : "weken"}, maar er ${
        een ? "is er 1" : `zijn er ${k.ontbreekt.length}`
      } zonder urenstaat. Het totaal hieronder mist die ${een ? "week" : "weken"} dus.`,
      ernst: "fout",
      bron: "urenstaat",
    });
  }

  for (const week of k.dubbel) {
    const nummer = k.weken.find((w) => w.week === week)?.opInkoopfactuur?.nummer ?? "een andere inkoopfactuur";
    uit.push({
      id: `timesheet-dubbel-${week}`,
      tekst: `${wekenTekst([week])} staat al op inkoopfactuur ${nummer}`,
      uitleg: "Deze urenstaat is al op een eigen inkoopfactuur gezet. Betaal niet twee keer voor dezelfde week.",
      ernst: "fout",
      bron: "urenstaat",
    });
  }

  for (const r of timesheetVergelijking(k, f)) {
    if (r.ok) continue;
    const staart = r.key === "uren" && k.ontbreekt.length > 0 ? ` (${wekenTekst(k.ontbreekt)} ontbreekt)` : "";
    uit.push({
      id: `vergelijking-${r.key}`,
      tekst: `${vergelijkingTekst(r)}${staart}`,
      uitleg: null,
      ernst: "fout",
      bron: "urenstaat",
    });
  }

  return uit;
}

// ===========================================================================
// Wat de lijst en het paneel ervan tonen
// ===========================================================================

/** De urenstaat-status als pil: Nederlands label + toon. */
export function timesheetStatusPil(status: string | null): { label: string; toon: Toon } {
  if (!status) return { label: "ontbreekt", toon: "rood" };
  const label = labelFor(TIMESHEET_STATUSES, status);
  return { label, toon: status === "APPROVED" || status === "INVOICED" ? "groen" : "amber" };
}

/** Eén chip in de kolom Timesheets: "wk 48 ✓ 40 u" / "wk 46 ✗ ontbreekt". */
export function weekChip(w: TimesheetWeek): { tekst: string; toon: Toon } {
  if (w.timesheetId === null) return { tekst: `${weekLabel(w.week)} ✗ ontbreekt`, toon: "rood" };
  if (w.opInkoopfactuur) return { tekst: `${weekLabel(w.week)} ✗ dubbel`, toon: "rood" };
  return { tekst: `${weekLabel(w.week)} ✓ ${formatHours(w.uren ?? 0)} u`, toon: "groen" };
}

/**
 * De compacte cel in de lijst: "4/4 ✓ 160 u" (groen), "3/4 · 1 ontbreekt"
 * (amber), "4/4 · 1 dubbel" (rood) of "niet gekoppeld" (grijs). `detail` is
 * dezelfde stand als chips, voor de hover-tekst.
 */
export function timesheetSamenvatting(k: TimesheetKoppeling): { tekst: string; toon: Toon; detail: string } {
  if (k.nodig === 0) {
    return { tekst: "niet gekoppeld", toon: "grijs", detail: k.reden ?? KOPPEL_BRON_LABEL.geen };
  }
  const detail = `${k.weken.map((w) => weekChip(w).tekst).join(" · ")} — volgens ${KOPPEL_BRON_LABEL[k.bron]}`;
  const stand = `${k.gevonden}/${k.nodig}`;
  if (k.ontbreekt.length > 0) return { tekst: `${stand} · ${k.ontbreekt.length} ontbreekt`, toon: "amber", detail };
  if (k.dubbel.length > 0) return { tekst: `${stand} · ${k.dubbel.length} dubbel`, toon: "rood", detail };
  return { tekst: `${stand} ✓ ${formatHours(k.uren ?? 0)} u`, toon: "groen", detail };
}

/** De weergave "Uren wijken af": er valt iets te vergelijken en het klopt niet. */
export function urenWijkenAf(k: TimesheetKoppeling, f: TimesheetFactuurInvoer): boolean {
  if (k.nodig === 0) return false;
  if (k.ontbreekt.length > 0 || k.dubbel.length > 0) return true;
  return timesheetVergelijking(k, f).some((r) => !r.ok);
}

/**
 * Sluit de hele keten inkoop ↔ timesheets ↔ verkoop? Alleen als élke week een
 * urenstaat heeft, geen week dubbel staat, en de uren op zijn factuur én op onze
 * factuur gelijk zijn aan de uren van de staten. Eén onbekende kant = niet
 * sluitend: dit is het groene ketting-icoon, dus het moet echt kloppen.
 */
export function ketenSluit(x: {
  timesheets: TimesheetKoppeling;
  urenFactuur: number | null;
  /** Is er een verkoopfactuur tegenover deze inkoopfactuur? */
  heeftVerkoop: boolean;
  urenVerkoop: number | null;
}): boolean {
  const k = x.timesheets;
  if (!k.compleet || k.dubbel.length > 0 || k.uren === null) return false;
  if (!x.heeftVerkoop || x.urenFactuur === null || x.urenVerkoop === null) return false;
  return gelijk(x.urenFactuur, k.uren) && gelijk(x.urenVerkoop, k.uren);
}
