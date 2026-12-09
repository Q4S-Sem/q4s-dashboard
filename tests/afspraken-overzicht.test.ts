import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AFSPRAAK_WEERGAVEN,
  afspraakMarge,
  afspraakSoort,
  afsprakenSecties,
  compleetheid,
  inAfspraakWeergave,
  nietVastgelegd,
  ontbrekendeAfspraken,
  SOORT_LABEL,
  type AfspraakBron,
  type AfspraakPersoon,
} from "../src/lib/afspraken-overzicht";
import { formatCurrency } from "../src/lib/utils";

const persoon = (over: Partial<AfspraakPersoon>): AfspraakPersoon => ({
  id: "p1",
  naam: "Jordy Balder",
  functie: "Lasser TIG/MIG",
  klantNaam: "HSM Smulders",
  soort: "zzp",
  costRate: 42,
  chargeRate: 70,
  rateUnit: "HOUR",
  betaaltermijn: 30,
  inleverritme: "elke week",
  ontbreekt: [],
  ...over,
});

/** De nulstand van de toeslagmotor — per test zetten we alleen aan wat geldt. */
const GEEN_TOESLAGEN = {
  costRate: 42,
  chargeRate: 70,
  rateUnit: "HOUR",
  weekendSurchargeBuy: 0,
  weekendSurchargeSell: 0,
  overtimeSurchargeBuy: 0,
  overtimeSurchargeSell: 0,
  kmRateBuy: 0,
  kmRateSell: 0,
};

const bron = (over: Partial<AfspraakBron>): AfspraakBron => ({
  plaatsing: { ...GEEN_TOESLAGEN },
  soort: "zzp",
  klantNaam: "HSM Smulders",
  billingCycle: "WEEK",
  klantTermijn: 30,
  klantFactuurmail: "facturen@hsm.nl",
  cadans: { soort: "week" },
  iban: "NL00TEST0123456789",
  kvkNumber: "12345678",
  vatNumber: "NL001234567B01",
  companyName: "Balder Welding",
  contract: null,
  ...over,
});

const veld = (s: ReturnType<typeof afsprakenSecties>, sectie: string, label: string) =>
  s.find((x) => x.id === sectie)!.velden.find((v) => v.label === label)!;

test("afspraakSoort: ZZP, bureau en eigen personeel", () => {
  assert.equal(afspraakSoort("ZZP"), "zzp");
  assert.equal(afspraakSoort("uitzend"), "bureau");
  assert.equal(afspraakSoort("LOONDIENST"), "eigen");
  // Onbekend of leeg = ZZP, want dat is de regel bij Q4S.
  assert.equal(afspraakSoort(null), "zzp");
  assert.equal(afspraakSoort("iets anders"), "zzp");
  assert.equal(SOORT_LABEL.bureau, "Via bureau");
});

test("weergaven: elke persoon zit in Alle, Onvolledig toont alleen gebreken", () => {
  const compleet = persoon({});
  const kapot = persoon({ ontbreekt: ["IBAN"] });
  const bureau = persoon({ soort: "bureau" });
  for (const r of [compleet, kapot, bureau]) assert.equal(inAfspraakWeergave(r, "alle"), true);
  assert.equal(inAfspraakWeergave(kapot, "onvolledig"), true);
  assert.equal(inAfspraakWeergave(compleet, "onvolledig"), false);
  assert.equal(inAfspraakWeergave(bureau, "bureau"), true);
  assert.equal(inAfspraakWeergave(bureau, "zzp"), false);
  assert.deepEqual(AFSPRAAK_WEERGAVEN.map((w) => w.id), ["alle", "zzp", "bureau", "onvolledig"]);
});

test("afspraakMarge: verkoop min inkoop, op centen", () => {
  assert.equal(afspraakMarge({ costRate: 42, chargeRate: 70 }), 28);
  assert.equal(afspraakMarge({ costRate: 49.555, chargeRate: 70 }), 20.45);
  assert.equal(afspraakMarge({ costRate: 70, chargeRate: 70 }), 0);
  // Een negatieve marge is óók een uitkomst die je wilt zien, geen nul.
  assert.equal(afspraakMarge({ costRate: 75, chargeRate: 70 }), -5);
});

