import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WEERGAVEN, inWeergave, statusVan, dagenTot, vervalPil, vervalKolom, telling, eerstvolgende,
  kortNaam, soorten, zoekTekst, vervalRang, totalen, type CertMapRij, type CertificaatRij,
} from "../src/lib/certificeringen-lijst";

const NU = new Date(2026, 11, 8, 15, 30); // di 8 dec 2026, middag

const iso = (jaar: number, maand: number, dag: number) => new Date(jaar, maand - 1, dag).toISOString();

const cert = (o: Partial<CertificaatRij> = {}): CertificaatRij => ({
  id: "c1", naam: "VCA Basis", nummer: "123", uitgever: "Hobéon SKO", vervalt: iso(2027, 6, 1),
  afgegeven: iso(2023, 6, 1), herinnerd: null, bestand: false, toegevoegd: iso(2026, 1, 10), ...o,
});

const map = (o: Partial<CertMapRij> = {}): CertMapRij => ({
  id: "p1", naam: "Piotr Nowak", functie: "Lassen", href: "/certificeringen/p1", eigen: false,
  email: "piotr@example.com", telefoon: null, certificaten: [cert()], laatsteWijziging: iso(2026, 1, 10), ...o,
});

test("weergaven: alle, bijna verlopen, verlopen en zonder certificaten", () => {
  assert.deepEqual(WEERGAVEN.map((w) => w.id), ["alle", "binnenkort", "verlopen", "zonder"]);

  const geldig = map();
  const bijna = map({ certificaten: [cert({ vervalt: iso(2027, 1, 5) })] }); // 28 dagen
  const verlopen = map({ certificaten: [cert({ vervalt: iso(2026, 12, 1) })] });
  const leeg = map({ certificaten: [] });

  for (const r of [geldig, bijna, verlopen, leeg]) assert.equal(inWeergave(r, "alle", NU), true);
  assert.deepEqual(
    [geldig, bijna, verlopen, leeg].map((r) => inWeergave(r, "binnenkort", NU)),
    [false, true, false, false],
  );
  assert.deepEqual(
    [geldig, bijna, verlopen, leeg].map((r) => inWeergave(r, "verlopen", NU)),
    [false, false, true, false],
  );
  assert.deepEqual(
    [geldig, bijna, verlopen, leeg].map((r) => inWeergave(r, "zonder", NU)),
    [false, false, false, true],
  );
});

test("status gebruikt dezelfde 60-dagengrens als de rest van de app", () => {
  assert.equal(statusVan(iso(2027, 6, 1), NU), "valid");
  assert.equal(statusVan(iso(2027, 1, 5), NU), "expiring");
  assert.equal(statusVan(iso(2026, 12, 1), NU), "expired");
  assert.equal(statusVan(null, NU), "none");
});

test("dagen tellen in kalenderdagen, los van het tijdstip", () => {
  assert.equal(dagenTot(iso(2026, 12, 8), NU), 0);
  assert.equal(dagenTot(iso(2026, 12, 20), NU), 12);
  assert.equal(dagenTot(iso(2026, 12, 1), NU), -7);
  // Ook laat op de avond is morgen nog "1".
  assert.equal(dagenTot(new Date(2026, 11, 9, 23, 30).toISOString(), NU), 1);
});

test("vervalpil: over 12 d (amber), 7 d verlopen (rood), verder weg groen", () => {
  assert.deepEqual(vervalPil(iso(2026, 12, 20), NU), { label: "over 12 d", toon: "amber" });
  assert.deepEqual(vervalPil(iso(2026, 12, 1), NU), { label: "7 d verlopen", toon: "rood" });
  assert.deepEqual(vervalPil(iso(2027, 6, 1), NU), { label: "over 6 mnd", toon: "groen" });
  assert.deepEqual(vervalPil(iso(2029, 1, 1), NU), { label: "over 2 jaar", toon: "groen" });
  assert.deepEqual(vervalPil(null, NU), { label: "Geen einddatum", toon: "grijs" });
  // Vandaag blijft "vandaag"; de kleur volgt het moment waarop het verloopt.
  assert.deepEqual(vervalPil(new Date(2026, 11, 8, 23, 0).toISOString(), NU), { label: "vervalt vandaag", toon: "amber" });
  assert.deepEqual(vervalPil(iso(2026, 12, 8), NU), { label: "vervalt vandaag", toon: "rood" });
});

