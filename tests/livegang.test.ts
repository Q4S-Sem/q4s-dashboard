import {test} from "node:test";
import assert from "node:assert/strict";
import {productie, echteFacturatie} from "../src/lib/livegang";

test("only Vercel production enables normal writes and always uses real billing data",()=>{
  assert.equal(productie("production"),true);
  for(const env of ["development","preview","",undefined]) {
    assert.equal(productie(env),false);
    assert.equal(echteFacturatie(undefined,env),false);
    assert.equal(echteFacturatie("echt",env),true);
  }
  for(const bron of [undefined,"test","echt"]) assert.equal(echteFacturatie(bron,"production"),true);
});
