import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WEERGAVEN, AANDACHT_SCORE, inWeergave, scorePil, statusPil, periodeLabel, zoekTekst, jaren,
  totalen, opPeriode, type EvaluatieRij,
} from "../src/lib/evaluaties-lijst";

const rij = (o: Partial<EvaluatieRij> = {}): EvaluatieRij => ({
  id: "e1", naam: "Piotr Nowak", inlener: "Shell Pernis", functie: "Pijpfitter", werkplek: "Pernis",
  periode: "week 12 t/m 20", jaar: 2026, kwartaal: 4, status: "CONCEPT", gemiddelde: 3.4,
  evaluator: "J. de Vries", datum: "2026-11-02T00:00:00.000Z", bijgewerkt: "2026-11-02T00:00:00.000Z", ...o,
});

test("weergaven: alles, concept, definitief, aandacht en zonder score", () => {
  assert.deepEqual(WEERGAVEN.map((w) => w.id), ["alle", "concept", "definitief", "aandacht", "zonder"]);

  const concept = rij();
  const definitief = rij({ status: "DEFINITIEF" });
  const laag = rij({ gemiddelde: 1.8 });
  const geen = rij({ gemiddelde: null });

  for (const r of [concept, definitief, laag, geen]) assert.equal(inWeergave(r, "alle"), true);
  assert.deepEqual([concept, definitief].map((r) => inWeergave(r, "concept")), [true, false]);
  assert.deepEqual([concept, definitief].map((r) => inWeergave(r, "definitief")), [false, true]);
  assert.deepEqual([concept, laag, geen].map((r) => inWeergave(r, "aandacht")), [false, true, false]);
  assert.deepEqual([concept, geen].map((r) => inWeergave(r, "zonder")), [false, true]);
  // Precies op de grens valt nog onder aandacht, erboven niet.
  assert.equal(inWeergave(rij({ gemiddelde: AANDACHT_SCORE - 0.1 }), "aandacht"), true);
  assert.equal(inWeergave(rij({ gemiddelde: AANDACHT_SCORE }), "aandacht"), false);
});

test("score-pil: rood onder 2, amber tot 3, daarboven groen", () => {
  assert.deepEqual(scorePil(1.5), { label: "1,5 · Matig", toon: "rood" });
  assert.deepEqual(scorePil(2.4), { label: "2,4 · Matig", toon: "amber" });
  assert.deepEqual(scorePil(3.4), { label: "3,4 · Normaal", toon: "groen" });
  assert.deepEqual(scorePil(3.6), { label: "3,6 · Goed", toon: "groen" });
  assert.deepEqual(scorePil(null), { label: "Geen score", toon: "grijs" });
});

test("status-pil: concept amber, definitief groen", () => {
  assert.deepEqual(statusPil("CONCEPT"), { label: "Concept", toon: "amber" });
  assert.deepEqual(statusPil("DEFINITIEF"), { label: "Definitief", toon: "groen" });
});

test("periode en zoeken", () => {
  assert.equal(periodeLabel(rij()), "Q4 · 2026");
  const t = zoekTekst(rij());
  assert.ok(t.includes("piotr nowak"));
  assert.ok(t.includes("shell pernis"));
  assert.ok(t.includes("pijpfitter"));
  assert.ok(t.includes("week 12 t/m 20"));
  assert.ok(t.includes("j. de vries"));
  assert.ok(t.includes("q4 · 2026"));
  assert.ok(t.includes("concept"));
});

test("jaren: wat er in de lijst voorkomt, nieuwste eerst", () => {
  assert.deepEqual(
    jaren([rij({ jaar: 2025 }), rij({ jaar: 2026 }), rij({ jaar: 2025 })]),
    [2026, 2025],
  );
});

test("totalen: aantal, gemiddelde, definitief en wat aandacht vraagt", () => {
  assert.deepEqual(
    totalen([rij({ gemiddelde: 3 }), rij({ gemiddelde: 2, status: "DEFINITIEF" }), rij({ gemiddelde: null })]),
    { aantal: 3, gemiddelde: 2.5, definitief: 1, aandacht: 1 },
  );
  assert.equal(totalen([]).gemiddelde, null);
});

test("nieuwste periode bovenaan", () => {
  const oud = rij({ id: "a", jaar: 2025, kwartaal: 4 });
  const nieuw = rij({ id: "b", jaar: 2026, kwartaal: 1 });
  const nieuwer = rij({ id: "c", jaar: 2026, kwartaal: 3 });
  assert.deepEqual([oud, nieuw, nieuwer].sort(opPeriode).map((r) => r.id), ["c", "b", "a"]);
});
