import {test} from "node:test";
import assert from "node:assert/strict";
import {venster,bereken,csvVeld} from "../src/lib/analyse";
import {HUBS,canAccessPath,visibleItems} from "../src/components/nav";
import {analyses} from "../src/lib/analyse";

test("calendar bounds, cohort comparison, average and safe CSV",()=>{
  const p=venster({year:"2024",periode:"03"},new Date(2024,2,31));
  assert.equal(p.vorigeTot.getTime(),new Date(2024,2,1).getTime());
  assert.equal(venster({year:"2025",q:"2"},new Date(2026,1,1)).code,"Q2");
  assert.equal(bereken([10,0,-1],true),3);
  assert.equal(bereken([],true),null);
  assert.equal(bereken([0.1,0.2],false),0.3);
  assert.ok(csvVeld("=1+1").startsWith(`"'`));
});
test("analytics requires both page and source rights; each hub is connected",()=>{
  const user={role:"USER",allowedHubs:["/dashboard","/agenda"],allowedPages:[]};
  assert.equal(canAccessPath("/dashboard/agenda",user),true);
  assert.equal(canAccessPath("/dashboard/facturatie",user),false);
  assert.equal(canAccessPath("/dashboard/ai",user),false);
  assert.equal(canAccessPath("/dashboard/audits",user),false);
  const analytics=HUBS.find(h=>h.href==="/dashboard")!;
  assert.deepEqual(visibleItems(analytics,user).map(i=>i.href),["/dashboard","/dashboard/agenda"]);
  assert.equal(canAccessPath("/dashboard/agenda",{...user,allowedPages:["/dashboard"]}),false);
  const sources=Object.values(analyses).flatMap(a=>a.bronnen);
  for(const h of HUBS) if(h!==analytics) assert.ok(h.items.some(i=>sources.includes(i.href)),h.label);
});
