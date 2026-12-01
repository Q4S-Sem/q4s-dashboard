import { test } from "node:test";
import assert from "node:assert/strict";
import { geldTegels, verdeelWeek } from "../src/lib/facturatie-flow";
import {
  TEST_MARGE_REGELS,
  TEST_OPEN_VERKOOP,
  TEST_WEEK_ROWS,
  testPayables,
} from "../src/lib/facturatie-testdata";

// ---------------------------------------------------------------------------
// De pure kant van "Deze week": de kolomverdeling en de drie geldtegels. Geen
// Prisma, geen fetch — alleen de voorbeeldgegevens uit facturatie-testdata.ts.
// ---------------------------------------------------------------------------

test("verdeelWeek: niet ingeleverd/wacht → binnen, fout → controleren, klaar → versturen", () => {
  const v = verdeelWeek(TEST_WEEK_ROWS);

  assert.deepEqual(
    v.binnen.map((r) => r.status),
    ["NIET_INGELEVERD", "WACHT"],
  );
  assert.deepEqual(
    v.controleren.map((r) => r.problemen[0]),
    ["Handtekening ontbreekt", "Uren staat 40 ≠ factuur 44"],
  );
  // Per klant één groep, alfabetisch; zonder klant → "Onbekende klant".
  assert.deepEqual(
    v.versturen.map((g) => g.klantNaam),
    ["Onbekende klant", "Test Offshore GmbH", "Test Staalbouw BV"],
  );
  assert.deepEqual(
    v.versturen.map((g) => g.rows.length),
    [1, 2, 1],
  );
});

test("verdeelWeek: een geaccepteerde fout staat klaar om te versturen", () => {
  const geaccepteerd = TEST_WEEK_ROWS.find((r) => r.status === "FOUT" && r.geaccepteerd);
  assert.ok(geaccepteerd, "voorbeeldgegevens missen een geaccepteerde foutregel");
  const v = verdeelWeek([geaccepteerd]);
  assert.equal(v.controleren.length, 0);
  assert.equal(v.binnen.length, 0);
  assert.deepEqual(v.versturen, [{ klantNaam: "Test Offshore GmbH", rows: [geaccepteerd] }]);
});

test("verdeelWeek: een al gefactureerde week houdt zijn verkoopfactuur", () => {
  const v = verdeelWeek(TEST_WEEK_ROWS);
  const gefactureerd = v.versturen.flatMap((g) => g.rows).filter((r) => r.gefactureerd);
  assert.equal(gefactureerd.length, 1);
  assert.equal(gefactureerd[0].verkoopFactuurId, "test-verkoop-1");
  assert.equal(gefactureerd[0].verkoopFactuurNummer, "2026-0042");
});

test("verdeelWeek: elke voorbeeldregel staat in precies één kolom", () => {
  const v = verdeelWeek(TEST_WEEK_ROWS);
  const keys = [
    ...v.binnen.map((r) => r.key),
    ...v.controleren.map((r) => r.key),
    ...v.versturen.flatMap((g) => g.rows.map((r) => r.key)),
  ];
  assert.equal(keys.length, TEST_WEEK_ROWS.length);
  assert.equal(new Set(keys).size, TEST_WEEK_ROWS.length);
  assert.deepEqual(
    [...keys].sort(),
    TEST_WEEK_ROWS.map((r) => r.key).sort(),
  );
});

test("geldTegels: de drie bedragen van de voorbeeldweek", () => {
  const tegels = geldTegels({
    verkoop: TEST_OPEN_VERKOOP,
    inkoop: testPayables(new Date("2026-12-01T09:00:00")).map((p) => ({
      amount: p.total,
      status: p.status,
    })),
    marge: TEST_MARGE_REGELS,
  });
  assert.deepEqual(tegels, { teOntvangen: 19057.5, teBetalen: 8107, marge: 6064 });
});

test("geldTegels: alleen verstuurde verkoop en openstaande inkoop tellen mee", () => {
  const tegels = geldTegels({
    verkoop: [
      { total: 100, status: "SENT" },
      { total: 50, status: "OVERDUE" },
      { total: 999, status: "DRAFT" },
      { total: 999, status: "PAID" },
      { total: 999, status: "CANCELLED" },
    ],
    inkoop: [
      { amount: 10, status: "NEW" },
      { amount: 5, status: "APPROVED" },
      { amount: 999, status: "PAID" },
      { amount: 999, status: "DISPUTED" },
    ],
    // Uren onbekend = geen marge; de rest op 2 decimalen afgerond.
    marge: [
      { uren: null, costRate: 40, chargeRate: 60 },
      { uren: 37.33, costRate: 41.11, chargeRate: 61.22 },
    ],
  });
  assert.deepEqual(tegels, { teOntvangen: 150, teBetalen: 15, marge: 750.71 });
});

test("geldTegels: een lege week is overal nul", () => {
  assert.deepEqual(geldTegels({ verkoop: [], inkoop: [], marge: [] }), {
    teOntvangen: 0,
    teBetalen: 0,
    marge: 0,
  });
});

test("testPayables: één te late, één die bijna verloopt en twee later", () => {
  const now = new Date("2026-12-01T09:00:00");
  const rijen = testPayables(now);
  const dagen = (d: Date) => Math.round((d.getTime() - now.getTime()) / 86_400_000);
  // Oplopend op uitvoerdatum: te laat eerst.
  assert.deepEqual(rijen.map((p) => dagen(p.executionDate)), [-3, 1, 9, 21]);
  assert.ok(rijen.every((p) => p.status === "APPROVED" && p.hasIban));
});
