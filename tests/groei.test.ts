import { test } from "node:test";
import assert from "node:assert/strict";
import { margePct, margePer, vakGroep, vraagAanbod } from "../src/lib/groei";

const p = (klant: string, verkoop: number, inkoop: number) => ({ naam: "x", klant, vak: "QC", verkoop, inkoop });

test("marge: percentage van verkoop, en zonder inkooptarief geen schijnwinst", () => {
  assert.equal(margePct({ verkoop: 100, inkoop: 85 }), 15);
  assert.equal(margePct({ verkoop: 72, inkoop: 0 }), null);
  assert.equal(margePct({ verkoop: 80, inkoop: 90 }), -12.5);
  assert.deepEqual(margePer([p("A", 100, 90), p("A", 100, 80), p("B", 90, 60), p("C", 72, 0)], "klant"), [
    { naam: "B", marge: 30, aantal: 1 },
    { naam: "A", marge: 15, aantal: 2 },
  ]);
});

test("vraag en aanbod: grootste tekort eerst, vakken zonder vraag tellen ook mee", () => {
  assert.deepEqual(vraagAanbod([{ vak: "QC", plekken: 1 }, { vak: "NDO", plekken: 3 }], ["QC", "QC", "Lassen"]), [
    { vak: "NDO", plekken: 3, mensen: 0 },
    { vak: "Lassen", plekken: 0, mensen: 1 },
    { vak: "QC", plekken: 1, mensen: 2 },
  ]);
});

test("QA en QC tellen samen als QA/QC, andere vakken blijven zichzelf", () => {
  assert.deepEqual(["QA", "QC", "QA/QC", "NDO / NDT"].map(vakGroep), ["QA/QC", "QA/QC", "QA/QC", "NDO / NDT"]);
});
