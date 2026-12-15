import test from "node:test";
import assert from "node:assert/strict";
import { TEST_WEEK_ROWS } from "../src/lib/facturatie-testdata";
import { weekcontrole } from "../src/lib/weekcontrole";

const basis = { ...TEST_WEEK_ROWS[5], factuurNvt: true, verkoopExcl: 2450, uren: 35 };
test("Verkoop telt een goedgekeurde week eenmaal, geen concept of verzonden factuur erbij", () => {
  const linked = { ...basis, gefactureerd:true, verkoopFactuurId:"id" };
  const check = weekcontrole([basis, {...linked, verkoopStatus:"DRAFT"}, {...linked, verkoopStatus:"PAID"}]);
  assert.equal(check.teFactureren, 2450);
  assert.equal(check.uren, 35);
  assert.equal(check.open.length, 2);
  assert.equal(check.afgerond, 1);
  assert.match(check.open.map(r=>r.actie).join(), /concept/i);
});
test("Geen vals groen bij ontbrekende inkoop, afwijking, ontbrekende plaatsing of annulering", () => {
  const rows = weekcontrole([{...basis,factuurNvt:false,factuurOntvangen:false}, TEST_WEEK_ROWS[2], TEST_WEEK_ROWS[7],
    {...basis,gefactureerd:true,verkoopStatus:"CANCELLED"}]);
  assert.equal(rows.teFactureren,0);
  assert.equal(rows.open.length,4);
  assert.equal(rows.afgerond,0);
});
test("Geen tweede factuur maken als inkoop ter discussie staat of verkoop al bestaat", () => {
  const check = weekcontrole([{...basis, factuurNvt:false, inkoopStatus:"DISPUTED"}, {...basis, verkoopFactuurId:"id"}]);
  assert.equal(check.teFactureren,0);
  assert.equal(check.open.length,2);
});
