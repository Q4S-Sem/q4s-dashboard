import { test } from "node:test";
import assert from "node:assert/strict";
import { weekcijfers, bonWeek, verkoopWeek } from "../src/lib/weekcijfers";

test("Work weeks reconcile across years, only approved costs count", () => {
  const a = "2026-W53", b = "2027-W01";
  assert.equal(bonWeek(new Date(2027, 0, 1)), a);
  assert.equal(bonWeek(null), null);
  assert.equal(verkoopWeek(53, new Set([a,b])), a);
  assert.equal(verkoopWeek(1, new Set([b,"2026-W01"])), null);
  assert.equal(verkoopWeek(52, new Set()), null);
  const sale = { periodes: [a,b], status: "SENT", exclBtw: 50, verdeling: [{week:a, bedrag:20},{week:b, bedrag:30}] };
  const cost = { periodes:[a], status:"APPROVED", exclBtw:10 };
  const bon = { datum:new Date(2027,0,1), status:"PAID", bedrag:1.21, vatAmount:0.21, vatDeductible:true };
  const rows = weekcijfers([cost], [sale, {...sale,status:"CANCELLED"}], [bon, {...bon,status:"REJECTED"}]);
  assert.equal(rows.get(a)?.saldo, 9);
  assert.deepEqual(weekcijfers([], [{...sale,nummer:"TEST",exclBtw:51}], []).get(b)?.acties,
    [{pad:"verkoop",document:"TEST",reden:"Weekbedragen sluiten niet aan"}]);
  assert.equal(rows.get(b)?.verkoop, 30);
  assert.equal(weekcijfers([], [{...sale, exclBtw:51}], []).get(a)?.open, 1);
  assert.equal(weekcijfers([], [sale], [{...bon,vatAmount:null}]).get(a)?.saldo, null);
  assert.equal(weekcijfers([], [], [{...bon,vatDeductible:false}]).get(a)?.bonnetjes, 1.21);
});
