import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WEERGAVEN, inWeergave, nuAfwezig, periodePil, soortPil, dagenTot, zoekTekst, standaardOrde,
  totalen, type AfwezigRij,
} from "../src/lib/afwezigheid-lijst";

const NU = new Date(2026, 11, 8, 15, 30); // di 8 dec 2026, middag
const iso = (jaar: number, maand: number, dag: number) => new Date(jaar, maand - 1, dag).toISOString();

const rij = (o: Partial<AfwezigRij> = {}): AfwezigRij => ({
  id: "l1", naam: "Sanne Visser", opmerking: "wintersport", soort: "VAKANTIE",
  van: iso(2026, 12, 21), tot: iso(2027, 1, 2), dagen: 9, ...o,
});

test("weergaven: alles, nu afwezig, gepland en ziek", () => {
  assert.deepEqual(WEERGAVEN.map((w) => w.id), ["alle", "nu", "gepland", "ziek"]);

  const gepland = rij();
  const nu = rij({ van: iso(2026, 12, 7), tot: iso(2026, 12, 12) });
  const ziek = rij({ soort: "ZIEK", van: iso(2026, 12, 8), tot: iso(2026, 12, 8) });

  for (const r of [gepland, nu, ziek]) assert.equal(inWeergave(r, "alle", NU), true);
  assert.deepEqual([gepland, nu, ziek].map((r) => inWeergave(r, "nu", NU)), [false, true, true]);
  assert.deepEqual([gepland, nu, ziek].map((r) => inWeergave(r, "gepland", NU)), [true, false, false]);
  assert.deepEqual([gepland, nu, ziek].map((r) => inWeergave(r, "ziek", NU)), [false, false, true]);
});

test("nu afwezig telt de begin- en einddag mee", () => {
  assert.equal(nuAfwezig(rij({ van: iso(2026, 12, 8), tot: iso(2026, 12, 8) }), NU), true);
  assert.equal(nuAfwezig(rij({ van: iso(2026, 12, 9), tot: iso(2026, 12, 9) }), NU), false);
  assert.equal(nuAfwezig(rij({ van: iso(2026, 12, 1), tot: iso(2026, 12, 7) }), NU), false);
  assert.equal(dagenTot(iso(2026, 12, 21), NU), 13);
});

test("periode-pil: nu afwezig, morgen, over n dagen, afgelopen", () => {
  assert.deepEqual(periodePil(rij({ van: iso(2026, 12, 7), tot: iso(2026, 12, 12) }), NU), {
    label: "nu afwezig · nog 4 d",
    toon: "groen",
  });
  assert.deepEqual(periodePil(rij({ van: iso(2026, 12, 8), tot: iso(2026, 12, 8) }), NU), {
    label: "laatste dag",
    toon: "groen",
  });
  assert.deepEqual(periodePil(rij({ van: iso(2026, 12, 9), tot: iso(2026, 12, 9) }), NU), {
    label: "morgen",
    toon: "amber",
  });
  assert.deepEqual(periodePil(rij({ van: iso(2026, 12, 15), tot: iso(2026, 12, 16) }), NU), {
    label: "over 7 d",
    toon: "amber",
  });
  assert.deepEqual(periodePil(rij(), NU), { label: "over 13 d", toon: "amber" });
  assert.deepEqual(periodePil(rij({ van: iso(2027, 1, 5), tot: iso(2027, 1, 9) }), NU), {
    label: "over 4 weken",
    toon: "grijs",
  });
  assert.deepEqual(periodePil(rij({ van: iso(2026, 11, 1), tot: iso(2026, 11, 5) }), NU), {
    label: "afgelopen",
    toon: "grijs",
  });
});

test("soort-pil: ziek rood, vakantie groen, overig rustig", () => {
  assert.deepEqual(soortPil("ZIEK"), { label: "Ziek", toon: "rood" });
  assert.deepEqual(soortPil("VAKANTIE"), { label: "Vakantie", toon: "groen" });
  assert.deepEqual(soortPil("ONBETAALD"), { label: "Onbetaald verlof", toon: "grijs" });
});

test("zoeken kijkt naar naam, opmerking en soort", () => {
  const t = zoekTekst(rij());
  assert.ok(t.includes("sanne visser"));
  assert.ok(t.includes("wintersport"));
  assert.ok(t.includes("vakantie"));
});

test("wie nu weg is bovenaan, daarna op begindatum", () => {
  const nu = rij({ id: "nu", van: iso(2026, 12, 7), tot: iso(2026, 12, 12) });
  const straks = rij({ id: "straks", van: iso(2026, 12, 15), tot: iso(2026, 12, 16) });
  const later = rij({ id: "later" });
  assert.deepEqual(
    [later, straks, nu].sort((a, b) => standaardOrde(a, b, NU)).map((r) => r.id),
    ["nu", "straks", "later"],
  );
});

test("totalen: aantal, nu afwezig, ziek en dagen", () => {
  const rijen = [rij(), rij({ id: "b", soort: "ZIEK", van: iso(2026, 12, 8), tot: iso(2026, 12, 8), dagen: 1 })];
  assert.deepEqual(totalen(rijen, NU), { aantal: 2, nu: 1, ziek: 1, dagen: 10 });
});
