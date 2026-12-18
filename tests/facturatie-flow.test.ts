import { test } from "node:test";
import assert from "node:assert/strict";
import {
  afspraakVoorstellen,
  bronVanCheck,
  afspraakRegels,
  afspraakVinkjes,
  cadansVanKlant,
  eersteStap,
  geldTegels,
  groepeerOpenstaand,
  inleverKleur,
  inleverStand,
  landCode,
  openstaandTotaal,
  stapStatus,
  teBeslissen,
  uitzonderingen,
  verdeelWeek,
  verzendStand,
  voorstelKey,
  zonderGenegeerd,
  type AfspraakPlaatsing,
  type StapInvoer,
} from "../src/lib/facturatie-flow";
import {
  TEST_AFSPRAKEN,
  TEST_CONCEPTEN,
  TEST_INLEVER_ROWS,
  TEST_MARGE_REGELS,
  TEST_OPEN_VERKOOP,
  TEST_WEEK_ROWS,
  testPayables,
  testTeBetalen,
  testTeOntvangen,
} from "../src/lib/facturatie-testdata";
import { cadansLabel } from "../src/lib/inleverritme";
import { verzendControle } from "../src/lib/verzendcontrole";
import { formatCurrency } from "../src/lib/utils";

// ---------------------------------------------------------------------------
// De pure kant van "Deze week": de kolomverdeling en de drie geldtegels. Geen
// Prisma, geen fetch — alleen de voorbeeldgegevens uit facturatie-testdata.ts.
// ---------------------------------------------------------------------------

test("verdeelWeek: niet ingeleverd/wacht → binnen, fout → controleren, klaar → versturen", () => {
  const v = verdeelWeek(TEST_WEEK_ROWS);

  assert.deepEqual(
    v.binnen.map((r) => r.status),
    ["NIET_INGELEVERD", "WACHT"],
  );
  assert.deepEqual(
    v.controleren.map((r) => r.afwijkingen[0].tekst),
    ["Handtekening ontbreekt", "Gewerkte uren (totaal) op de factuur 44 — volgens de urenstaat 40 (4 uur te hoog)"],
  );
  // Per klant één groep, alfabetisch; zonder klant → "Onbekende klant".
  assert.deepEqual(
    v.versturen.map((g) => g.klantNaam),
    ["Onbekende klant", "Test Offshore GmbH", "Test Staalbouw BV"],
  );
  assert.deepEqual(
    v.versturen.map((g) => g.rows.length),
    [1, 2, 1],
  );
});

test("verdeelWeek: een geaccepteerde fout staat klaar om te versturen", () => {
  const geaccepteerd = TEST_WEEK_ROWS.find((r) => r.status === "FOUT" && r.geaccepteerd);
  assert.ok(geaccepteerd, "voorbeeldgegevens missen een geaccepteerde foutregel");
  const v = verdeelWeek([geaccepteerd]);
  assert.equal(v.controleren.length, 0);
  assert.equal(v.binnen.length, 0);
  assert.deepEqual(v.versturen, [{ klantNaam: "Test Offshore GmbH", rows: [geaccepteerd] }]);
});

test("verdeelWeek: een al gefactureerde week houdt zijn verkoopfactuur", () => {
  const v = verdeelWeek(TEST_WEEK_ROWS);
  const gefactureerd = v.versturen.flatMap((g) => g.rows).filter((r) => r.gefactureerd);
  assert.equal(gefactureerd.length, 1);
  assert.equal(gefactureerd[0].verkoopFactuurId, "test-verkoop-1");
  assert.equal(gefactureerd[0].verkoopFactuurNummer, "2026-0042");
});

test("verdeelWeek: elke voorbeeldregel staat in precies één kolom", () => {
  const v = verdeelWeek(TEST_WEEK_ROWS);
  const keys = [
    ...v.binnen.map((r) => r.key),
    ...v.controleren.map((r) => r.key),
    ...v.versturen.flatMap((g) => g.rows.map((r) => r.key)),
  ];
  assert.equal(keys.length, TEST_WEEK_ROWS.length);
  assert.equal(new Set(keys).size, TEST_WEEK_ROWS.length);
  assert.deepEqual(
    [...keys].sort(),
    TEST_WEEK_ROWS.map((r) => r.key).sort(),
  );
});

