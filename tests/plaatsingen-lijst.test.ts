import { test } from "node:test";
import assert from "node:assert/strict";
import {
  inWeergave, plaatsingStatus, looptAf, eindeSignaal, gegevensSignaal, marge, overurenMarge,
  afwijkendeOveruren, eenheid, kerncijfers, zoekTekst, aantalToeslagen, naarCsv,
  type PlaatsingLijstRij, type ToeslagVelden,
} from "../src/lib/plaatsingen-lijst";

const nu = new Date("2026-12-08T12:00:00Z");

const rij = (o: Partial<PlaatsingLijstRij> = {}): PlaatsingLijstRij => ({
  id: "p1", naam: "Jan Bakker", consultantId: "c1", telefoon: null, email: null,
  dienstverband: "ZZP", discipline: "LASSEN", klant: "Hollandia Staalbouw", klantId: "k1",
  functie: "Lasser 135", werklocatie: null, inkoop: 40, verkoop: 52, dagtarief: false,
  overurenInkoop: null, overurenVerkoop: null, status: "ACTIVE", getoondeStatus: "ACTIVE",
  handmatigActief: false, start: "2026-03-01T00:00:00.000Z", eind: null, ontbreekt: [],
  urenstaten: 0, laatsteWeek: null, toeslagen: 0, ...o,
});

const nulToeslagen: ToeslagVelden = {
  weekdaySurchargeBuy: 0, weekdaySurchargeSell: 0, weekday2SurchargeBuy: 0, weekday2SurchargeSell: 0,
  saturdaySurchargeBuy: 0, saturdaySurchargeSell: 0, sundaySurchargeBuy: 0, sundaySurchargeSell: 0,
  weekendSurchargeBuy: 0, weekendSurchargeSell: 0,
  offshoreEnabled: false, offshoreSurchargeBuy: 0, offshoreSurchargeSell: 0,
  shiftEnabled: false, shiftSurchargeBuy: 0, shiftSurchargeSell: 0,
  abroadEnabled: false, abroadSurchargeBuy: 0, abroadSurchargeSell: 0,
  overtimeSurchargeBuy: 0, overtimeSurchargeSell: 0, kmRateBuy: 0, kmRateSell: 0,
};

test("weergaven: actief, voorbereiding, gestopt en alle", () => {
  assert.equal(inWeergave(rij(), "actief", nu), true);
  assert.equal(inWeergave(rij(), "voorbereiding", nu), false);
  const half = rij({ getoondeStatus: "INCOMPLETE", ontbreekt: ["Klant"] });
  assert.equal(inWeergave(half, "voorbereiding", nu), true);
  assert.equal(inWeergave(half, "actief", nu), false);
  assert.equal(inWeergave(rij({ status: "ENDED", getoondeStatus: "ENDED" }), "gestopt", nu), true);
  assert.equal(inWeergave(rij({ status: "ARCHIVED", getoondeStatus: "ARCHIVED" }), "gestopt", nu), true);
  assert.equal(inWeergave(rij(), "alle", nu), true);
  // Concepten hebben hun eigen tabel: geen enkele plaatsing valt erin.
  assert.equal(inWeergave(rij(), "concepten", nu), false);
});

test("weergave 'loopt af' pakt de laatste maand en verlopen contracten", () => {
  assert.equal(inWeergave(rij({ eind: "2026-12-20T00:00:00.000Z" }), "aflopend", nu), true);
  assert.equal(inWeergave(rij({ eind: "2026-12-01T00:00:00.000Z" }), "aflopend", nu), true);
  assert.equal(inWeergave(rij({ eind: "2027-06-01T00:00:00.000Z" }), "aflopend", nu), false);
  assert.equal(inWeergave(rij({ eind: null }), "aflopend", nu), false);
  // Gestopt of gearchiveerd? Dan hoeft er niets verlengd te worden.
  assert.equal(looptAf(rij({ eind: "2026-12-20T00:00:00.000Z", status: "ENDED" }), nu), null);
  assert.equal(looptAf(rij({ eind: "2026-12-20T00:00:00.000Z", status: "ARCHIVED" }), nu), null);
});

test("eindesignaal: kort in de cel, volle tekst als title", () => {
  const binnenkort = eindeSignaal(rij({ eind: "2026-12-20T00:00:00.000Z" }), nu);
  assert.deepEqual(binnenkort, { label: "over 12 d", titel: "Eindigt over 12 dagen", toon: "amber" });
  const verlopen = eindeSignaal(rij({ eind: "2026-12-01T00:00:00.000Z" }), nu);
  assert.equal(verlopen?.toon, "rood");
  assert.equal(verlopen?.label, "7 d verlopen");
  assert.equal(eindeSignaal(rij({ eind: "2026-12-08T00:00:00.000Z" }), nu)?.label, "vandaag");
  assert.equal(eindeSignaal(rij(), nu), null);
});

