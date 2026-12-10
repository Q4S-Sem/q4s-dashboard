import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BEOORDEEL_ROOD_WERKDAGEN,
  PIPELINE_STIL_DAGEN,
  begrenzingMaand,
  begrenzingWeek,
  dagenSinds,
  doorlooptijd,
  faseBalken,
  faseHint,
  nuDoen,
  teBeoordelen,
  trechter,
  vacaturesDieKandidatenNodigHebben,
  werkdagenWachtend,
  type OverzichtInvoer,
  type OverzichtKandidaat,
} from "../src/lib/recruitment-overzicht";

// Donderdag 10 december 2026, 11:00 in Nederland (10:00 UTC).
const NU = new Date("2026-12-10T10:00:00.000Z");

const kandidaat = (p: Partial<OverzichtKandidaat> & { id: string }): OverzichtKandidaat => ({
  naam: p.id,
  rating: "ONBEKEND",
  herkomst: "EU",
  discipline: null,
  binnen: "2026-12-10T08:00:00.000Z",
  ...p,
});

const LEEG: OverzichtInvoer = {
  kandidaten: [],
  kaarten: [],
  vacatures: [],
  interviews: [],
  plaatsingen: [],
  fases: [],
};

// ===========================================================================
// 1) TIJD — werkdagen wachten, dagen stil, de grenzen van week en maand
// ===========================================================================

test("de dag van binnenkomst wacht nog niet; daarna telt elke werkdag", () => {
  // Vanmorgen binnen = nul werkdagen wachten.
  assert.equal(werkdagenWachtend("2026-12-10T08:00:00.000Z", NU), 0);
  // Gisteren (woensdag) = één werkdag.
  assert.equal(werkdagenWachtend("2026-12-09T08:00:00.000Z", NU), 1);
  // Maandag = drie werkdagen (di, wo, do).
  assert.equal(werkdagenWachtend("2026-12-07T08:00:00.000Z", NU), 3);
});

test("weekend en feestdagen laten een cv niet ouder lijken dan het is", () => {
  // Vrijdag 4 december binnen, maandag 7 december 09:00 NL: één werkdag.
  const maandag = new Date("2026-12-07T08:00:00.000Z");
  assert.equal(werkdagenWachtend("2026-12-04T15:00:00.000Z", maandag), 1);
  // Over de kerstdagen heen: 24 december binnen, 28 december gemeten. 25 en 26
  // december zijn feestdagen, 27 december is een zondag → 0 werkdagen.
  assert.equal(werkdagenWachtend("2026-12-24T15:00:00.000Z", new Date("2026-12-28T09:00:00.000Z")), 1);
  // Een tijdstip in de toekomst wacht nooit.
  assert.equal(werkdagenWachtend("2026-12-11T08:00:00.000Z", NU), 0);
});

test("dagen stil rekent in hele perioden van 24 uur", () => {
  assert.equal(dagenSinds("2026-12-10T09:00:00.000Z", NU), 0);
  assert.equal(dagenSinds("2026-12-09T09:00:00.000Z", NU), 1);
  assert.equal(dagenSinds("2026-11-30T10:00:00.000Z", NU), 10);
});

test("deze week begint op maandag 00:00 en deze maand op de eerste, Nederlandse tijd", () => {
  // Maandag 7 december 2026, 00:00 in Nederland = 6 december 23:00 UTC.
  assert.equal(begrenzingWeek(NU).toISOString(), "2026-12-06T23:00:00.000Z");
  assert.equal(begrenzingMaand(NU).toISOString(), "2026-11-30T23:00:00.000Z");
  // In de zomertijd staat Nederland twee uur voor op UTC.
  assert.equal(begrenzingMaand(new Date("2026-07-15T10:00:00.000Z")).toISOString(), "2026-06-30T22:00:00.000Z");
});

// ===========================================================================
// 2) HET EU-FILTER — buiten de EU doet nergens mee
// ===========================================================================