test("geldTegels: de drie bedragen van de voorbeeldweek", () => {
  const tegels = geldTegels({
    verkoop: TEST_OPEN_VERKOOP,
    inkoop: testPayables(new Date("2026-12-01T09:00:00")).map((p) => ({
      amount: p.total,
      status: p.status,
    })),
    marge: TEST_MARGE_REGELS,
  });
  assert.deepEqual(tegels, { teOntvangen: 19057.5, teBetalen: 8107, marge: 6064 });
});

test("geldTegels: alleen verstuurde verkoop en openstaande inkoop tellen mee", () => {
  const tegels = geldTegels({
    verkoop: [
      { total: 100, status: "SENT" },
      { total: 50, status: "OVERDUE" },
      { total: 999, status: "DRAFT" },
      { total: 999, status: "PAID" },
      { total: 999, status: "CANCELLED" },
    ],
    inkoop: [
      { amount: 10, status: "NEW" },
      { amount: 5, status: "APPROVED" },
      { amount: 999, status: "PAID" },
      { amount: 999, status: "DISPUTED" },
    ],
    // Uren onbekend = geen marge; de rest op 2 decimalen afgerond.
    marge: [
      { uren: null, costRate: 40, chargeRate: 60 },
      { uren: 37.33, costRate: 41.11, chargeRate: 61.22 },
    ],
  });
  assert.deepEqual(tegels, { teOntvangen: 150, teBetalen: 15, marge: 750.71 });
});

test("geldTegels: een lege week is overal nul", () => {
  assert.deepEqual(geldTegels({ verkoop: [], inkoop: [], marge: [] }), {
    teOntvangen: 0,
    teBetalen: 0,
    marge: 0,
  });
});

test("testPayables: één te late, één die bijna verloopt en twee later", () => {
  const now = new Date("2026-12-01T09:00:00");
  const rijen = testPayables(now);
  const dagen = (d: Date) => Math.round((d.getTime() - now.getTime()) / 86_400_000);
  // Oplopend op uitvoerdatum: te laat eerst.
  assert.deepEqual(rijen.map((p) => dagen(p.executionDate)), [-3, 1, 9, 21]);
  assert.ok(rijen.every((p) => p.status === "APPROVED" && p.hasIban));
});

// ===========================================================================
// stapStatus — welke stap heeft werk ("Begin hier")
// ===========================================================================

const DRUKKE_WEEK: StapInvoer = {
  inleveren: { verwacht: 14, binnen: 11 },
  uitzonderingen: 2,
  versturen: { klaar: 4, geblokkeerd: 1 },
  betalen: { open: 9, teLaat: 1 },
  openstaand: { bedrag: 19057.5, teLaat: 1 },
};

const LEGE_WEEK: StapInvoer = {
  inleveren: { verwacht: 0, binnen: 0 },
  uitzonderingen: 0,
  versturen: { klaar: 0, geblokkeerd: 0 },
  betalen: { open: 0, teLaat: 0 },
  openstaand: { bedrag: 0, teLaat: 0 },
};

test("stapStatus: de vijf stappen staan altijd in werkvolgorde", () => {
  assert.deepEqual(
    stapStatus(DRUKKE_WEEK).map((s) => s.key),
    ["inleveren", "uitzonderingen", "versturen", "betalen", "openstaand"],
  );
  assert.deepEqual(
    stapStatus(LEGE_WEEK).map((s) => s.key),
    ["inleveren", "uitzonderingen", "versturen", "betalen", "openstaand"],
  );
});

test("stapStatus: in een drukke week ligt er bij elke stap werk", () => {
  const stappen = stapStatus(DRUKKE_WEEK);
  assert.deepEqual(stappen.map((s) => s.werk), [true, true, true, true, true]);
  assert.deepEqual(stappen.map((s) => s.aantal), [3, 2, 5, 9, 1]);
  assert.equal(eersteStap(stappen)?.key, "inleveren");
});

