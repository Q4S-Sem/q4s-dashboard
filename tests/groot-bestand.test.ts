import assert from "node:assert/strict";
import { test } from "node:test";
import { GROOT_PREFIX, STUK_BYTES, leesGrootRef } from "../src/lib/groot-bestand";
import { stukKey, vulGroteBestanden } from "../src/lib/groot-bestand-server";
import { getObject, putObject } from "../src/lib/storage";

const id = "3f1c2a9e-8b7d-4c6e-9a1b-2d3e4f5a6b7c";
const ref = (o: object) => GROOT_PREFIX + JSON.stringify({ id, naam: "staat.pdf", type: "application/pdf", stukken: 2, grootte: 5_000_000, ...o });

test("groot bestand: alleen een geldige verwijzing naar de eigen opslagmap", () => {
  assert.deepEqual(leesGrootRef(ref({})), { id, naam: "staat.pdf", type: "application/pdf", stukken: 2, grootte: 5_000_000 });
  assert.equal(leesGrootRef("gewoon tekst"), null);
  assert.equal(leesGrootRef(GROOT_PREFIX + "{kapot"), null);
  assert.equal(leesGrootRef(ref({ id: "../_inbox/x" })), null, "geen pad buiten _staging");
  assert.equal(leesGrootRef(ref({ stukken: 0 })), null);
  assert.equal(leesGrootRef(ref({ stukken: 2, grootte: 9_000_000 })), null, "stukken passen niet bij grootte");
  assert.equal(leesGrootRef(ref({ stukken: 6, grootte: 16 * 1024 * 1024 })), null, "boven de uploadgrens");
});

test("groot bestand: stukken worden weer één File, op dezelfde plek, en de stukken verdwijnen", async () => {
  const data = Buffer.alloc(STUK_BYTES + 1234, 7);
  const sid = "11111111-2222-4333-8444-555555555555";
  await putObject(stukKey(sid, 0), data.subarray(0, STUK_BYTES));
  await putObject(stukKey(sid, 1), data.subarray(STUK_BYTES));
  const fd = new FormData();
  const klein = new File(["klein"], "a.pdf");
  fd.append("file", klein);
  fd.append("file", GROOT_PREFIX + JSON.stringify({ id: sid, naam: "groot.pdf", type: "application/pdf", stukken: 2, grootte: data.length }));
  fd.set("week", "2026-W10");
  await vulGroteBestanden(fd);
  const [eerste, tweede] = fd.getAll("file") as File[];
  assert.equal(eerste.name, "a.pdf");
  assert.equal(tweede.name, "groot.pdf");
  assert.ok(Buffer.from(await tweede.arrayBuffer()).equals(data));
  assert.equal(fd.get("week"), "2026-W10");
  await assert.rejects(getObject(stukKey(sid, 0)));
});
