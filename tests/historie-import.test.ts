import assert from "node:assert/strict";
import { test } from "node:test";
import { historieBestand } from "../src/lib/historie-import";

test("historie-import: leesbare documenten mee, map 'nog factureren' blijft factureerbaar", () => {
  assert.deepEqual(historieBestand("2026/2026-018 Weeda.pdf"), { meenemen: true, nogFactureren: false });
  assert.deepEqual(historieBestand("Nog verwerken/20261201_133043.JPG"), { meenemen: true, nogFactureren: false });
  assert.deepEqual(
    historieBestand("Nog verwerken/# Verwerkt, maar nog factureren naar klant/staat wk12.pdf"),
    { meenemen: true, nogFactureren: true },
  );
  for (const pad of ["2026/overzicht.xlsx", "2026/factuur.xml", "2026/bijlagen.zip", "Nog verwerken/brief.docx"]) {
    assert.equal(historieBestand(pad).meenemen, false, pad);
  }
});
