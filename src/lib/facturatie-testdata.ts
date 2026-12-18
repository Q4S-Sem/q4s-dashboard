import type { PayableRow } from "./betalingen";
import type { Afwijking, Ernst } from "./afwijking-tekst";
import type { AfspraakBron, AfspraakPersoon, AfspraakSoort } from "./afspraken-overzicht";
import { ontbrekendeAfspraken } from "./afspraken-overzicht";
import type { CheckBron } from "./facturatie-flow";
import type { BonLijstRij, InkoopLijstRij, VerkoopLijstRij } from "./facturatie-lijsten";
import type {
  AfspraakPlaatsing,
  ConceptFactuur,
  InleverRij,
  OpenRegel,
} from "./facturatie-flow";
import { cadansLabel, type Cadans } from "./inleverritme";
import {
  koppelTimesheets,
  legeTimesheetWeek,
  type TimesheetKoppeling,
  type WekenVanFactuur,
} from "./inkoop-timesheet";
import type { WeekRow } from "./facturatie-week";

// ---------------------------------------------------------------------------
// VOORBEELDGEGEVENS voor de facturatie-hub in Testmodus (/facturatie en de
// vijf stappen eronder, plus "Deze week").
//
// Verzonnen mensen, verzonnen klanten, verzonnen bedragen — bewust met "Test"
// in elke naam, zodat niemand dit ooit voor echte gegevens aanziet. Hiermee is
// elk scherm te bekijken (en te testen) zonder database: alle vijf situaties
// van een week staan erin — niets ingeleverd, wacht op factuur, fout, klaar en
// al gefactureerd — en bij elke stap een geval dat klopt naast een geval dat
// vastloopt.
//
// Alleen TYPE-imports: dit bestand raakt de database niet.
// ---------------------------------------------------------------------------

/** De week waar de voorbeeldweek over gaat — alleen voor de links in de fixture. */
export const TEST_WEEK = "2026-W48";

const DAG = 86_400_000;
/** Centen afronden — lokaal, zodat dit bestand bij TYPE-imports blijft. */
const round = (n: number) => Math.round(n * 100) / 100;
/** Betaaltermijn richting ZZP'ers — gelijk aan `ZZP_PAYMENT_TERM_DAYS` in
 *  betalingen.ts. Niet geïmporteerd: dat bestand opent de database en deze
 *  voorbeelden moeten puur blijven. */
const TERMIJN_DAGEN = 30;