test("stapStatus: een lege week heeft nergens werk en dus geen 'begin hier'", () => {
  const stappen = stapStatus(LEGE_WEEK);
  assert.deepEqual(stappen.map((s) => s.werk), [false, false, false, false, false]);
  assert.equal(eersteStap(stappen), null);
  assert.deepEqual(stappen.map((s) => s.aantal), [0, 0, 0, 0, 0]);
});

test("stapStatus: alles ingeleverd en nagekeken → begin bij versturen", () => {
  const stappen = stapStatus({
    ...LEGE_WEEK,
    inleveren: { verwacht: 8, binnen: 8 },
    versturen: { klaar: 3, geblokkeerd: 0 },
  });
  assert.equal(eersteStap(stappen)?.key, "versturen");
  assert.equal(stappen[0].regel, "Alles binnen — 8 van 8.");
  assert.equal(stappen[1].regel, "Geen uitzonderingen. Alles wat binnenkwam klopte.");
  assert.equal(stappen[2].regel, "3 facturen staan klaar om te versturen.");
});

test("stapStatus: openstaand vraagt alleen aandacht als er iets te laat is", () => {
  const rustig = stapStatus({ ...LEGE_WEEK, openstaand: { bedrag: 12100, teLaat: 0 } });
  assert.equal(rustig[4].werk, false);
  assert.equal(rustig[4].regel, `${formatCurrency(12100)} openstaand, alles binnen de termijn.`);
  const telaat = stapStatus({ ...LEGE_WEEK, openstaand: { bedrag: 12100, teLaat: 2 } });
  assert.equal(telaat[4].werk, true);
  // Het bedrag staat er altijd bij: dát is waar de kaart over gaat.
  assert.equal(telaat[4].regel, `${formatCurrency(12100)} openstaand, waarvan 2 facturen te laat.`);
});

// ===========================================================================
// afspraakRegels — de afsprakenkaart per persoon
// ===========================================================================

const KAAL: AfspraakPlaatsing = {
  costRate: 50,
  chargeRate: 60,
  weekendSurchargeBuy: 0,
  weekendSurchargeSell: 0,
  overtimeSurchargeBuy: 0,
  overtimeSurchargeSell: 0,
  kmRateBuy: 0,
  kmRateSell: 0,
};

test("afspraakRegels: tarief en marge per uur", () => {
  const regels = afspraakRegels(KAAL).filter((r) => r.groep === "tarief");
  assert.deepEqual(
    regels.map((r) => [r.label, r.waarde]),
    [
      ["Tarief inkoop → verkoop", `${formatCurrency(50)}/u → ${formatCurrency(60)}/u`],
      ["Marge", `${formatCurrency(10)}/u`],
    ],
  );
});

test("afspraakRegels: een dagtarief rekent per dag, niet per uur", () => {
  const regels = afspraakRegels({ ...KAAL, rateUnit: "DAY", costRate: 400, chargeRate: 480 });
  assert.equal(regels[0].waarde, `${formatCurrency(400)}/dag → ${formatCurrency(480)}/dag`);
  assert.equal(regels[1].waarde, `${formatCurrency(80)}/dag`);
});

test("afspraakRegels: zonder toeslagen blijft het bij tarief, marge en de btw-afspraak", () => {
  assert.deepEqual(
    afspraakRegels(KAAL).map((r) => r.groep),
    ["tarief", "tarief", "factuur", "factuur"],
  );
});

test("afspraakRegels: de overuren-trappen uit het contract in gewone taal", () => {
  const kaart = TEST_AFSPRAKEN[0];
  const regels = afspraakRegels(kaart.plaatsing).filter((r) => r.groep === "overuren");
  assert.deepEqual(
    regels.map((r) => [r.label, r.waarde]),
    [
      ["Tot en met 8 uur per dag", "100%"],
      ["Uur 9 t/m 10", "+25%"],
      ["Vanaf uur 11", "+50%"],
      ["Max. betaalde uren per dag", "12"],
    ],
  );
});