test("de wachtrij van Beoordelen is alles zonder oordeel, zonder buiten-EU", () => {
  const rijen = teBeoordelen([
    kandidaat({ id: "open" }),
    kandidaat({ id: "onbekende-herkomst", herkomst: "ONBEKEND" }),
    kandidaat({ id: "buiten", herkomst: "BUITEN_EU" }),
    kandidaat({ id: "al-goed", rating: "GOED" }),
  ]);
  assert.deepEqual(
    rijen.map((r) => r.id),
    ["open", "onbekende-herkomst"],
  );
});

// ===========================================================================
// 3) DE TRECHTER
// ===========================================================================

test("de trechter telt zes stappen in één richting", () => {
  const tegels = trechter(
    {
      ...LEEG,
      kandidaten: [
        // Deze week binnen (maandag 7 december en vandaag).
        kandidaat({ id: "a", binnen: "2026-12-07T09:00:00.000Z" }),
        kandidaat({ id: "b" }),
        // Deze week binnen, maar buiten de EU → apart gezet.
        kandidaat({ id: "c", herkomst: "BUITEN_EU" }),
        // Vorige week binnen en al goed beoordeeld.
        kandidaat({ id: "d", rating: "GOED", binnen: "2026-12-01T09:00:00.000Z" }),
      ],
      kaarten: [
        { id: "k1", titel: "Lasser", bedrijf: "HSM", kandidaat: "Jan", faseId: "f1", faseNaam: "Lead", beweging: NU.toISOString() },
      ],
      vacatures: [
        { id: "v1", titel: "Lasser", bedrijf: "HSM", discipline: null, matches: 3 },
        { id: "v2", titel: "Fitter", bedrijf: null, discipline: null, matches: 0 },
      ],
      plaatsingen: [
        { id: "p1", binnen: "2026-11-01T09:00:00.000Z", geplaatst: "2026-12-02T09:00:00.000Z" },
        // Vorige maand geplaatst: telt niet mee in "deze maand".
        { id: "p2", binnen: "2026-10-01T09:00:00.000Z", geplaatst: "2026-11-20T09:00:00.000Z" },
      ],
      fases: [{ id: "f1", naam: "Lead", kleur: "blue" }],
    },
    NU,
  );

  assert.deepEqual(
    tegels.map((t) => [t.id, t.aantal]),
    [
      ["binnen", 2],
      ["beoordelen", 2],
      ["pool", 1],
      ["gematcht", 3],
      ["pipeline", 1],
      ["geplaatst", 1],
    ],
  );
  assert.equal(tegels[0].hint, "1 buiten EU apart gezet");
  assert.equal(tegels[3].hint, "op 2 open vacatures");
  assert.equal(tegels[4].hint, "Lead 1");
  // Elke tegel gaat naar de plek waar dat werk gebeurt.
  assert.deepEqual(
    tegels.map((t) => t.href),
    ["/kandidaten", "/kandidaten", "/kandidaten/alle?map=goed", "/online/vacatures", "/crm", "/plaatsingen?weergave=actief"],
  );
});

test("een lege trechter meldt dat alles leeg is, zonder nullen te verzinnen", () => {
  const tegels = trechter(LEEG, NU);
  assert.deepEqual(tegels.map((t) => t.aantal), [0, 0, 0, 0, 0, 0]);
  assert.equal(tegels[0].hint, "al door het EU-filter");
  assert.equal(tegels[1].hint, "wachtrij is leeg");
  assert.equal(faseHint([], []), "nog niemand in de pipeline");
});

// ===========================================================================
// 4) NU DOEN — wat vandaag actie vraagt, op urgentie
// ===========================================================================

