import test from "node:test";
import assert from "node:assert/strict";
import { HUBS } from "../src/components/nav";
import { dataHubs, dataMappen } from "../src/lib/data-hubs";

test("Data volgt de navigatie en beperkt ook rechtstreeks geopende mappen", () => {
  const admin = { role: "ADMIN", allowedHubs: [], allowedPages: [] };
  assert.deepEqual(dataHubs(admin).map(h => h.href), HUBS.filter(h => h.href !== "/data").map(h => h.href));
  const user = { role: "USER", allowedHubs: ["/data", "/klanten"], allowedPages: ["/data", "/plaatsingen"] };
  assert.deepEqual(dataMappen(user).map(m => m.name), ["Plaatsingen", "Plaatsingsconcepten"]);
  assert.deepEqual(dataHubs(user).flatMap(h => h.items.map(i => i.href)).filter(p => !p.startsWith("/gebruikers")), ["/plaatsingen"]);
  assert.ok(!dataMappen({ ...user, allowedHubs: ["/data"] }).length);
});