test("afspraakRegels: toeslagen en kilometers, alleen wat écht is afgesproken", () => {
  const regels = afspraakRegels(TEST_AFSPRAKEN[0].plaatsing).filter((r) => r.groep === "toeslagen");
  assert.deepEqual(
    regels.map((r) => [r.label, r.waarde]),
    [
      ["Zaterdag", "+25%"],
      ["Zondag & feestdagen", "+50%"],
      ["Ploegendienst (avond/nacht)", "+15%"],
      ["Kilometers", `${formatCurrency(0.23)} / km`],
    ],
  );
  // Offshore en buitenland staan uit → geen regel, geen "0%".
  assert.equal(regels.some((r) => /offshore|buitenland/i.test(r.label)), false);
});

test("afspraakRegels: een vast toeslagbedrag staat als €/u op de kaart", () => {
  const regels = afspraakRegels({
    ...KAAL,
    saturdaySurchargeSell: 7.5,
    saturdaySurchargeSellUnit: "FIXED",
  }).filter((r) => r.groep === "toeslagen");
  assert.deepEqual(regels.map((r) => r.waarde), [`+ ${formatCurrency(7.5)}/u`]);
});

test("afspraakRegels: de factuurafspraken van de plaatsing", () => {
  const regels = afspraakRegels(TEST_AFSPRAKEN[0].plaatsing).filter((r) => r.groep === "factuur");
  assert.deepEqual(
    regels.map((r) => [r.label, r.waarde]),
    [
      ["PO-nummer", "PO-4471"],
      ["T.a.v.", "Crediteurenadministratie"],
      ["Projectleider", "M. de Boer"],
      ["Btw naar de klant", "21% btw"],
      ["Btw op zijn eigen factuur", "21% btw"],
    ],
  );
});

test("afspraakRegels: btw verlegd staat er als zodanig", () => {
  const regels = afspraakRegels({
    ...KAAL,
    salesVatReverseCharge: true,
    vatReverseCharge: true,
  }).filter((r) => r.groep === "factuur");
  assert.deepEqual(regels.map((r) => r.waarde), ["Btw verlegd", "Btw verlegd"]);
});

test("afspraakRegels: iemand in loondienst stuurt geen eigen factuur", () => {
  const regels = afspraakRegels({ ...KAAL, isZZP: false }).filter((r) => r.groep === "factuur");
  assert.deepEqual(regels.map((r) => r.label), ["Btw naar de klant"]);
});

test("afspraakVinkjes: alleen btw en loondienst liggen al in de database vast", () => {
  const vinkjes = afspraakVinkjes({ isZZP: true, vatReverseCharge: true });
  assert.deepEqual(
    vinkjes.map((v) => [v.key, v.aan, v.vastgelegd]),
    [
      ["herinnering", true, false],
      ["portaal", false, false],
      ["loon", false, true],
      ["btw", true, true],
      ["zelf", false, false],
    ],
  );
  const loon = afspraakVinkjes({ isZZP: false, vatReverseCharge: false });
  assert.equal(loon.find((v) => v.key === "loon")?.aan, true);
});

// ===========================================================================
// uitzonderingen — de lijst die een mens moet afhandelen
// ===========================================================================

test("uitzonderingen: alleen weken met fouten of opmerkingen, belangrijkste bovenaan", () => {
  assert.deepEqual(
    uitzonderingen(TEST_WEEK_ROWS).map((r) => r.naam),
    ["Test – NDO C", "Test – Lasser D", "Test – Lasser G"],
  );
});

test("uitzonderingen: een geaccepteerde fout zakt naar onderen, een groene week valt weg", () => {
  const rijen = uitzonderingen(TEST_WEEK_ROWS);
  assert.equal(rijen.at(-1)?.geaccepteerd, true);
  assert.equal(rijen.some((r) => r.status === "KLAAR" && r.aantalWaarschuwingen === 0), false);
  assert.equal(rijen.some((r) => r.status === "NIET_INGELEVERD"), false);
});

