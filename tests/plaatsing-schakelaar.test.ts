import { test } from "node:test";
import assert from "node:assert/strict";
import { schakelStand, wekenErtussen } from "../src/lib/plaatsing-schakelaar";

test("schakelaar: uit vanaf de laatste werkdag, een geplande einddatum is nog aan", () => {
  assert.equal(schakelStand("2027-01-04", null, "2027-02-01").aan, true);
  assert.equal(schakelStand("2027-01-04", "2027-02-02", "2027-02-01").aan, true);
  assert.equal(schakelStand("2027-01-04", "2027-02-01", "2027-02-01").aan, false);
  assert.match(schakelStand("2027-03-01", null, "2027-02-01").tekst, /^vanaf /);
});

test("weken ertussen: alleen hele weken, ook over de jaargrens", () => {
  assert.deepEqual(wekenErtussen("2026-12-18", "2027-01-13"), ["2026-W52", "2026-W53", "2027-W01"]);
  assert.deepEqual(wekenErtussen("2027-01-13", "2027-01-15"), []); // zelfde week
  assert.deepEqual(wekenErtussen("2027-01-15", "2027-01-18"), []); // week erna
  assert.deepEqual(wekenErtussen("2027-02-15", "2027-01-18"), []); // terug vóór de einddatum
});
