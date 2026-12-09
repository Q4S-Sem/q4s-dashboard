import { test } from "node:test";
import assert from "node:assert/strict";
import { opPrioriteit, urgentieVan } from "../src/lib/meldingen-prio";

const g = (key: string, late: number, today: number, future = 0) => ({ key, label: key, href: `/${key}`, late, today, future });

test("urgentie: te laat > vandaag > binnenkort", () => {
  assert.equal(urgentieVan({ late: 1, today: 5 }), "nu");
  assert.equal(urgentieVan({ late: 0, today: 2 }), "vandaag");
  assert.equal(urgentieVan({ late: 0, today: 0 }), "binnenkort");
});

test("volgorde: eerst wanneer, dan wat (geld/compliance boven sollicitaties), lege groepen weg", () => {
  const uit = opPrioriteit([
    g("sollicitaties", 61, 10),
    g("msp", 0, 27),
    g("betalen", 1, 0),
    g("agenda", 0, 0, 3),
    g("opvolging", 1, 0),
    g("taken", 0, 0, 0),
  ]).map((p) => p.key);
  assert.deepEqual(uit, ["betalen", "opvolging", "sollicitaties", "msp", "agenda"]);
});

test("contractverval staat bij de compliance-meldingen, boven facturen en taken", () => {
  const uit = opPrioriteit([
    g("taken", 1, 0),
    g("facturen", 2, 0),
    g("contract-verval", 1, 3),
    g("certificeringen", 1, 0),
  ]).map((p) => p.key);
  assert.deepEqual(uit, ["certificeringen", "contract-verval", "facturen", "taken"]);

  // Verlopen = te laat (rood), binnen 30 dagen = vandaag.
  const [eerste] = opPrioriteit([g("contract-verval", 2, 5)]);
  assert.equal(eerste.urgentie, "nu");
  assert.equal(eerste.aantal, 7);
  assert.equal(eerste.icoon, "contract");
});

test("onbekende sleutel zakt naar onder binnen dezelfde urgentie", () => {
  const uit = opPrioriteit([g("nieuw-ding", 3, 0), g("taken", 1, 0)]).map((p) => p.key);
  assert.deepEqual(uit, ["taken", "nieuw-ding"]);
});
