import assert from "node:assert/strict";
import test from "node:test";
import { maandBereik, verbruikPerDag } from "../src/lib/ai-keys";

test("calendar month boundaries and totals include day 31", () => {
  assert.deepEqual(maandBereik(new Date(2026, 11, 31)), {gte: new Date(2026, 11, 1), lt: new Date(2027, 0, 1)});
  assert.deepEqual(maandBereik(new Date(2024, 1, 29)), {gte: new Date(2024, 1, 1), lt: new Date(2024, 2, 1)});
  const result = verbruikPerDag(Array.from({length:31}, (_, i) => ({
    createdAt: new Date(2026,11,i+1), totalTokens:2, estCostUsd:0.5,
  })));
  assert.equal(result.perDay.length,31);
  assert.equal(result.totalTokens,62);
  assert.equal(result.totalCostUsd,15.5);
});
