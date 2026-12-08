import { test } from "node:test";
import assert from "node:assert/strict";
import { inWeergave, klantStatus, sinds, naarCsv, domein, type KlantLijstRij } from "../src/lib/klanten-lijst";

const rij = (o: Partial<KlantLijstRij> = {}): KlantLijstRij => ({
  id: "c1", companyName: "Test BV", city: "Delft", website: null, contactName: null, phone: null,
  email: null, invoiceEmail: null, paymentTermDays: 30, placements: 0, lopend: [], omzetJaar: 0,
  openstaand: 0, laatsteContact: null, ...o,
});
const werk = [{ id: "p", naam: "A", functie: "Lasser", sinds: "2026-01-01" }];

test("weergaven filteren op werk, openstaand en slapend", () => {
  assert.equal(inWeergave(rij({ lopend: werk }), "werk"), true);
  assert.equal(inWeergave(rij(), "werk"), false);
  assert.equal(inWeergave(rij(), "slapend"), true);
  assert.equal(inWeergave(rij({ openstaand: 0.001 }), "open"), false);
  assert.equal(inWeergave(rij({ openstaand: 10 }), "open"), true);
  assert.equal(inWeergave(rij(), "alle"), true);
});

test("status", () => {
  assert.deepEqual(klantStatus(rij({ lopend: werk })), { label: "1 actief", toon: "groen" });
  assert.equal(klantStatus(rij({ placements: 3 })).label, "Eerder werk");
  assert.equal(klantStatus(rij()).label, "Nog geen werk");
});

test("sinds", () => {
  const nu = new Date("2026-12-08T12:00:00Z");
  assert.equal(sinds(null, nu), "—");
  assert.equal(sinds("2026-12-08T08:00:00Z", nu), "vandaag");
  assert.equal(sinds("2026-12-07T08:00:00Z", nu), "gisteren");
  assert.equal(sinds("2026-12-03T12:00:00Z", nu), "5 dagen");
  assert.equal(sinds("2026-11-29T12:00:00Z", nu), "1 week");
  assert.equal(sinds("2026-11-17T12:00:00Z", nu), "3 weken");
  assert.equal(sinds("2026-08-08T12:00:00Z", nu), "4 mnd");
  assert.equal(sinds("2024-12-01T12:00:00Z", nu), "2 jaar");
});

test("domein", () => {
  assert.equal(domein("https://www.vicobdam.nl/nl/"), "vicobdam.nl");
  assert.equal(domein("chane.eu/"), "chane.eu");
});

test("csv: puntkomma, quotes ontsnapt, komma als decimaal", () => {
  const csv = naarCsv([rij({ companyName: 'Staal "Noord"', omzetJaar: 1234.5 })]);
  const [kop, r] = csv.slice(1).split("\r\n");
  assert.ok(kop.startsWith('"Bedrijf";"Plaats"'));
  assert.ok(r.startsWith('"Staal ""Noord""";"Delft"'));
  assert.ok(r.includes('"1234,50"'));
});
