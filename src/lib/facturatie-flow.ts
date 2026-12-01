import type { WeekRow } from "./facturatie-week";
import { round2 } from "./utils";

// ---------------------------------------------------------------------------
// DE PURE KANT van "Deze week" (/facturatie/deze-week).
//
// Twee vragen, twee functies:
//   • verdeelWeek(rows)  — in welke van de vier kolommen hoort elke week-regel?
//   • geldTegels(invoer) — wat staat er op de drie geldtegels?
//
// Geen Prisma, geen fetch, geen `new Date()`: alles komt binnen als gewone
// gegevens. De pagina haalt op, dit bestand beslist. Zo is de verdeling te
// testen zonder database (tests/facturatie-flow.test.ts) en kan het scherm er
// nooit een eigen rekensom naast zetten.
// ---------------------------------------------------------------------------

/** Kolom 3 groepeert per klant; een regel zonder klant valt hieronder. */
export const GEEN_KLANT = "Onbekende klant";

/** Eén klant met de weken die voor hem op de factuur kunnen. */
export type VersturenGroep = {
  klantNaam: string;
  rows: WeekRow[];
};

export type WeekVerdeling = {
  /** Kolom 1 — nog niets (of nog niet alles) ontvangen. */
  binnen: WeekRow[];
  /** Kolom 2 — er is iets mis en dat is nog niet bewust geaccepteerd. */
  controleren: WeekRow[];
  /** Kolom 3 — groen of geaccepteerd: klaar om naar de klant te gaan. */
  versturen: VersturenGroep[];
};

/**
 * Welke week-regel hoort in welke kolom? Elke regel landt in PRECIES ÉÉN kolom —
 * de vier `WeekStatus`-waarden zijn hier volledig afgedekt, zodat niemand
 * tussen de kolommen uit het zicht valt:
 *
 *   NIET_INGELEVERD / WACHT  → binnen       (we wachten op de freelancer)
 *   FOUT, niet geaccepteerd  → controleren  (een mens moet ernaar kijken)
 *   FOUT, wél geaccepteerd   → versturen    (bewust doorgezet, mét reden)
 *   KLAAR                    → versturen
 *
 * De volgorde binnen een kolom is de volgorde die binnenkomt (getWeekOverview
 * sorteert al op achternaam); alleen de klantgroepen van `versturen` gaan
 * alfabetisch, zodat dezelfde week er twee keer hetzelfde uitziet.
 */
export function verdeelWeek(rows: readonly WeekRow[]): WeekVerdeling {
  const binnen: WeekRow[] = [];
  const controleren: WeekRow[] = [];
  const perKlant = new Map<string, WeekRow[]>();

  for (const row of rows) {
    if (row.status === "NIET_INGELEVERD" || row.status === "WACHT") {
      binnen.push(row);
    } else if (row.status === "FOUT" && !row.geaccepteerd) {
      controleren.push(row);
    } else {
      const klant = row.klantNaam ?? GEEN_KLANT;
      const lijst = perKlant.get(klant) ?? [];
      lijst.push(row);
      perKlant.set(klant, lijst);
    }
  }

  const versturen: VersturenGroep[] = [...perKlant.entries()]
    .map(([klantNaam, eigen]) => ({ klantNaam, rows: eigen }))
    .sort((a, b) => a.klantNaam.localeCompare(b.klantNaam, "nl"));

  return { binnen, controleren, versturen };
}

// ===========================================================================
// De drie geldtegels
// ===========================================================================

/** Verkoopfacturen die de deur uit zijn maar nog niet binnen: dát is "te ontvangen". */
const OPEN_VERKOOP = ["SENT", "OVERDUE"];
/** Ontvangen freelancerfacturen die nog niet betaald zijn (en niet in geschil). */
const OPEN_INKOOP = ["NEW", "APPROVED"];

export type GeldInvoer = {
  /** Verkoopfacturen met hun totaal INCL. btw (Invoice.total). */
  verkoop: readonly { total: number; status: string }[];
  /** Ontvangen freelancerfacturen met hun bedrag incl. btw (ReceivedInvoice.amount). */
  inkoop: readonly { amount: number; status: string }[];
  /** Per plaatsing-week: de uren en de tarieven van die plaatsing. */
  marge: readonly { uren: number | null; costRate: number; chargeRate: number }[];
};

export type GeldTegels = {
  /** Wat klanten ons nog moeten betalen. */
  teOntvangen: number;
  /** Wat wij freelancers nog moeten betalen. */
  teBetalen: number;
  /** De marge van déze week: uren × (verkooptarief − inkooptarief). */
  marge: number;
};

/**
 * De drie bedragen boven de kolommen. Een week zonder uren (nog niets
 * ingeleverd) levert geen marge op — niet geraden, gewoon nul.
 */
export function geldTegels(invoer: GeldInvoer): GeldTegels {
  const teOntvangen = invoer.verkoop
    .filter((f) => OPEN_VERKOOP.includes(f.status))
    .reduce((som, f) => som + f.total, 0);

  const teBetalen = invoer.inkoop
    .filter((f) => OPEN_INKOOP.includes(f.status))
    .reduce((som, f) => som + f.amount, 0);

  const marge = invoer.marge.reduce(
    (som, r) => som + (r.uren ?? 0) * (r.chargeRate - r.costRate),
    0,
  );

  return { teOntvangen: round2(teOntvangen), teBetalen: round2(teBetalen), marge: round2(marge) };
}
