import type { PayableRow } from "./betalingen";
import type { WeekRow } from "./facturatie-week";

// ---------------------------------------------------------------------------
// VOORBEELDGEGEVENS voor "Deze week" in Testmodus (/facturatie/deze-week).
//
// Verzonnen mensen, verzonnen klanten, verzonnen bedragen — bewust met "Test"
// in elke naam, zodat niemand dit ooit voor echte gegevens aanziet. Hiermee is
// het scherm te bekijken (en te testen) zonder database: alle vijf situaties
// van een week staan erin — niets ingeleverd, wacht op factuur, fout, klaar en
// al gefactureerd.
//
// Alleen TYPE-imports: dit bestand raakt de database niet.
// ---------------------------------------------------------------------------

/** De week waar de voorbeeldweek over gaat — alleen voor de links in de fixture. */
const TEST_WEEK = "2026-W48";

const DAG = 86_400_000;
/** Betaaltermijn richting ZZP'ers — gelijk aan `ZZP_PAYMENT_TERM_DAYS` in
 *  betalingen.ts. Niet geïmporteerd: dat bestand opent de database en deze
 *  voorbeelden moeten puur blijven. */
const TERMIJN_DAGEN = 30;

/** Eén voorbeeldregel: de volledige WeekRow, met alleen het afwijkende erbij. */
function rij(nr: number, naam: string, over: Partial<WeekRow>): WeekRow {
  const key = `test-plaatsing-${nr}`;
  return {
    key,
    placementId: key,
    consultantId: `test-persoon-${nr}`,
    naam,
    klantNaam: null,
    locatie: null,
    employmentType: "ZZP",
    isZZP: true,
    inboxId: `test-inbox-${nr}`,
    timesheetId: null,
    receivedInvoiceId: null,
    vastgelegd: false,
    gefactureerd: false,
    verkoopFactuurId: null,
    verkoopFactuurNummer: null,
    wachtkamerSinds: null,
    timesheetOntvangen: true,
    factuurOntvangen: true,
    factuurNvt: false,
    uren: null,
    status: "KLAAR",
    problemen: [],
    aantalControles: 14,
    aantalFouten: 0,
    aantalWaarschuwingen: 0,
    geaccepteerd: false,
    href: `/facturatie/${key}/${TEST_WEEK}`,
    ...over,
  };
}

/**
 * Acht voorbeeldweken, in de volgorde waarin ze op het scherm komen: twee die
 * nog binnen moeten komen, twee die nagekeken moeten worden en vier die klaar
 * zijn om te versturen (waarvan één al op een verkoopfactuur staat en één
 * zonder klant — die laatste valt onder "Onbekende klant").
 */
export const TEST_WEEK_ROWS: WeekRow[] = [
  rij(1, "Test – Lasser A", {
    klantNaam: "Test Staalbouw BV",
    locatie: "Test Werf Vlissingen",
    status: "NIET_INGELEVERD",
    timesheetOntvangen: false,
    factuurOntvangen: false,
    inboxId: null,
    uren: null,
  }),
  rij(2, "Test – Fitter B", {
    klantNaam: "Test Staalbouw BV",
    locatie: "Test Werf Vlissingen",
    status: "WACHT",
    factuurOntvangen: false,
    uren: 38,
  }),
  rij(3, "Test – NDO C", {
    klantNaam: "Test Offshore GmbH",
    locatie: "Test Yard Emden",
    status: "FOUT",
    uren: 40,
    problemen: ["Handtekening ontbreekt", "Geen projectnummer op de staat"],
    aantalFouten: 2,
  }),
  rij(4, "Test – Lasser D", {
    klantNaam: "Test Staalbouw BV",
    locatie: "Test Werf Vlissingen",
    status: "FOUT",
    uren: 40,
    problemen: ["Uren staat 40 ≠ factuur 44"],
    aantalFouten: 1,
    aantalWaarschuwingen: 1,
  }),
  rij(5, "Test – QC E", {
    klantNaam: "Test Offshore GmbH",
    locatie: "Test Yard Emden",
    status: "KLAAR",
    uren: 36,
    timesheetId: "test-urenstaat-5",
    vastgelegd: true,
    gefactureerd: true,
    verkoopFactuurId: "test-verkoop-1",
    verkoopFactuurNummer: "2026-0042",
  }),
  rij(6, "Test – Fitter F", {
    klantNaam: "Test Staalbouw BV",
    locatie: "Test Werf Vlissingen",
    status: "KLAAR",
    uren: 40,
    timesheetId: "test-urenstaat-6",
    vastgelegd: true,
  }),
  rij(7, "Test – Lasser G", {
    klantNaam: "Test Offshore GmbH",
    locatie: "Test Yard Emden",
    status: "FOUT",
    uren: 40,
    problemen: ["Tarief 52 ≠ contract 50"],
    aantalFouten: 1,
    geaccepteerd: true,
  }),
  // Stuurde wél iets in, maar heeft geen actieve plaatsing: geen klant, geen
  // dossier om te openen.
  rij(8, "Test – NDO H", {
    status: "KLAAR",
    uren: 32,
    placementId: null,
    href: null,
  }),
];

/**
 * Openstaande verkoopfacturen (bedragen incl. btw). Alleen verstuurd en te laat
 * tellen mee voor "Te ontvangen" — concept, betaald en geannuleerd staan er
 * bewust tussen om dat te laten zien.
 */
export const TEST_OPEN_VERKOOP: { total: number; status: string }[] = [
  { total: 9075, status: "SENT" },
  { total: 6050, status: "OVERDUE" },
  { total: 3932.5, status: "SENT" },
  { total: 4477, status: "DRAFT" },
  { total: 12100, status: "PAID" },
  { total: 1210, status: "CANCELLED" },
];

/**
 * De tarieven achter de marge van de voorbeeldweek — één regel per plaatsing
 * (de regel zonder plaatsing heeft dus geen tarieven). De eerste leverde niets
 * in: geen uren, geen marge.
 */
export const TEST_MARGE_REGELS: { uren: number | null; costRate: number; chargeRate: number }[] = [
  { uren: null, costRate: 46, chargeRate: 64 },
  { uren: 38, costRate: 45, chargeRate: 63 },
  { uren: 40, costRate: 48, chargeRate: 70 },
  { uren: 40, costRate: 42, chargeRate: 70 },
  { uren: 36, costRate: 50, chargeRate: 75 },
  { uren: 40, costRate: 40, chargeRate: 70 },
  { uren: 40, costRate: 52, chargeRate: 84 },
];

/**
 * Vier goedgekeurde freelancerfacturen om te betalen, oplopend op uitvoerdatum:
 * één is te laat (−3 dagen), één verloopt bijna (+1 dag) en twee kunnen wachten.
 * Relatief aan `now`, zodat de kleuren in Testmodus altijd kloppen.
 */
export function testPayables(now: Date): PayableRow[] {
  const betaling = (nr: number, naam: string, total: number, dagen: number): PayableRow => {
    const executionDate = new Date(now.getTime() + dagen * DAG);
    return {
      id: `test-inkoop-${nr}`,
      number: `TEST-2026-0${nr}`,
      consultantName: naam,
      iban: "NL00TEST0123456789",
      total,
      issueDate: new Date(executionDate.getTime() - TERMIJN_DAGEN * DAG),
      executionDate,
      status: "APPROVED",
      hasIban: true,
    };
  };
  return [
    betaling(1, "Test – Lasser D", 2541, -3),
    betaling(2, "Test – NDO C", 1936, 1),
    betaling(3, "Test – QC E", 2178, 9),
    betaling(4, "Test – Fitter F", 1452, 21),
  ];
}