test("de kolompil: leeg dossier is grijs, anders de eerstvolgende datum", () => {
  assert.deepEqual(vervalKolom(map({ certificaten: [] }), NU), { label: "Geen certificaten", toon: "grijs" });
  assert.deepEqual(vervalKolom(map({ certificaten: [cert({ vervalt: null })] }), NU), { label: "Geen einddatum", toon: "grijs" });
  const twee = map({
    certificaten: [cert({ id: "a", vervalt: iso(2027, 6, 1) }), cert({ id: "b", vervalt: iso(2026, 12, 20) })],
  });
  assert.equal(eerstvolgende(twee), iso(2026, 12, 20));
  assert.deepEqual(vervalKolom(twee, NU), { label: "over 12 d", toon: "amber" });
});

test("telling per map: geldig, bijna, verlopen en zonder datum", () => {
  const r = map({
    certificaten: [
      cert({ id: "a", vervalt: iso(2027, 6, 1) }),
      cert({ id: "b", vervalt: iso(2027, 1, 5) }),
      cert({ id: "c", vervalt: iso(2026, 12, 1) }),
      cert({ id: "d", vervalt: null }),
    ],
  });
  assert.deepEqual(telling(r, NU), { totaal: 4, geldig: 1, binnenkort: 1, verlopen: 1, zonderDatum: 1 });
  assert.deepEqual(totalen([r, map()], NU), { totaal: 5, binnenkort: 1, verlopen: 1 });
});

test("chips: korte namen, uniek, maximaal drie met +n erachter", () => {
  assert.equal(kortNaam("VCA Basis"), "VCA Basis");
  assert.equal(kortNaam("NEN 3140 - laagspanning"), "NEN 3140");
  assert.equal(kortNaam("Hobéon SKO (Welding Inspector)"), "Hobéon SKO");
  assert.equal(kortNaam("Internationaal Welding Inspector Comprehensive"), "Internationaal…");

  const r = map({
    certificaten: ["VCA Basis", "VCA Basis", "NEN 3140", "ISO 9606-1", "Heftruck"].map((naam, i) =>
      cert({ id: `c${i}`, naam }),
    ),
  });
  assert.deepEqual(soorten(r), { chips: ["VCA Basis", "NEN 3140", "ISO 9606-1"], rest: 1 });
  assert.deepEqual(soorten(map({ certificaten: [] })), { chips: [], rest: 0 });
});

test("zoeken kijkt naar persoon, functie, e-mail, certificaatnaam, nummer en uitgever", () => {
  const t = zoekTekst(map());
  assert.ok(t.includes("piotr nowak"));
  assert.ok(t.includes("lassen"));
  assert.ok(t.includes("vca basis"));
  assert.ok(t.includes("hobéon sko"));
  assert.ok(t.includes("123"));
});

test("sorteren op verval: het meest urgente eerst, zonder datum onderaan", () => {
  const verlopen = map({ certificaten: [cert({ vervalt: iso(2026, 12, 1) })] });
  const bijna = map({ certificaten: [cert({ vervalt: iso(2026, 12, 20) })] });
  const leeg = map({ certificaten: [] });
  assert.deepEqual(
    [bijna, leeg, verlopen].sort((a, b) => vervalRang(a, NU) - vervalRang(b, NU)).map((r) => vervalRang(r, NU)),
    [-7, 12, Number.MAX_SAFE_INTEGER],
  );
});