test("status-pil volgt de getoonde status", () => {
  assert.deepEqual(plaatsingStatus(rij()), { label: "Actief", toon: "groen" });
  assert.deepEqual(plaatsingStatus(rij({ getoondeStatus: "INCOMPLETE" })), { label: "Nog niet actief", toon: "amber" });
  assert.equal(plaatsingStatus(rij({ getoondeStatus: "ENDED" })).toon, "grijs");
});

test("gegevenssignaal: alleen blokkerende gaten zijn amber", () => {
  assert.deepEqual(gegevensSignaal(rij()), { label: "Compleet", toon: "groen" });
  assert.deepEqual(gegevensSignaal(rij({ ontbreekt: ["Klant", "IBAN"] })), { label: "2 open", toon: "amber" });
  // IBAN en geboortedatum houden het factureren niet tegen → grijs.
  assert.deepEqual(gegevensSignaal(rij({ ontbreekt: ["IBAN"] })), { label: "1 open", toon: "grijs" });
});

test("marges, overuren en de eenheid", () => {
  assert.equal(marge(rij()), 12);
  assert.equal(afwijkendeOveruren(rij()), false);
  assert.equal(overurenMarge(rij()), 12);
  const ot = rij({ overurenInkoop: 50, overurenVerkoop: 70 });
  assert.equal(afwijkendeOveruren(ot), true);
  assert.equal(overurenMarge(ot), 20);
  assert.equal(eenheid(rij()), "/u");
  assert.equal(eenheid(rij({ dagtarief: true })), "/dag");
});

test("kerncijfers: unieke mensen, actieve plaatsingen en gemiddelde marge", () => {
  const k = kerncijfers([
    rij(),
    rij({ id: "p2", consultantId: "c1", inkoop: 40, verkoop: 60 }),
    rij({ id: "p3", consultantId: "c2", getoondeStatus: "INCOMPLETE", inkoop: 30, verkoop: 40 }),
  ]);
  // Marges 12 + 20 + 10 = 42 over drie plaatsingen.
  assert.deepEqual(k, { mensen: 2, actief: 2, gemMarge: 14 });
  assert.deepEqual(kerncijfers([]), { mensen: 0, actief: 0, gemMarge: 0 });
});

test("zoeken kijkt naar werknemer, klant, functie en werklocatie", () => {
  const t = zoekTekst(rij({ werklocatie: "Tank 7" }));
  assert.ok(t.includes("jan bakker"));
  assert.ok(t.includes("hollandia staalbouw"));
  assert.ok(t.includes("lasser 135"));
  assert.ok(t.includes("tank 7"));
});

test("toeslagen tellen alleen als ze aanstaan", () => {
  assert.equal(aantalToeslagen(nulToeslagen), 0);
  assert.equal(aantalToeslagen({ ...nulToeslagen, saturdaySurchargeSell: 50 }), 1);
  assert.equal(aantalToeslagen({ ...nulToeslagen, kmRateSell: 0.23, overtimeSurchargeSell: 25 }), 2);
  // Vlag uit = telt niet mee.
  assert.equal(aantalToeslagen({ ...nulToeslagen, offshoreSurchargeSell: 30 }), 0);
  assert.equal(aantalToeslagen({ ...nulToeslagen, offshoreEnabled: true, offshoreSurchargeSell: 30 }), 1);
  // Oude weekendtoeslag telt alleen zolang zaterdag/zondag leeg zijn.
  assert.equal(aantalToeslagen({ ...nulToeslagen, weekendSurchargeSell: 50 }), 1);
  assert.equal(aantalToeslagen({ ...nulToeslagen, weekendSurchargeSell: 50, saturdaySurchargeSell: 60 }), 1);
});

test("csv: kolommen, marge en datums zonder tijd", () => {
  const csv = naarCsv([rij({ ontbreekt: ["Klant", "IBAN"], eind: "2026-12-31T00:00:00.000Z" })]);
  const [kop, r] = csv.slice(1).split("\r\n");
  assert.ok(kop.startsWith('"Werknemer";"Klant";"Functie"'));
  assert.ok(r.includes('"Klant, IBAN"'));
  assert.ok(r.includes('"12,00"'));
  assert.ok(r.includes('"2026-03-01"'));
  assert.ok(r.includes('"2026-12-31"'));
});
