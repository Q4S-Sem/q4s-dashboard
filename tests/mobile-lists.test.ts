import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("all four billing steps keep their original actions on mobile", () => {
  const week = readFileSync("src/app/(app)/facturatie/DezeWeekLijsten.tsx", "utf8");
  assert.equal(week.match(/<Table className="q4s-cards/g)?.length ?? 0, 4);
  assert.ok(!week.includes('hidden md:block'));
});

test("shared cards reuse cells and keep sortable headers", () => {
  const list = readFileSync("src/components/ui/lijst-shell.tsx", "utf8");
  assert.equal(list.split("c.cel(r)").length - 1, 1);
  assert.ok(list.includes("data-label={c.label}") && list.includes("<SortKop"));
});
