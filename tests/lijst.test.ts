import { test } from "node:test";
import assert from "node:assert/strict";
import { sinds, tot, domein, csvGetal, naarCsv } from "../src/lib/lijst";

const nu = new Date("2026-12-08T12:00:00Z");

test("sinds", () => {
  assert.equal(sinds(null, nu), "—");
  assert.equal(sinds("2026-12-08T08:00:00Z", nu), "vandaag");
  assert.equal(sinds("2026-12-07T08:00:00Z", nu), "gisteren");
  assert.equal(sinds("2026-12-03T12:00:00Z", nu), "5 dagen");
  assert.equal(sinds("2026-11-29T12:00:00Z", nu), "1 week");
  assert.equal(sinds("2026-11-17T12:00:00Z", nu), "3 weken");
  assert.equal(sinds("2026-08-08T12:00:00Z", nu), "4 mnd");
  assert.equal(sinds("2024-12-01T12:00:00Z", nu), "2 jaar");
});

test("tot: vooruit kijken, en terug als de datum voorbij is", () => {
  assert.equal(tot(null, nu), "—");
  assert.equal(tot("2026-12-08T18:00:00Z", nu), "vandaag");
  assert.equal(tot("2026-12-09T12:00:00Z", nu), "morgen");
  assert.equal(tot("2026-12-13T12:00:00Z", nu), "5 dagen");
  assert.equal(tot("2026-12-29T12:00:00Z", nu), "3 weken");
  assert.equal(tot("2027-03-08T12:00:00Z", nu), "2 mnd");
  assert.equal(tot("2026-11-24T12:00:00Z", nu), "2 weken terug");
});

test("domein", () => {
  assert.equal(domein("https://www.vicobdam.nl/nl/"), "vicobdam.nl");
  assert.equal(domein("chane.eu/"), "chane.eu");
});

test("csvGetal: komma als decimaalteken", () => {
  assert.equal(csvGetal(1234.5), "1234,50");
  assert.equal(csvGetal(0), "0,00");
});

test("csv: BOM, puntkomma en quotes ontsnapt", () => {
  const csv = naarCsv(["Naam", "Plaats"], [['Staal "Noord"', null]]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  const [kop, rij] = csv.slice(1).split("\r\n");
  assert.equal(kop, '"Naam";"Plaats"');
  assert.equal(rij, '"Staal ""Noord""";""');
});