test("ontbrekendeAfspraken: alleen de harde dingen", () => {
  const basis = { soort: "zzp" as const, costRate: 42, chargeRate: 70, hasClient: true, iban: "NL00", kvkNumber: "123", heeftContract: true };
  assert.deepEqual(ontbrekendeAfspraken(basis), []);
  assert.deepEqual(ontbrekendeAfspraken({ ...basis, costRate: 0 }), ["inkooptarief"]);
  assert.deepEqual(ontbrekendeAfspraken({ ...basis, chargeRate: 0 }), ["verkooptarief"]);
  assert.deepEqual(ontbrekendeAfspraken({ ...basis, chargeRate: 42 }), ["marge"]);
  assert.deepEqual(ontbrekendeAfspraken({ ...basis, hasClient: false }), ["klant"]);
  assert.deepEqual(ontbrekendeAfspraken({ ...basis, iban: "  ", kvkNumber: null }), ["IBAN", "KvK-nummer"]);
  assert.deepEqual(ontbrekendeAfspraken({ ...basis, heeftContract: false }), ["contract"]);
});

test("ontbrekendeAfspraken: eigen personeel stuurt geen factuur", () => {
  const eigen = { soort: "eigen" as const, costRate: 0, chargeRate: 70, hasClient: true, iban: null, kvkNumber: null, heeftContract: true };
  // Geen inkooptarief nodig (loon), geen IBAN of KvK voor een eigen medewerker.
  assert.deepEqual(ontbrekendeAfspraken(eigen), []);
});

test("secties: elke sectie staat er altijd, ook als alles leeg is", () => {
  const s = afsprakenSecties(bron({}));
  assert.deepEqual(s.map((x) => x.id), ["wie", "tarief", "overuren", "toeslagen", "onkosten", "factureren", "betalen", "papieren"]);
  // Geen enkele sectie is leeg: dat is het punt — je ziet ook wat er mist.
  assert.ok(s.every((x) => x.velden.length > 0));
});

test("secties: tarieven en marge komen uit de plaatsing", () => {
  const s = afsprakenSecties(bron({}));
  assert.equal(veld(s, "tarief", "Eenheid").waarde, "Uurtarief");
  assert.equal(veld(s, "tarief", "Inkoop/u").waarde, formatCurrency(42));
  assert.equal(veld(s, "tarief", "Verkoop/u").waarde, formatCurrency(70));
  assert.equal(veld(s, "tarief", "Marge/u").waarde, formatCurrency(28));
});

test("secties: een dagtarief heet overal per dag", () => {
  const s = afsprakenSecties(bron({ plaatsing: { ...GEEN_TOESLAGEN, rateUnit: "DAY", costRate: 420, chargeRate: 520 } }));
  assert.equal(veld(s, "tarief", "Eenheid").waarde, "Dagtarief");
  assert.equal(veld(s, "tarief", "Inkoop/dag").waarde, formatCurrency(420));
});

test("secties: de meeruren-treden worden uitgeschreven", () => {
  const s = afsprakenSecties(
    bron({
      plaatsing: {
        ...GEEN_TOESLAGEN,
        otFromHours: 8,
        ot1Hours: 2,
        weekdaySurchargeBuy: 15,
        weekdaySurchargeSell: 25,
        weekday2SurchargeBuy: 25,
        weekday2SurchargeSell: 50,
      },
    }),
  );
  assert.equal(veld(s, "overuren", "Meeruren vanaf").waarde, "8 uur per dag");
  assert.equal(veld(s, "overuren", "Trap 1").waarde, "uur 9 t/m 10: +15% → +25%");
  assert.equal(veld(s, "overuren", "Trap 2").waarde, "vanaf uur 11: +25% → +50%");
});

test("secties: een toeslag met een uit-vlag geldt niet", () => {
  const uit = afsprakenSecties(
    bron({ plaatsing: { ...GEEN_TOESLAGEN, offshoreSurchargeBuy: 20, offshoreSurchargeSell: 25, offshoreEnabled: false } }),
  );
  assert.equal(veld(uit, "toeslagen", "Offshore").waarde, null);
  const aan = afsprakenSecties(
    bron({ plaatsing: { ...GEEN_TOESLAGEN, offshoreSurchargeBuy: 20, offshoreSurchargeSell: 25, offshoreEnabled: true } }),
  );
  assert.equal(veld(aan, "toeslagen", "Offshore").waarde, "+20% → +25%");
});

