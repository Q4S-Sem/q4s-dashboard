import { test } from "node:test";
import assert from "node:assert/strict";
import { herinneringOp, herinneringVandaag, periodeEinde } from "../src/lib/inleverritme";

const d = (s: string) => new Date(`${s}T12:00:00`);
const iso = (x: Date | null) => (x ? `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}` : null);

test("week: periode loopt ma t/m zo, herinnering woensdag erna", () => {
  assert.equal(iso(periodeEinde({ soort: "week" }, d("2026-12-02"))), "2026-12-06"); // wo → zo
  assert.equal(iso(herinneringOp(d("2026-12-06"))), "2026-12-09"); // zo → wo
  assert.equal(iso(herinneringVandaag({ soort: "week" }, d("2026-12-09"))), "2026-12-06");
  assert.equal(herinneringVandaag({ soort: "week" }, d("2026-12-08")), null); // dinsdag: nog niet
});

test("maand: herinnering op de woensdag na de eerste maandag na de maand", () => {
  const c = { soort: "maand" } as const;
  assert.equal(iso(periodeEinde(c, d("2026-06-14"))), "2026-06-30"); // di 30 juni
  assert.equal(iso(herinneringOp(d("2026-06-30"))), "2026-07-08"); // ma 6 juli + 2
  assert.equal(iso(herinneringVandaag(c, d("2026-07-08"))), "2026-06-30");
  assert.equal(herinneringVandaag(c, d("2026-07-01")), null); // te vroeg, sheet is er nog niet
});

test("elke 7 weken vanaf een startweek", () => {
  const c = { soort: "weken", n: 7, vanaf: d("2026-01-05") } as const; // maandag
  assert.equal(iso(periodeEinde(c, d("2026-01-05"))), "2026-02-22"); // 49 dagen
  assert.equal(iso(periodeEinde(c, d("2026-02-23"))), "2026-04-12");
  assert.equal(iso(herinneringVandaag(c, d("2026-02-25"))), "2026-02-22");
  assert.equal(herinneringVandaag(c, d("2026-03-04")), null); // tussenweek: geen herinnering
});

test("half jaar: 30 juni en 31 december", () => {
  const c = { soort: "halfjaar" } as const;
  assert.equal(iso(periodeEinde(c, d("2026-03-01"))), "2026-06-30");
  assert.equal(iso(periodeEinde(c, d("2026-09-01"))), "2026-12-31");
  assert.equal(iso(herinneringVandaag(c, d("2027-01-06"))), "2026-12-31"); // do 31 dec → ma 4 jan → wo 6 jan
});