const NU_DOEN: OverzichtInvoer = {
  ...LEEG,
  kandidaten: [
    // Maandag binnen = 3 werkdagen wachten → rood in de lijst.
    kandidaat({ id: "oud", naam: "Oude Wachter", binnen: "2026-12-07T09:00:00.000Z" }),
    // Gisteren binnen = 1 werkdag → nog niet urgent.
    kandidaat({ id: "vers", naam: "Verse Wachter", binnen: "2026-12-09T09:00:00.000Z" }),
    // Buiten de EU wacht nooit op een oordeel.
    kandidaat({ id: "buiten", naam: "Buiten EU", herkomst: "BUITEN_EU", binnen: "2026-11-01T09:00:00.000Z" }),
  ],
  kaarten: [
    { id: "stil", titel: "Lasser HSM", bedrijf: "HSM", kandidaat: "Stille Kaart", faseId: "f1", faseNaam: "Voorgesteld", beweging: "2026-12-01T09:00:00.000Z" },
    { id: "beweegt", titel: "Fitter", bedrijf: "Mammoet", kandidaat: "Verse Kaart", faseId: "f1", faseNaam: "Lead", beweging: "2026-12-09T09:00:00.000Z" },
  ],
  vacatures: [
    { id: "v-leeg", titel: "NDO-inspecteur", bedrijf: "Bilfinger", discipline: null, matches: 0 },
    { id: "v-vol", titel: "Lasser", bedrijf: "HSM", discipline: null, matches: 4 },
  ],
  interviews: [
    { id: "i-vandaag", wat: "Gesprek Vandaag", wanneer: "2026-12-10T13:00:00.000Z", kandidaatId: "oud" },
    { id: "i-morgen", wat: "Gesprek Morgen", wanneer: "2026-12-11T09:00:00.000Z", kandidaatId: null },
    { id: "i-later", wat: "Gesprek Later", wanneer: "2026-12-14T09:00:00.000Z", kandidaatId: null },
  ],
};

test("nu doen zet de cv's die te lang wachten bovenaan en laat verse rijen weg", () => {
  const rijen = nuDoen(NU_DOEN, NU);
  assert.deepEqual(
    rijen.map((r) => r.id),
    ["beoordelen:oud", "stil:stil", "zonder-match:v-leeg", "interview:i-vandaag", "interview:i-morgen"],
  );
  assert.equal(rijen[0].waarom, "wacht 3 werkdagen op een oordeel");
  assert.equal(rijen[0].toon, "rood");
  assert.equal(rijen[0].href, "/kandidaten");
  assert.equal(rijen[1].waarom, "Voorgesteld · 9 dagen geen beweging");
  assert.equal(rijen[1].href, "/crm/deals/stil");
  assert.equal(rijen[2].waarom, "Bilfinger · nog geen kandidaat gematcht");
  assert.equal(rijen[3].waarom, "gesprek vandaag om 14:00");
  assert.equal(rijen[3].href, "/kandidaten/oud");
  // Een gesprek zonder kandidaat valt terug op de agenda.
  assert.equal(rijen[4].href, "/agenda");
});

test("elke regel in nu doen heeft precies één knop en een eigen sleutel", () => {
  const rijen = nuDoen(NU_DOEN, NU);
  assert.equal(new Set(rijen.map((r) => r.id)).size, rijen.length);
  for (const r of rijen) {
    assert.ok(r.knop.length > 0, `knoplabel ontbreekt bij ${r.id}`);
    assert.ok(r.href.startsWith("/"), `href ontbreekt bij ${r.id}`);
  }
});

test("de drempels gelden strikt: precies op de grens is nog niet urgent", () => {
  const opDeGrens = nuDoen(
    {
      ...LEEG,
      // Dinsdag binnen = precies twee werkdagen (wo, do).
      kandidaten: [kandidaat({ id: "grens", binnen: "2026-12-08T09:00:00.000Z" })],
      kaarten: [
        // Precies vijf dagen geen beweging.
        { id: "grens", titel: "Fitter", bedrijf: null, kandidaat: null, faseId: "f1", faseNaam: "Lead", beweging: "2026-12-05T10:00:00.000Z" },
      ],
    },
    NU,
  );
  assert.deepEqual(opDeGrens, []);
  assert.equal(werkdagenWachtend("2026-12-08T09:00:00.000Z", NU), BEOORDEEL_ROOD_WERKDAGEN);
  assert.equal(dagenSinds("2026-12-05T10:00:00.000Z", NU), PIPELINE_STIL_DAGEN);
});

