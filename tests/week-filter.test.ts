import assert from "node:assert/strict";
import test from "node:test";
import { inWeekFilter, leesWeekFilter, maandReeks } from "../src/lib/week-filter";
import { celStatus, standaardWeken, type CelStatus } from "../src/lib/weekmatrix";

test("weekfilter: één week, een reeks over de jaarwisseling, omgedraaid en onzin", () => {
  const een = leesWeekFilter({ week: "2027-W02" });
  assert.equal(inWeekFilter({ weken: ["2027-W02"] }, een), true);
  assert.equal(inWeekFilter({ weken: ["2027-W03"] }, een), false);
  const reeks = leesWeekFilter({ week: "2027-W01", tot: "2026-W53" });
  assert.deepEqual([reeks.week, reeks.tot], ["2026-W53", "2027-W01"]);
  assert.equal(leesWeekFilter({ week: "2027-W53" }).week, undefined); // 2027 heeft 52 weken
  assert.equal(leesWeekFilter({ week: "x", tot: "2027-W02" }).tot, undefined);
});

test("een factuur over week 45-49 staat bij elke week ertussen; klant en persoon tellen mee", () => {
  const palle = { weken: ["2026-W45", "2026-W46", "2026-W47", "2026-W48", "2026-W49"], klant: "HSM", persoon: "Palle" };
  assert.equal(inWeekFilter(palle, leesWeekFilter({ week: "2026-W47" })), true);
  assert.equal(inWeekFilter(palle, leesWeekFilter({ week: "2026-W47", klant: "Smart" })), false);
  assert.equal(inWeekFilter({ weken: ["onbekend"] }, leesWeekFilter({ week: "2026-W01", tot: "2027-W52" })), false);
  assert.equal(inWeekFilter({ weken: ["onbekend"] }, leesWeekFilter({ week: "onbekend" })), true);
});

test("maandreeks volgt de factuurperiode, ook rond de jaarwisseling", () => {
  assert.deepEqual(maandReeks(new Date("2027-01-12T10:00:00Z")), { week: "2027-W01", tot: "2027-W04" });
  assert.deepEqual(maandReeks(new Date("2027-01-12T10:00:00Z"), -1), { week: "2026-W49", tot: "2026-W53" });
  assert.deepEqual(maandReeks(new Date("2027-01-02T10:00:00Z")), { week: "2026-W49", tot: "2026-W53" });
});

test("vakje: ontbrekende stukken gaan voor, eigen personeel heeft geen factuur nodig", () => {
  const x = { timesheet: true, factuur: true, factuurNodig: true, status: null, opVerkoopfactuur: false, nietGewerkt: false, loopt: false };
  assert.equal(celStatus(x), "nakijken");
  assert.equal(celStatus({ ...x, status: "APPROVED" }), "factureren");
  assert.equal(celStatus({ ...x, status: "INVOICED" }), "klaar");
  assert.equal(celStatus({ ...x, factuur: false, status: "INVOICED" }), "factuur");
  assert.equal(celStatus({ ...x, factuur: false, factuurNodig: false, status: "INVOICED" }), "klaar");
  assert.equal(celStatus({ ...x, timesheet: false }), "timesheet");
  const leeg = { ...x, timesheet: false, factuur: false };
  assert.equal(celStatus(leeg), "mist");
  assert.equal(celStatus({ ...leeg, nietGewerkt: true }), "vrij");
  assert.equal(celStatus({ ...leeg, loopt: true }), "loopt");
  assert.equal(celStatus({ ...x, nietGewerkt: true }), "nakijken"); // stukken winnen van het vinkje
});

test("een open week valt nooit uit beeld; 2026 telt niet meer mee zodra 2027 loopt", () => {
  const weken = ["2026-W52", "2026-W53", ...Array.from({ length: 12 }, (_, i) => `2027-W${String(i + 1).padStart(2, "0")}`)];
  const rij = (open?: string) => ({ cellen: Object.fromEntries(weken.map((w): [string, CelStatus] => [w, w === open ? "mist" : "klaar"])) });
  assert.equal(standaardWeken(weken, [rij()])[0], "2027-W05");
  assert.equal(standaardWeken(weken, [rij("2027-W02")])[0], "2027-W02");
  assert.equal(standaardWeken(weken, [rij("2026-W52")])[0], "2027-W05");
  assert.deepEqual(standaardWeken(weken.slice(0, 2), [rij()]), ["2026-W52", "2026-W53"]);
});