/** Eén afwijking in mensentaal, zoals `afwijkingen()` hem zou opleveren. */
function afw(id: string, tekst: string, uitleg: string | null, ernst: Ernst, bron: CheckBron): Afwijking {
  return { id, tekst, uitleg, ernst, bron };
}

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
    afwijkingen: [],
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
    afwijkingen: [
      afw("timesheet-ontbreekt", "Timesheet ontbreekt", "Er is nog geen urenstaat van deze week binnen.", "fout", "urenstaat"),
      afw("factuur-ontbreekt", "Factuur nog niet ontvangen", "Test – Lasser A heeft nog geen factuur gestuurd voor deze week.", "letop", "factuur"),
    ],
  }),
  rij(2, "Test – Fitter B", {
    klantNaam: "Test Staalbouw BV",
    locatie: "Test Werf Vlissingen",
    status: "WACHT",
    factuurOntvangen: false,
    uren: 38,
    afwijkingen: [
      afw("factuur-ontbreekt", "Factuur nog niet ontvangen", "De urenstaat is binnen, maar er is nog geen factuur.", "letop", "factuur"),
    ],
  }),
  rij(3, "Test – NDO C", {
    klantNaam: "Test Offshore GmbH",
    locatie: "Test Yard Emden",
    status: "FOUT",
    uren: 40,
    aantalFouten: 2,
    afwijkingen: [
      afw("timesheet-handtekening", "Handtekening ontbreekt", "Er staat geen handtekening van de opdrachtgever op de urenstaat.", "fout", "klantprofiel"),
      afw("timesheet-project", "Onjuiste projectgegevens", "Er staat geen projectnummer op de staat, het contract werkt met PO TOF-2026-118.", "fout", "urenstaat"),
      afw("fraude-iban", "IBAN wijkt af van het dossier", "Op de factuur staat NL91INGB0001234567, in het dossier NL00TEST0123456789.", "fout", "dossier"),
    ],
  }),
  rij(4, "Test – Lasser D", {
    klantNaam: "Test Staalbouw BV",
    locatie: "Test Werf Vlissingen",
    status: "FOUT",
    uren: 40,
    aantalFouten: 1,
    aantalWaarschuwingen: 1,
    afwijkingen: [
      afw("vergelijking-uren", "Gewerkte uren (totaal) op de factuur 44 — volgens de urenstaat 40 (4 uur te hoog)", null, "fout", "urenstaat"),
      afw("timesheet-overuren", "Overuren niet gespecificeerd", "Het weektotaal is 44 u (norm 40 u), maar er staan geen overuren op de staat.", "letop", "urenstaat"),
    ],
  }),
  rij(5, "Test – QC E", {
    klantNaam: "Test Offshore GmbH",
    locatie: "Test Yard Emden",
    status: "KLAAR",
    uren: 36,
    timesheetId: "test-urenstaat-5",
    inkoopStatus: "APPROVED",
    verkoopStatus: "SENT",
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
    aantalFouten: 1,
    geaccepteerd: true,
    afwijkingen: [
      afw("vergelijking-uurtarief", "Uurtarief op de factuur € 52,00 — volgens het contract € 49,50 (€ 2,50 te hoog)", null, "fout", "contract"),
    ],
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
      consultantId: `test-persoon-${nr}`,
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

// ===========================================================================
// Openstaand (A4): wie moet ons nog betalen, wie moeten wij nog betalen
// ===========================================================================

/**
 * De openstaande verkoopfacturen per klant — dezelfde drie bedragen die in
 * `TEST_OPEN_VERKOOP` op "Te ontvangen" staan (één is gesplitst over twee
 * facturen), zodat de tegel en de kolom nooit uiteenlopen. Relatief aan `now`:
 * één factuur is te laat, de rest loopt nog.
 */
export function testTeOntvangen(now: Date): OpenRegel[] {
  const over = (dagen: number) => new Date(now.getTime() + dagen * DAG);
  return [
    { groep: "Test Offshore GmbH", bedrag: 6050, vervalt: over(-13) },
    { groep: "Test Offshore GmbH", bedrag: 3932.5, vervalt: over(25) },
    { groep: "Test Staalbouw BV", bedrag: 4537.5, vervalt: over(15) },
    { groep: "Test Staalbouw BV", bedrag: 4537.5, vervalt: over(21) },
  ];
}

/** Wat wij de ZZP'ers nog moeten betalen — exact de rijen van `testPayables`. */
export function testTeBetalen(now: Date): OpenRegel[] {
  return testPayables(now).map((p) => ({
    groep: p.consultantName,
    bedrag: p.total,
    vervalt: p.executionDate,
  }));
}

// ===========================================================================
// Inleveren (A1): wie levert in welk ritme in, en wat is er binnen
// ===========================================================================

const WEEK: Cadans = { soort: "week" };
const MAAND: Cadans = { soort: "maand" };

/**
 * Vijf mensen met een eigen ritme: drie wekelijks (waarvan twee nog iets
 * moeten sturen), één maandelijks die nog niets stuurde, en één in loondienst
 * die alleen een urenstaat hoeft te sturen.
 */
export const TEST_INLEVER_ROWS: InleverRij[] = [
  {
    key: "test-plaatsing-1",
    naam: "Test – Lasser A",
    voornaam: "Lasser",
    klantNaam: "Test Staalbouw BV",
    cadans: WEEK,
    periodeLabel: "week 48",
    timesheetOntvangen: false,
    factuurOntvangen: false,
    factuurNvt: false,
    opmerkingen: 0,
    isZZP: true,
    href: null,
    consultantId: null,
  },
  {
    key: "test-plaatsing-2",
    naam: "Test – Fitter B",
    voornaam: "Fitter",
    klantNaam: "Test Staalbouw BV",
    cadans: WEEK,
    periodeLabel: "week 48",
    timesheetOntvangen: true,
    factuurOntvangen: false,
    factuurNvt: false,
    opmerkingen: 0,
    isZZP: true,
    href: null,
    consultantId: null,
  },
  {
    key: "test-plaatsing-3",
    naam: "Test – NDO C",
    voornaam: "NDO",
    klantNaam: "Test Offshore GmbH",
    cadans: MAAND,
    periodeLabel: "november 2026",
    timesheetOntvangen: false,
    factuurOntvangen: false,
    factuurNvt: false,
    opmerkingen: 0,
    isZZP: true,
    href: null,
    consultantId: null,
  },
  {
    key: "test-plaatsing-6",
    naam: "Test – Fitter F",
    voornaam: "Fitter",
    klantNaam: "Test Staalbouw BV",
    cadans: WEEK,
    periodeLabel: "week 48",
    timesheetOntvangen: true,
    factuurOntvangen: true,
    factuurNvt: false,
    opmerkingen: 1,
    isZZP: true,
    href: null,
    consultantId: null,
  },
  {
    key: "test-plaatsing-9",
    naam: "Test – Inspecteur I",
    voornaam: "Inspecteur",
    klantNaam: "Test Chane Terminal",
    cadans: WEEK,
    periodeLabel: "week 48",
    timesheetOntvangen: true,
    factuurOntvangen: false,
    factuurNvt: true,
    opmerkingen: 0,
    isZZP: false,
    href: null,
    consultantId: null,
  },
];

// ===========================================================================
// Uitzonderingen (A1): wie is er al mee bezig
// ===========================================================================

/**
 * "Opgepakt door" per week-regel. Dit veld bestaat nog niet in de database
 * (zie "Bij livegang nodig" in docs/processen/A1-week-verwerken.md), dus in
 * Testmodus staat er een naam en bij echte gegevens blijft het leeg.
 */
export const TEST_OPGEPAKT: Record<string, string> = {
  "test-plaatsing-4": "Lisa",
};

// ===========================================================================
// Versturen (A2): conceptfacturen met hun verzendcontrole
// ===========================================================================

/**
 * Vier conceptfacturen, van hard geblokkeerd tot klaar om te gaan:
 *   1. twee fouten (PO-nummer ontbreekt, uren ≠ goedgekeurde uren)
 *   2. één opmerking (bedrag wijkt af van eerdere facturen)
 *   3. en 4. alles groen.
 * De controle zelf komt uit `verzendControle()` — hier staat alleen de invoer,
 * zodat Testmodus exact dezelfde machine doorloopt als de echte facturen.
 */
export const TEST_CONCEPTEN: ConceptFactuur[] = [
  {
    id: "test-concept-1",
    naam: "Test – Lasser D",
    klantNaam: "Test Staalbouw BV",
    periodeLabel: "week 48",
    bedrag: 3910,
    href: null,
    nietTeBepalen: ["Bedrag vergeleken met eerdere facturen van deze persoon bij deze klant"],
    invoer: {
      factuur: {
        emailTo: "facturen@test-staalbouw.nl",
        purchaseOrder: null,
        attention: "Crediteurenadministratie",
        projectManager: "M. de Boer",
        vatReverseCharge: false,
        uren: 44,
        total: 3910,
        periode: "2026-W48",
      },
      klant: { land: "NL", btwNummer: "NL001234567B01" },
      plaatsing: {
        poNumber: "PO-4471",
        invoiceAttention: "Crediteurenadministratie",
        projectManager: "M. de Boer",
        salesVatReverseCharge: false,
      },
      goedgekeurdeUren: 40,
      wekenZonderTimesheet: [],
      vorigeTotalen: [],
      zelfdePeriodeAlGefactureerd: false,
    },
  },
  {
    id: "test-concept-2",
    naam: "Test – NDO C",
    klantNaam: "Test Offshore GmbH",
    periodeLabel: "november 2026",
    bedrag: 15840,
    href: null,
    nietTeBepalen: [],
    invoer: {
      factuur: {
        emailTo: "ap@test-offshore.de",
        purchaseOrder: "TOF-2026-118",
        attention: "Accounts Payable",
        projectManager: "H. Vogel",
        vatReverseCharge: true,
        uren: 168,
        total: 15840,
        periode: "2026-11",
      },
      klant: { land: "DE", btwNummer: "DE298765431" },
      plaatsing: {
        poNumber: "TOF-2026-118",
        invoiceAttention: "Accounts Payable",
        projectManager: "H. Vogel",
        salesVatReverseCharge: true,
      },
      goedgekeurdeUren: 168,
      wekenZonderTimesheet: [],
      vorigeTotalen: [11200, 11600],
      zelfdePeriodeAlGefactureerd: false,
    },
  },
  {
    id: "test-concept-3",
    naam: "Test – Fitter F",
    klantNaam: "Test Staalbouw BV",
    periodeLabel: "week 48",
    bedrag: 3696,
    href: null,
    nietTeBepalen: [],
    invoer: {
      factuur: {
        emailTo: "facturen@test-staalbouw.nl",
        purchaseOrder: "PO-4471",
        attention: "Crediteurenadministratie",
        projectManager: "M. de Boer",
        vatReverseCharge: false,
        uren: 40,
        total: 3696,
        periode: "2026-W48",
      },
      klant: { land: "NL", btwNummer: "NL001234567B01" },
      plaatsing: {
        poNumber: "PO-4471",
        invoiceAttention: "Crediteurenadministratie",
        projectManager: "M. de Boer",
        salesVatReverseCharge: false,
      },
      goedgekeurdeUren: 40,
      wekenZonderTimesheet: [],
      vorigeTotalen: [3600, 3700],
      zelfdePeriodeAlGefactureerd: false,
    },
  },
  {
    id: "test-concept-4",
    naam: "Test – QC E",
    klantNaam: "Test Offshore GmbH",
    periodeLabel: "week 48",
    bedrag: 2700,
    href: null,
    nietTeBepalen: ["Bedrag vergeleken met eerdere facturen van deze persoon bij deze klant"],
    invoer: {
      factuur: {
        emailTo: "ap@test-offshore.de",
        purchaseOrder: "TOF-2026-118",
        attention: "Accounts Payable",
        projectManager: "H. Vogel",
        vatReverseCharge: true,
        uren: 36,
        total: 2700,
        periode: "2026-W48",
      },
      klant: { land: "DE", btwNummer: "DE298765431" },
      plaatsing: {
        poNumber: "TOF-2026-118",
        invoiceAttention: "Accounts Payable",
        projectManager: "H. Vogel",
        salesVatReverseCharge: true,
      },
      goedgekeurdeUren: 36,
      wekenZonderTimesheet: [],
      vorigeTotalen: [],
      zelfdePeriodeAlGefactureerd: false,
    },
  },
];

// ===========================================================================
// Afspraken per persoon (A1): de kaart uit mockups/a1-afspraken.html
// ===========================================================================

/** Eén urenstaat als rekenvoorbeeld; de bedragen komen uit `computeTimesheetMoney`. */
export type TestUrenstaat = {
  weekLabel: string;
  entries: { date: Date; hours: number }[];
  overtimeHours: number | null;
  kilometers: number | null;
};

/** Eén voorbeeld-afsprakenkaart: de plaatsing plus wie het is. */
export type TestAfspraak = {
  placementId: string;
  naam: string;
  klantNaam: string;
  functie: string;
  isZZP: boolean;
  /** ZZP, via een bureau, of eigen personeel in loondienst. */
  soort: AfspraakSoort;
  cadans: Cadans;
  plaatsing: AfspraakPlaatsing & AfspraakBron["plaatsing"];
  /** Wat bij de klant hoort: het facturatieritme, de termijn en de factuurmail. */
  klant: { billingCycle: string; paymentTermDays: number; invoiceEmail: string | null };
  /** Wat bij de persoon zelf hoort (dossier). */
  persoon: { iban: string | null; kvkNumber: string | null; vatNumber: string | null; companyName: string | null };
  contract: AfspraakBron["contract"];
  /** De laatste week met uren, of null als er nog niets is ingeleverd. */
  laatsteWeek: TestUrenstaat | null;
  href: string | null;
};

/** Maandag t/m zondag van voorbeeldweek 48 (23 – 29 november 2026). */
const dag48 = (i: number, hours: number) => ({
  date: new Date(2026, 10, 23 + i, 12, 0, 0),
  hours,
});

/** De nulstand van de toeslagmotor — per kaart zetten we alleen aan wat geldt. */
const GEEN_TOESLAGEN = {
  rateUnit: "HOUR",
  weekendSurchargeBuy: 0,
  weekendSurchargeSell: 0,
  overtimeSurchargeBuy: 0,
  overtimeSurchargeSell: 0,
  kmRateBuy: 0,
  kmRateSell: 0,
} as const;

/** Eén voorbeeldcontract — alleen bij de kaarten die er al een hebben. */
const TEST_CONTRACT = {
  number: "Q4S-OVO-2026-004",
  status: "SIGNED",
  noticePeriod: "twee (2) weken",
  insuranceCover: "€ 2.500.000,-",
  paymentTermDays: 30,
  vatReverseCharge: false,
  invoiceEmail: "admin@q4s.nl",
  signDate: new Date(2026, 9, 12),
  rateDay: "",
  rateOvertime: "125% vanaf het 9e uur",
  rateSaturday: "150%",
  rateSunday: "200%",
  rateOffshore: "",
  rateShift: "110%",
  kmRate: "€ 0,23 per km",
};

export const TEST_AFSPRAKEN: TestAfspraak[] = [
  {
    placementId: "test-plaatsing-4",
    naam: "Test – Lasser D",
    klantNaam: "Test Staalbouw BV",
    functie: "Lasser TIG/MIG",
    isZZP: true,
    soort: "zzp",
    cadans: WEEK,
    href: null,
    klant: { billingCycle: "WEEK", paymentTermDays: 30, invoiceEmail: "facturen@test-staalbouw.nl" },
    persoon: { iban: "NL00TEST0123456789", kvkNumber: "99887766", vatNumber: "NL009988776B01", companyName: "Test Lasbedrijf D" },
    contract: TEST_CONTRACT,
    plaatsing: {
      ...GEEN_TOESLAGEN,
      title: "Lasser TIG/MIG",
      workLocation: "Test Werf Vlissingen",
      startDate: new Date(2026, 1, 2),
      endDate: null,
      allIn: false,
      currency: "EUR",
      approverNames: "M. de Boer, P. Jansen",
      costRate: 77,
      chargeRate: 85,
      // Meeruren in twee trappen: vanaf het 9e uur +25%, vanaf het 11e +50%.
      otFromHours: 8,
      ot1Hours: 2,
      weekdaySurchargeBuy: 15,
      weekdaySurchargeSell: 25,
      weekday2SurchargeBuy: 25,
      weekday2SurchargeSell: 50,
      saturdaySurchargeBuy: 15,
      saturdaySurchargeSell: 25,
      sundaySurchargeBuy: 40,
      sundaySurchargeSell: 50,
      shiftEnabled: true,
      shiftSurchargeBuy: 10,
      shiftSurchargeSell: 15,
      kmRateBuy: 0.23,
      kmRateSell: 0.23,
      maxPaidHoursPerDay: 12,
      poNumber: "PO-4471",
      invoiceAttention: "Crediteurenadministratie",
      projectManager: "M. de Boer",
      salesVatReverseCharge: false,
      vatReverseCharge: false,
      isZZP: true,
    },
    laatsteWeek: {
      weekLabel: "week 48",
      entries: [dag48(0, 8), dag48(1, 10), dag48(2, 12), dag48(3, 8), dag48(4, 8), dag48(5, 8)],
      overtimeHours: null,
      kilometers: 312,
    },
  },
  {
    placementId: "test-plaatsing-3",
    naam: "Test – NDO C",
    klantNaam: "Test Offshore GmbH",
    functie: "NDO-inspecteur niveau 2",
    isZZP: true,
    soort: "zzp",
    cadans: MAAND,
    href: null,
    klant: { billingCycle: "MONTH", paymentTermDays: 45, invoiceEmail: "ap@test-offshore.de" },
    persoon: { iban: "NL00TEST0987654321", kvkNumber: "11223344", vatNumber: "DE298765431", companyName: "Test NDO Services" },
    contract: { ...TEST_CONTRACT, number: "Q4S-OVO-2026-007", vatReverseCharge: true, paymentTermDays: 21, rateOffshore: "125%", rateShift: "" },
    plaatsing: {
      ...GEEN_TOESLAGEN,
      title: "NDO-inspecteur niveau 2",
      workLocation: "Test Yard Emden",
      startDate: new Date(2026, 5, 15),
      endDate: new Date(2027, 2, 31),
      allIn: false,
      currency: "EUR",
      approverNames: "H. Vogel",
      costRate: 95,
      chargeRate: 118,
      offshoreEnabled: true,
      offshoreSurchargeBuy: 20,
      offshoreSurchargeSell: 25,
      overtimeSurchargeBuy: 10,
      overtimeSurchargeSell: 15,
      maxPaidHoursPerDay: null,
      poNumber: "TOF-2026-118",
      invoiceAttention: "Accounts Payable",
      projectManager: "H. Vogel",
      salesVatReverseCharge: true,
      vatReverseCharge: true,
      isZZP: true,
    },
    laatsteWeek: {
      weekLabel: "week 48",
      entries: [dag48(0, 12), dag48(1, 12), dag48(2, 12), dag48(3, 12)],
      overtimeHours: 4,
      kilometers: null,
    },
  },
  {
    placementId: "test-plaatsing-9",
    naam: "Test – Inspecteur I",
    klantNaam: "Test Chane Terminal",
    functie: "QA/QC-inspecteur",
    isZZP: false,
    soort: "eigen",
    cadans: WEEK,
    href: null,
    klant: { billingCycle: "FOUR_WEEKS", paymentTermDays: 30, invoiceEmail: null },
    persoon: { iban: null, kvkNumber: null, vatNumber: null, companyName: null },
    contract: null,
    plaatsing: {
      ...GEEN_TOESLAGEN,
      title: "QA/QC-inspecteur",
      workLocation: "Test Chane Terminal Vlaardingen",
      startDate: new Date(2025, 8, 1),
      endDate: null,
      allIn: true,
      currency: "EUR",
      costRate: 420,
      chargeRate: 520,
      rateUnit: "DAY",
      salesVatReverseCharge: false,
      vatReverseCharge: false,
      isZZP: false,
    },
    laatsteWeek: null,
  },
  // Via een detacheringsbureau, en de afspraak is nog niet rond: geen
  // verkooptarief, geen contract. Zo heeft de weergave "Onvolledig" inhoud.
  {
    placementId: "test-plaatsing-10",
    naam: "Test – Fitter J",
    klantNaam: "Test Staalbouw BV",
    functie: "Pijpfitter",
    isZZP: false,
    soort: "bureau",
    cadans: WEEK,
    href: null,
    klant: { billingCycle: "WEEK", paymentTermDays: 30, invoiceEmail: "facturen@test-staalbouw.nl" },
    persoon: { iban: null, kvkNumber: null, vatNumber: null, companyName: "Test Flexbureau BV" },
    contract: null,
    plaatsing: {
      ...GEEN_TOESLAGEN,
      title: "Pijpfitter",
      workLocation: null,
      startDate: new Date(2026, 10, 16),
      endDate: null,
      allIn: false,
      currency: "EUR",
      costRate: 58,
      chargeRate: 0,
      salesVatReverseCharge: false,
      vatReverseCharge: false,
      isZZP: false,
    },
    laatsteWeek: null,
  },
];

/** De voorbeeldkaarten als personenlijst (/facturatie/afspraken). */
export function testAfspraakPersonen(): AfspraakPersoon[] {
  return TEST_AFSPRAKEN.map((k) => ({
    id: k.placementId,
    naam: k.naam,
    functie: k.functie,
    klantNaam: k.klantNaam,
    soort: k.soort,
    costRate: k.plaatsing.costRate,
    chargeRate: k.plaatsing.chargeRate,
    rateUnit: k.plaatsing.rateUnit ?? "HOUR",
    betaaltermijn: k.contract?.paymentTermDays ?? null,
    inleverritme: cadansLabel(k.cadans),
    ontbreekt: ontbrekendeAfspraken({
      soort: k.soort,
      costRate: k.plaatsing.costRate,
      chargeRate: k.plaatsing.chargeRate,
      hasClient: true,
      iban: k.persoon.iban,
      kvkNumber: k.persoon.kvkNumber,
      heeftContract: k.contract !== null,
    }),
  }));
}

/** Eén voorbeeldkaart als `AfspraakBron` voor het dossier. */
export function testAfspraakBron(k: TestAfspraak): AfspraakBron {
  return {
    plaatsing: k.plaatsing,
    soort: k.soort,
    klantNaam: k.klantNaam,
    billingCycle: k.klant.billingCycle,
    klantTermijn: k.klant.paymentTermDays,
    klantFactuurmail: k.klant.invoiceEmail,
    cadans: k.cadans,
    iban: k.persoon.iban,
    kvkNumber: k.persoon.kvkNumber,
    vatNumber: k.persoon.vatNumber,
    companyName: k.persoon.companyName,
    contract: k.contract,
  };
}

// ===========================================================================
// Inkoop · Verkoop · Bonnetjes (v2): drie lijsten die elkaars tegenhanger tonen
//
// De plaatsing-id's en perioden zijn met opzet op elkaar afgestemd, zodat de
// koppeling (src/lib/factuur-koppel.ts) in Testmodus echt iets te koppelen
// heeft: één paar dat klopt, één met een afwijking, één inkoop zonder verkoop,
// één verkoop zonder inkoop en één verzamelfactuur over vier weken.
//
// Ook de koppeling met de URENSTATEN (src/lib/inkoop-timesheet.ts) staat erin,
// met alle toestanden die de kolom Timesheets kan tonen: compleet en sluitend,
// uren die afwijken, een maandfactuur met een ontbrekende week, een week die al
// op een eigen inkoopfactuur staat (dubbel), een concept-urenstaat, en een
// factuur zonder plaatsing die aan niets te koppelen valt.
// ===========================================================================

/** De weken van november 2026 — de maandfactuur van Test – NDO C. */
const TEST_MAAND = ["2026-W45", "2026-W46", "2026-W47", TEST_WEEK];

/** Eén week van een testfactuur; `uren: null` = voor die week is er geen urenstaat. */
type TestWeekStaat = {
  week: string;
  uren: number | null;
  km?: number | null;
  /** DRAFT | SUBMITTED | APPROVED | INVOICED — standaard goedgekeurd. */
  status?: string;
  /** Wat wij over die week verwachten te betalen (excl. btw). */
  excl?: number;
  /** Deze week staat al op een zelfgemaakte inkoopfactuur (dubbel betalen). */
  opInkoopfactuur?: string;
  /** Deze week staat al op een verkoopfactuur. */
  opVerkoopfactuur?: string;
};

/**
 * De urenstaten van één testfactuur, door dezelfde `koppelTimesheets` als de
 * echte gegevens — zo klopt elke telling (gevonden/nodig, totalen, dubbel) in
 * Testmodus met wat de koppelregel zou doen. Geen plaatsing = niet gekoppeld.
 */
function testTimesheets(placementId: string | null, staten: TestWeekStaat[]): TimesheetKoppeling {
  const weken = staten.map((s) => s.week);
  const basis: WekenVanFactuur = placementId
    ? { weken, bron: weken.length === 1 ? "weekkey" : "periode", reden: null }
    : { weken, bron: "geen", reden: "geen plaatsing gekoppeld — een urenstaat hangt aan een plaatsing" };
  return koppelTimesheets(basis, (week) => {
    const s = staten.find((x) => x.week === week);
    if (!s || s.uren === null) return null;
    return {
      ...legeTimesheetWeek(week),
      timesheetId: `test-urenstaat-${placementId}-${week}`,
      uren: s.uren,
      km: s.km ?? null,
      status: s.status ?? "APPROVED",
      verwachtExcl: s.excl ?? null,
      opInkoopfactuur: s.opInkoopfactuur ? { id: `test-eigen-inkoop-${week}`, nummer: s.opInkoopfactuur } : null,
      opVerkoopfactuur: s.opVerkoopfactuur ? { id: `test-verkoop-${week}`, nummer: s.opVerkoopfactuur } : null,
      // Testmodus: de knoppen doen niets, dus ook geen link naar een weekpagina.
      href: null,
    };
  });
}

/** De facturen die de freelancers ons stuurden. */
export function testInkoop(now: Date): InkoopLijstRij[] {
  const dag = (n: number) => new Date(now.getTime() - n * DAG);
  const vervalt = (n: number) => new Date(now.getTime() + n * DAG);
  const rij = (over: Partial<InkoopLijstRij> & Pick<InkoopLijstRij, "id" | "naam" | "exclBtw">): InkoopLijstRij => ({
    nummer: null,
    klantNaam: "Test Staalbouw BV",
    placementId: null,
    periodes: [TEST_WEEK],
    periodeLabel: "week 48",
    bedrag: round(over.exclBtw * 1.21),
    datum: dag(5),
    vervalt: vervalt(25),
    heeftBestand: true,
    status: "APPROVED",
    matched: true,
    urenFactuur: 40,
    tariefFactuur: 40,
    kmFactuur: null,
    urenStaat: 40,
    tariefContract: 40,
    verwachtExcl: over.exclBtw,
    dagtarief: false,
    poContract: "PO-4471",
    poFactuur: "PO-4471",
    ibanDossier: "NL00TEST0123456789",
    ibanFactuur: "NL00TEST0123456789",
    timesheets: testTimesheets(over.placementId ?? null, [{ week: TEST_WEEK, uren: 40, excl: over.exclBtw }]),
    ...over,
  });
  return [
    // Klopt met de verkoop van dezelfde week: marge € 616,00. De keten sluit:
    // factuur 40 u = urenstaat 40 u = onze verkoopfactuur 40 u (ketting-icoon).
    rij({
      id: "test-inkoop-6", naam: "Test – Fitter F", nummer: "TEST-F-2026-11", placementId: "test-plaatsing-6", exclBtw: 1600,
      timesheets: testTimesheets("test-plaatsing-6", [
        { week: TEST_WEEK, uren: 40, excl: 1600, opVerkoopfactuur: "TEST-2026-0046" },
      ]),
    }),
    // Afwijking: 44 u à € 50 op de factuur, 40 u à € 42 volgens staat en contract,
    // en 400 km op de factuur tegen 312 km op de urenstaat.
    rij({
      id: "test-inkoop-4", naam: "Test – Lasser D", nummer: "TEST-D-2026-48", placementId: "test-plaatsing-4",
      exclBtw: 2200, matched: false, status: "DISPUTED", vervalt: vervalt(-3),
      urenFactuur: 44, tariefFactuur: 50, kmFactuur: 400, urenStaat: 40, tariefContract: 42, verwachtExcl: 1680,
      timesheets: testTimesheets("test-plaatsing-4", [{ week: TEST_WEEK, uren: 40, km: 312, excl: 1680 }]),
    }),
    // Nog te controleren; maandfactuur over vier weken waarvan de urenstaat van
    // week 46 ontbreekt (168 u gefactureerd, 126 u op de staten), en de IBAN
    // wijkt af van het dossier.
    rij({
      id: "test-inkoop-3", naam: "Test – NDO C", nummer: "TEST-C-2026-07", placementId: "test-plaatsing-3",
      klantNaam: "Test Offshore GmbH", periodes: TEST_MAAND, periodeLabel: "november 2026",
      exclBtw: 15840, status: "NEW", matched: null, vervalt: vervalt(2),
      urenFactuur: 168, tariefFactuur: 95, urenStaat: 126, tariefContract: 95, verwachtExcl: 11970,
      poContract: "TOF-2026-118", poFactuur: "TOF-2026-118", ibanFactuur: "NL91INGB0001234567",
      timesheets: testTimesheets("test-plaatsing-3", [
        { week: "2026-W45", uren: 42, excl: 3990 },
        { week: "2026-W46", uren: null },
        { week: "2026-W47", uren: 42, excl: 3990 },
        { week: TEST_WEEK, uren: 42, excl: 3990 },
      ]),
    }),
    // Al betaald — maar deze week staat óók al op onze eigen inkoopfactuur
    // INK-2026-0031: dubbel, dus niet nog een keer uitbetalen.
    rij({
      id: "test-inkoop-5", naam: "Test – QC E", nummer: "TEST-E-2026-48", placementId: "test-plaatsing-5",
      klantNaam: "Test Offshore GmbH", exclBtw: 1800, status: "PAID", datum: dag(28), vervalt: vervalt(-9),
      urenFactuur: 36, tariefFactuur: 50, urenStaat: 36, tariefContract: 50,
      timesheets: testTimesheets("test-plaatsing-5", [
        { week: TEST_WEEK, uren: 36, excl: 1800, status: "INVOICED", opInkoopfactuur: "INK-2026-0031", opVerkoopfactuur: "TEST-2026-0042" },
      ]),
    }),
    // Geen plaatsing gekoppeld, niets uitgelezen: niets om aan te koppelen of te toetsen.
    rij({
      id: "test-inkoop-8", naam: "Test – NDO H", klantNaam: null, periodes: [], periodeLabel: "onbekend",
      exclBtw: 1280, status: "NEW", matched: null, vervalt: null, heeftBestand: false,
      urenFactuur: null, tariefFactuur: null, urenStaat: null, tariefContract: null, verwachtExcl: null,
      poContract: null, poFactuur: null, ibanDossier: null, ibanFactuur: null,
      timesheets: testTimesheets(null, []),
    }),
  ];
}

/** Onze facturen aan de klant — de tegenhangers van hierboven. */
export function testVerkoop(now: Date): VerkoopLijstRij[] {
  const dag = (n: number) => new Date(now.getTime() - n * DAG);
  const rij = (over: Partial<VerkoopLijstRij> & Pick<VerkoopLijstRij, "id" | "nummer" | "exclBtw">): VerkoopLijstRij => ({
    klantNaam: "Test Staalbouw BV",
    persoonNaam: null,
    placementId: null,
    periodes: [TEST_WEEK],
    periodeLabel: "week 48",
    bedrag: round(over.exclBtw * 1.21),
    datum: dag(4),
    dueDate: new Date(now.getTime() + 26 * DAG),
    status: "SENT",
    uren: 40,
    tarief: null,
    timesheets: testTimesheets(over.placementId ?? null, [{ week: TEST_WEEK, uren: 40 }]),
    ...over,
  });
  return [
    rij({
      id: "test-verkoop-6", nummer: "TEST-2026-0046", persoonNaam: "Test – Fitter F",
      placementId: "test-plaatsing-6", exclBtw: 2216, status: "READY", dueDate: new Date(now.getTime() + 30 * DAG),
      tarief: 55.4,
      timesheets: testTimesheets("test-plaatsing-6", [
        { week: TEST_WEEK, uren: 40, excl: 1600, opVerkoopfactuur: "TEST-2026-0046" },
      ]),
    }),
    rij({
      id: "test-verkoop-4", nummer: "TEST-2026-0045", persoonNaam: "Test – Lasser D",
      placementId: "test-plaatsing-4", exclBtw: 2800, tarief: 70,
      timesheets: testTimesheets("test-plaatsing-4", [{ week: TEST_WEEK, uren: 40, km: 312, excl: 1680 }]),
    }),
    // Te laat: 13 dagen over de vervaldatum.
    rij({
      id: "test-verkoop-5", nummer: "TEST-2026-0042", persoonNaam: "Test – QC E", klantNaam: "Test Offshore GmbH",
      placementId: "test-plaatsing-5", exclBtw: 2700, datum: dag(43), dueDate: new Date(now.getTime() - 13 * DAG),
      uren: 36, tarief: 75,
      timesheets: testTimesheets("test-plaatsing-5", [
        { week: TEST_WEEK, uren: 36, excl: 1800, status: "INVOICED", opInkoopfactuur: "INK-2026-0031", opVerkoopfactuur: "TEST-2026-0042" },
      ]),
    }),
    // Verzamelfactuur over vier weken: de marge per week is niet 1-op-1 te bepalen,
    // en van week 46 is er (net als bij de inkoopfactuur) geen urenstaat.
    rij({
      id: "test-verkoop-3", nummer: "TEST-2026-0040", persoonNaam: "Test – NDO C", klantNaam: "Test Offshore GmbH",
      placementId: "test-plaatsing-3", periodes: TEST_MAAND, periodeLabel: "november 2026",
      exclBtw: 19824, status: "PAID", datum: dag(35), dueDate: new Date(now.getTime() - 5 * DAG),
      uren: 168, tarief: 118,
      timesheets: testTimesheets("test-plaatsing-3", [
        { week: "2026-W45", uren: 42, excl: 3990 },
        { week: "2026-W46", uren: null },
        { week: "2026-W47", uren: 42, excl: 3990 },
        { week: TEST_WEEK, uren: 42, excl: 3990 },
      ]),
    }),
    // Concept zonder inkoopfactuur ertegenover (de persoon stuurde nog niets);
    // zijn urenstaat staat nog als concept, dus er is nog geen verwacht bedrag.
    rij({
      id: "test-verkoop-2", nummer: "TEST-2026-0047", persoonNaam: "Test – Fitter B",
      placementId: "test-plaatsing-2", exclBtw: 2394, status: "DRAFT", datum: dag(1),
      uren: 38, tarief: 63,
      timesheets: testTimesheets("test-plaatsing-2", [{ week: TEST_WEEK, uren: 38, status: "DRAFT" }]),
    }),
  ];
}

/** De bonnetjes die binnenkomen: met en zonder persoon, met en zonder doorbelasten. */
export function testBonnetjes(now: Date): BonLijstRij[] {
  const dag = (n: number) => new Date(now.getTime() - n * DAG);
  return [
    { id: "test-bon-1", leverancier: "Test Shell", omschrijving: "brandstof naar de werf", categorie: "REIS", naam: "Test – Lasser D", plaatsingLabel: "Test Staalbouw BV", datum: dag(3), bedrag: 84.2, doorbelasten: true, doorbelast: false, status: "APPROVED", voorQ4S: false, heeftBestand: true },
    { id: "test-bon-2", leverancier: "Test Hotel Emden", omschrijving: "2 nachten", categorie: "VERBLIJF", naam: "Test – NDO C", plaatsingLabel: "Test Offshore GmbH", datum: dag(6), bedrag: 212.5, doorbelasten: true, doorbelast: true, status: "PAID", voorQ4S: false, heeftBestand: true },
    { id: "test-bon-3", leverancier: "Test Bouwmaat", omschrijving: "handschoenen + vizier", categorie: "MATERIAAL", naam: null, plaatsingLabel: null, datum: dag(1), bedrag: 48.95, doorbelasten: false, doorbelast: false, status: "NEW", voorQ4S: false, heeftBestand: true },
    { id: "test-bon-4", leverancier: "Test Q-Park", omschrijving: "parkeren Rotterdam", categorie: "PARKEREN", naam: null, plaatsingLabel: null, datum: dag(2), bedrag: 12.5, doorbelasten: false, doorbelast: false, status: "NEW", voorQ4S: true, heeftBestand: false },
    { id: "test-bon-5", leverancier: "Test Lunchroom", omschrijving: "lunch met de klant", categorie: "ETEN", naam: "Test – QC E", plaatsingLabel: "Test Offshore GmbH", datum: dag(9), bedrag: 38, doorbelasten: false, doorbelast: false, status: "REJECTED", voorQ4S: false, heeftBestand: false },
  ];
}