test("een stille kaart zonder kandidaatnaam valt terug op de titel van de kaart", () => {
  const rijen = nuDoen(
    {
      ...LEEG,
      kaarten: [
        { id: "k", titel: "Lasser bij HSM", bedrijf: "HSM", kandidaat: null, faseId: "f1", faseNaam: "Lead", beweging: "2026-11-01T10:00:00.000Z" },
      ],
    },
    NU,
  );
  assert.equal(rijen[0].wat, "Lasser bij HSM");
});

// ===========================================================================
// 5) PIPELINE PER FASE, DOORLOOPTIJD EN DE VACATURES
// ===========================================================================

test("de balkjes houden de volgorde van het bord en meten tegen de drukste fase", () => {
  const balken = faseBalken(
    [
      { id: "1", titel: "a", bedrijf: null, kandidaat: null, faseId: "lead", faseNaam: "Lead", beweging: NU.toISOString() },
      { id: "2", titel: "b", bedrijf: null, kandidaat: null, faseId: "lead", faseNaam: "Lead", beweging: NU.toISOString() },
      { id: "3", titel: "c", bedrijf: null, kandidaat: null, faseId: "voorgesteld", faseNaam: "Voorgesteld", beweging: NU.toISOString() },
    ],
    [
      { id: "lead", naam: "Lead", kleur: "blue" },
      { id: "voorgesteld", naam: "Voorgesteld", kleur: "amber" },
      { id: "intake", naam: "Intake", kleur: "violet" },
    ],
  );
  assert.deepEqual(
    balken.map((b) => [b.naam, b.aantal, b.deel]),
    [
      ["Lead", 2, 1],
      ["Voorgesteld", 1, 0.5],
      ["Intake", 0, 0],
    ],
  );
  // Zonder kaarten blijft elk balkje leeg (geen deling door nul).
  assert.deepEqual(faseBalken([], [{ id: "lead", naam: "Lead", kleur: "blue" }]).map((b) => b.deel), [0]);
  assert.equal(faseHint([], [{ id: "lead", naam: "Lead", kleur: "blue" }]), "nog niemand in de pipeline");
});

test("de doorlooptijd is het gemiddelde binnen → geplaatst, zonder onmogelijke rijen", () => {
  assert.deepEqual(doorlooptijd([]), { dagen: null, aantal: 0 });
  assert.deepEqual(
    doorlooptijd([
      { id: "a", binnen: "2026-11-01T00:00:00.000Z", geplaatst: "2026-11-11T00:00:00.000Z" }, // 10 dagen
      { id: "b", binnen: "2026-11-01T00:00:00.000Z", geplaatst: "2026-11-21T00:00:00.000Z" }, // 20 dagen
      // Onbekende binnenkomst en een plaatsing vóór de binnenkomst doen niet mee.
      { id: "c", binnen: null, geplaatst: "2026-11-21T00:00:00.000Z" },
      { id: "d", binnen: "2026-12-01T00:00:00.000Z", geplaatst: "2026-11-21T00:00:00.000Z" },
    ]),
    { dagen: 15, aantal: 2 },
  );
});

test("vacatures met het minste aanbod staan bovenaan, daarna op naam", () => {
  const rijen = vacaturesDieKandidatenNodigHebben([
    { id: "1", titel: "Zager", bedrijf: null, discipline: null, matches: 5 },
    { id: "2", titel: "Lasser", bedrijf: null, discipline: null, matches: 0 },
    { id: "3", titel: "Fitter", bedrijf: null, discipline: null, matches: 0 },
  ]);
  assert.deepEqual(
    rijen.map((r) => r.titel),
    ["Fitter", "Lasser", "Zager"],
  );
});