test("teBeslissen: alleen fouten die nog niemand geaccepteerd heeft", () => {
  assert.deepEqual(
    teBeslissen(TEST_WEEK_ROWS).map((r) => r.naam),
    ["Test – NDO C", "Test – Lasser D"],
  );
});

test("inleverStand: pas binnen als álles binnen is", () => {
  assert.deepEqual(inleverStand(TEST_INLEVER_ROWS), { verwacht: 5, binnen: 2 });
  assert.deepEqual(TEST_INLEVER_ROWS.map(inleverKleur), [null, null, null, "oranje", "groen"]);
  // Loondienst: alleen de urenstaat, geen eigen factuur.
  assert.deepEqual(
    inleverStand([{ timesheetOntvangen: true, factuurOntvangen: false, factuurNvt: true }]),
    { verwacht: 1, binnen: 1 },
  );
  assert.deepEqual(inleverStand([]), { verwacht: 0, binnen: 0 });
});

test("uitzonderingen: een groene week met alleen een opmerking komt achteraan", () => {
  const groen = TEST_WEEK_ROWS.find((r) => r.status === "KLAAR" && r.placementId)!;
  const rijen = uitzonderingen([...TEST_WEEK_ROWS, { ...groen, key: "let-op", aantalWaarschuwingen: 1 }]);
  assert.equal(rijen.at(-1)?.key, "let-op");
});

// ===========================================================================
// Openstaand (A4) — per klant en per ZZP'er
// ===========================================================================

test("groepeerOpenstaand: per naam opgeteld, wat het eerst vervalt bovenaan", () => {
  const now = new Date("2026-12-03T09:00:00");
  const groepen = groepeerOpenstaand(testTeOntvangen(now), now);
  assert.deepEqual(
    groepen.map((g) => [g.naam, g.aantal, g.teLaat]),
    [
      ["Test Offshore GmbH", 2, 1],
      ["Test Staalbouw BV", 2, 0],
    ],
  );
  assert.equal(groepen[0].bedrag, 9982.5);
});

test("groepeerOpenstaand: een regel zonder vervaldatum staat achteraan", () => {
  const now = new Date("2026-12-03T09:00:00");
  const groepen = groepeerOpenstaand(
    [
      { groep: "Zonder datum", bedrag: 100, vervalt: null },
      { groep: "Met datum", bedrag: 50, vervalt: new Date("2026-12-20T00:00:00") },
    ],
    now,
  );
  assert.deepEqual(groepen.map((g) => g.naam), ["Met datum", "Zonder datum"]);
  assert.equal(groepen[1].eerste, null);
});

test("groepeerOpenstaand: de knop wijst naar de LANGST te late factuur", () => {
  const now = new Date("2026-12-03T09:00:00");
  const [g] = groepeerOpenstaand(
    [
      { groep: "Klant A", bedrag: 100, vervalt: new Date("2026-11-20T00:00:00"), id: "net-te-laat" },
      { groep: "Klant A", bedrag: 100, vervalt: new Date("2026-10-01T00:00:00"), id: "langst-te-laat" },
      // Nog niet vervallen: die hoort nooit de herinnering te worden.
      { groep: "Klant A", bedrag: 100, vervalt: new Date("2026-12-20T00:00:00"), id: "nog-niet" },
    ],
    now,
  );
  assert.equal(g.teLaat, 2);
  assert.equal(g.langstTeLaatId, "langst-te-laat");
});

test("groepeerOpenstaand: niets te laat → geen herinnerknop", () => {
  const now = new Date("2026-12-03T09:00:00");
  const [g] = groepeerOpenstaand(
    [{ groep: "Klant B", bedrag: 100, vervalt: new Date("2026-12-20T00:00:00"), id: "f1" }],
    now,
  );
  assert.equal(g.teLaat, 0);
  assert.equal(g.langstTeLaatId, null);
});

