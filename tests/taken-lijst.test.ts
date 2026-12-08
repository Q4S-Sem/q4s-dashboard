import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WEERGAVEN, inWeergave, teLaat, deadlinePil, prioriteitPil, dagenTot, zoekTekst, deadlineRang,
  prioriteitRang, standaardOrde, totalen, type TaakRij,
} from "../src/lib/taken-lijst";

const NU = new Date(2026, 11, 8, 15, 30); // di 8 dec 2026, middag
const iso = (jaar: number, maand: number, dag: number) => new Date(jaar, maand - 1, dag).toISOString();

const rij = (o: Partial<TaakRij> = {}): TaakRij => ({
  id: "t1", titel: "Urenstaat opvragen", klaar: false, deadline: iso(2026, 12, 10), afgerondOp: null,
  prioriteit: "MEDIUM", toegewezenId: "e1", toegewezen: "Sanne Visser", aangemaakt: iso(2026, 12, 1), ...o,
});

test("weergaven: open eerst, dan vandaag, te laat, afgerond en alles", () => {
  assert.deepEqual(WEERGAVEN.map((w) => w.id), ["open", "vandaag", "telaat", "klaar", "alle"]);

  const open = rij();
  const vandaag = rij({ deadline: iso(2026, 12, 8) });
  const laat = rij({ deadline: iso(2026, 12, 1) });
  const klaar = rij({ klaar: true, afgerondOp: iso(2026, 12, 5) });

  for (const r of [open, vandaag, laat, klaar]) assert.equal(inWeergave(r, "alle", NU), true);
  assert.deepEqual([open, vandaag, laat, klaar].map((r) => inWeergave(r, "open", NU)), [true, true, true, false]);
  assert.deepEqual([open, vandaag, laat, klaar].map((r) => inWeergave(r, "vandaag", NU)), [false, true, false, false]);
  assert.deepEqual([open, vandaag, laat, klaar].map((r) => inWeergave(r, "telaat", NU)), [false, false, true, false]);
  assert.deepEqual([open, klaar].map((r) => inWeergave(r, "klaar", NU)), [false, true]);
  // Een afgeronde taak met een oude deadline is niet "te laat".
  assert.equal(teLaat(rij({ klaar: true, deadline: iso(2026, 1, 1) }), NU), false);
});

test("deadline in woorden: vandaag, morgen, over n dagen, n d te laat", () => {
  assert.equal(dagenTot(iso(2026, 12, 10), NU), 2);
  assert.deepEqual(deadlinePil(rij({ deadline: iso(2026, 12, 8) }), NU), { label: "Vandaag", toon: "amber" });
  assert.deepEqual(deadlinePil(rij({ deadline: iso(2026, 12, 9) }), NU), { label: "Morgen", toon: "amber" });
  assert.deepEqual(deadlinePil(rij({ deadline: iso(2026, 12, 10) }), NU), { label: "over 2 d", toon: "groen" });
  assert.deepEqual(deadlinePil(rij({ deadline: iso(2026, 12, 24) }), NU), { label: "over 2 weken", toon: "groen" });
  assert.deepEqual(deadlinePil(rij({ deadline: iso(2026, 12, 7) }), NU), { label: "1 d te laat", toon: "rood" });
  assert.deepEqual(deadlinePil(rij({ deadline: iso(2026, 12, 1) }), NU), { label: "7 d te laat", toon: "rood" });
  assert.deepEqual(deadlinePil(rij({ deadline: null }), NU), { label: "Geen datum", toon: "grijs" });
  assert.deepEqual(deadlinePil(rij({ klaar: true }), NU), { label: "Voltooid", toon: "grijs" });
});

test("prioriteit: alleen hoog valt op", () => {
  assert.deepEqual(prioriteitPil("HIGH"), { label: "Hoog", toon: "rood" });
  assert.deepEqual(prioriteitPil("MEDIUM"), { label: "Normaal", toon: "amber" });
  assert.deepEqual(prioriteitPil("LOW"), { label: "Laag", toon: "grijs" });
  assert.ok(prioriteitRang(rij({ prioriteit: "HIGH" })) < prioriteitRang(rij({ prioriteit: "LOW" })));
});

test("zoeken kijkt naar titel, wie het doet en de prioriteit", () => {
  const t = zoekTekst(rij());
  assert.ok(t.includes("urenstaat opvragen"));
  assert.ok(t.includes("sanne visser"));
  assert.ok(t.includes("normaal"));
});

test("standaardorde: open eerst, dan wat het eerst moet, dan prioriteit", () => {
  const klaar = rij({ id: "klaar", klaar: true, deadline: iso(2026, 12, 1) });
  const laat = rij({ id: "laat", deadline: iso(2026, 12, 1) });
  const later = rij({ id: "later", deadline: iso(2026, 12, 20) });
  const geen = rij({ id: "geen", deadline: null });
  assert.deepEqual(
    [klaar, geen, later, laat].sort((a, b) => standaardOrde(a, b, NU)).map((r) => r.id),
    ["laat", "later", "geen", "klaar"],
  );
  assert.equal(deadlineRang(geen, NU), Number.MAX_SAFE_INTEGER);
});

test("totalen: open, vandaag, te laat en afgerond", () => {
  const rijen = [
    rij({ id: "a", deadline: iso(2026, 12, 8) }),
    rij({ id: "b", deadline: iso(2026, 12, 1) }),
    rij({ id: "c", klaar: true }),
  ];
  assert.deepEqual(totalen(rijen, NU), { open: 2, vandaag: 1, telaat: 1, klaar: 1 });
});