test("secties: factureren volgt het ritme en de btw-afspraken van de klant", () => {
  const s = afsprakenSecties(bron({ billingCycle: "FOUR_WEEKS", plaatsing: { ...GEEN_TOESLAGEN, salesVatReverseCharge: true, vatReverseCharge: true } }));
  assert.equal(veld(s, "factureren", "Factuurperiode klant").waarde, "Per 4 weken");
  assert.equal(veld(s, "factureren", "Btw naar de klant").waarde, "Btw verlegd");
  assert.equal(veld(s, "factureren", "Btw op zijn eigen factuur").waarde, "Btw verlegd");
  // Factuurmail van de plaatsing wint van die van de klant.
  assert.equal(veld(s, "factureren", "Factuurmail").waarde, "facturen@hsm.nl");
  const eigen = afsprakenSecties(bron({ soort: "eigen" }));
  assert.equal(veld(eigen, "factureren", "Btw op zijn eigen factuur").waarde, null);
});

test("secties: het contract vult opzegtermijn, verzekering en betaaltermijn", () => {
  const s = afsprakenSecties(
    bron({
      contract: {
        number: "Q4S-OVO-2026-004",
        status: "SIGNED",
        noticePeriod: "twee (2) weken",
        insuranceCover: "€ 2.500.000,-",
        paymentTermDays: 21,
        vatReverseCharge: true,
        invoiceEmail: "admin@q4s.nl",
        signDate: new Date(2026, 10, 2),
        rateDay: "€ 420,- per dag",
        rateOvertime: "125%",
        rateSaturday: "150%",
        rateSunday: "200%",
        rateOffshore: "",
        rateShift: "",
        kmRate: "€ 0,23",
      },
    }),
  );
  assert.equal(veld(s, "papieren", "Contract").waarde, "Q4S-OVO-2026-004 · SIGNED");
  assert.equal(veld(s, "papieren", "Opzegtermijn").waarde, "twee (2) weken");
  assert.equal(veld(s, "papieren", "Verzekering (dekking)").waarde, "€ 2.500.000,-");
  assert.equal(veld(s, "betalen", "Betaaltermijn freelancer").waarde, "21 dagen");
  assert.equal(veld(s, "tarief", "Dagtarief in het contract").waarde, "€ 420,- per dag");
  // Een leeg contractveld blijft "nog niet vastgelegd".
  assert.equal(veld(s, "overuren", "Overuren in het contract").waarde, "125%");
});

test("secties: velden zonder kolom in de database zijn als zodanig gemarkeerd", () => {
  const s = afsprakenSecties(bron({}));
  for (const [sectie, label] of [
    ["betalen", "G-rekening"],
    ["betalen", "WKA-percentage"],
    ["papieren", "Inlenersbeloning"],
    ["papieren", "Modelovereenkomst / VAR-nummer"],
    ["papieren", "BAV / AVB apart"],
    ["papieren", "Concurrentie- / relatiebeding"],
    ["papieren", "Vakantie- & feestdagenregeling"],
    ["onkosten", "Kost & inwoning"],
    ["onkosten", "Gereedschap & PBM"],
  ] as const) {
    const v = veld(s, sectie, label);
    assert.equal(v.waarde, null, label);
    assert.equal(v.geenVeld, true, label);
  }
});

test("compleetheid: vastgelegd, leeg en zonder-veld tellen op tot het totaal", () => {
  const s = afsprakenSecties(bron({}));
  const c = compleetheid(s);
  assert.equal(c.vastgelegd + c.leeg + c.geenVeld, c.totaal);
  assert.ok(c.vastgelegd > 0);
  assert.ok(c.geenVeld >= 9);
  assert.equal(nietVastgelegd(s).length, c.leeg + c.geenVeld);
  assert.ok(nietVastgelegd(s).includes("Betalen · G-rekening"));
});