test("groepeerOpenstaand: telefoonnummer per groep, eerste dat bekend is", () => {
  const now = new Date("2026-12-03T09:00:00");
  const groepen = groepeerOpenstaand(
    [
      { groep: "Met nummer", bedrag: 1, vervalt: null, telefoon: "  010 123 45 67 " },
      { groep: "Met nummer", bedrag: 1, vervalt: null, telefoon: "06 99 99 99 99" },
      { groep: "Zonder nummer", bedrag: 1, vervalt: null, telefoon: "   " },
    ],
    now,
  );
  const per = new Map(groepen.map((g) => [g.naam, g.telefoon]));
  assert.equal(per.get("Met nummer"), "010 123 45 67");
  assert.equal(per.get("Zonder nummer"), null);
});

test("groepeerOpenstaand: zonder id blijft de herinnerknop leeg", () => {
  const now = new Date("2026-12-03T09:00:00");
  // De kolom "Te betalen" geeft geen ids mee — dan is er niets om heen te linken.
  const [g] = groepeerOpenstaand(
    [{ groep: "ZZP C", bedrag: 100, vervalt: new Date("2026-10-01T00:00:00") }],
    now,
  );
  assert.equal(g.teLaat, 1);
  assert.equal(g.langstTeLaatId, null);
  assert.equal(g.telefoon, null);
});

test("openstaandTotaal: de voet onder de kolom", () => {
  const now = new Date("2026-12-03T09:00:00");
  // Dezelfde bedragen als de geldtegels: "Te ontvangen" en "Te betalen" van de
  // voorbeeldweek mogen op twee schermen nooit verschillen.
  const tegels = geldTegels({
    verkoop: TEST_OPEN_VERKOOP,
    inkoop: testPayables(now).map((p) => ({ amount: p.total, status: p.status })),
    marge: [],
  });
  assert.deepEqual(openstaandTotaal(groepeerOpenstaand(testTeOntvangen(now), now)), {
    aantal: 4,
    bedrag: tegels.teOntvangen,
    teLaat: 1,
  });
  assert.deepEqual(openstaandTotaal(groepeerOpenstaand(testTeBetalen(now), now)), {
    aantal: 4,
    bedrag: tegels.teBetalen,
    teLaat: 1,
  });
  assert.deepEqual(openstaandTotaal([]), { aantal: 0, bedrag: 0, teLaat: 0 });
});

// ===========================================================================
// Verzendcontrole op het scherm
// ===========================================================================

test("verzendStand: een fout blokkeert, een opmerking waarschuwt, de rest mag", () => {
  const standen = TEST_CONCEPTEN.map((c) => verzendStand(verzendControle(c.invoer)));
  assert.deepEqual(standen.map((s) => s.toon), ["fout", "letop", "ok", "ok"]);
  assert.deepEqual(standen.map((s) => s.label), ["2 fouten", "let op", "klaar", "klaar"]);
  assert.deepEqual(standen.map((s) => s.mag), [false, true, true, true]);
});

test("verzendStand: één fout is enkelvoud", () => {
  assert.deepEqual(verzendStand([{ key: "po", status: "fout", tekst: "PO ontbreekt" }]), {
    toon: "fout",
    label: "1 fout",
    fouten: 1,
    waarschuwingen: 0,
    mag: false,
  });
});

// ===========================================================================
// Ritme per persoon en landcode
// ===========================================================================

test("cadansVanKlant: maandelijks factureren = maandelijks inleveren", () => {
  const vanaf = new Date("2026-01-05T00:00:00");
  assert.equal(cadansLabel(cadansVanKlant("MONTH", vanaf)), "Elke maand");
  assert.equal(cadansLabel(cadansVanKlant("WEEK", vanaf)), "Elke week");
  assert.equal(cadansLabel(cadansVanKlant("FOUR_WEEKS", vanaf)), "Elke 4 weken");
  // Onbekend of leeg: elke week — dat is het ritme van de meeste mensen.
  assert.equal(cadansLabel(cadansVanKlant(null, vanaf)), "Elke week");
  assert.equal(cadansLabel(cadansVanKlant("", vanaf)), "Elke week");
});

test("landCode: landnamen uit de klantkaart worden een landcode", () => {
  assert.equal(landCode("Nederland"), "NL");
  assert.equal(landCode("nl"), "NL");
  assert.equal(landCode("Duitsland"), "DE");
  assert.equal(landCode("Germany"), "DE");
  assert.equal(landCode("België"), "BE");
  assert.equal(landCode("de"), "DE");
  // Leeg = geen land vastgelegd: dan is het onze eigen (Nederlandse) klant.
  assert.equal(landCode(""), "NL");
  assert.equal(landCode(null), "NL");
  // Onbekend land: laten staan, zodat de btw-controle er wél iets van zegt.
  assert.equal(landCode("Verweggistan"), "VERWEGGISTAN");
});

test("bronVanCheck: groep en bekende ids", () => {
  assert.equal(bronVanCheck({ id: "factuur-tarief", group: "factuur" }), "contract");
  assert.equal(bronVanCheck({ id: "factuur-overuren", group: "factuur" }), "contract");
  assert.equal(bronVanCheck({ id: "contract-marge", group: "contract" }), "contract");
  assert.equal(bronVanCheck({ id: "timesheet-handtekening", group: "timesheet" }), "klantprofiel");
  assert.equal(bronVanCheck({ id: "timesheet-uren", group: "timesheet" }), "urenstaat");
  assert.equal(bronVanCheck({ id: "factuur-po", group: "factuur" }), "factuur");
  assert.equal(bronVanCheck({ id: "iets-nieuws", group: "match" }), "dossier");
});

test("stapStatus: lege week geeft nergens werk", () => {
  const s = stapStatus({ inleveren: { verwacht: 0, binnen: 0 }, uitzonderingen: 0, versturen: { klaar: 0, geblokkeerd: 0 }, betalen: { open: 0, teLaat: 0 }, openstaand: { bedrag: 0, teLaat: 0 } });
  assert.equal(eersteStap(s), null);
});

test("afspraakVoorstellen: pas vanaf 2x hetzelfde veld", () => {
  assert.deepEqual(afspraakVoorstellen([{ placementId: "p1", velden: ["overuren"] }]), []);
  assert.deepEqual(
    afspraakVoorstellen([{ placementId: "p1", velden: ["overuren", "kilometers"] }, { placementId: "p1", velden: ["overuren"] }]),
    [{ placementId: "p1", veld: "overuren", aantal: 2 }],
  );
});

test("voorstelKey: plaatsing en veld, plaatsing staat vooraan", () => {
  assert.equal(voorstelKey("p1", "overuren"), "p1:overuren");
});

const voorstel = (placementId: string, veld: string, aantal: number) => ({ placementId, veld, aantal });

test("zonderGenegeerd: zonder aantekeningen blijft alles staan", () => {
  const vs = [voorstel("p1", "overuren", 3), voorstel("p2", "dagUren", 2)];
  assert.deepEqual(zonderGenegeerd(vs, {}), vs);
});

test("zonderGenegeerd: weggeklikt bij hetzelfde aantal verdwijnt", () => {
  const vs = [voorstel("p1", "overuren", 3)];
  assert.deepEqual(zonderGenegeerd(vs, { "p1:overuren": 3 }), []);
});

test("zonderGenegeerd: een nieuwe correctie haalt het voorstel terug", () => {
  // Weggeklikt bij 3; er is er eentje bij gekomen → weer tonen.
  const vs = [voorstel("p1", "overuren", 4)];
  assert.deepEqual(zonderGenegeerd(vs, { "p1:overuren": 3 }), vs);
});

test("zonderGenegeerd: negeren geldt per veld en per plaatsing", () => {
  const vs = [
    voorstel("p1", "overuren", 2),
    voorstel("p1", "kilometers", 2),
    voorstel("p2", "overuren", 2),
  ];
  assert.deepEqual(zonderGenegeerd(vs, { "p1:overuren": 2 }), [
    voorstel("p1", "kilometers", 2),
    voorstel("p2", "overuren", 2),
  ]);
});
