import {test} from "node:test";
import assert from "node:assert/strict";
import {HUBS,canAccessPath} from "../src/components/nav";
import {programma} from "../src/app/(app)/audits/programma";
import {koppelingen,bronlink} from "../src/app/(app)/audits/koppelingen";

test("every control points to real pages and every other hub has a research entry",()=>{
  const hubs=new Set<string>();
  for(const [id] of Object.values(programma).flat()) {
    assert.ok(koppelingen[id]?.length,id);
    for(const href of koppelingen[id]) {
      const hub=HUBS.find(h=>h.items.some(i=>i.href===href && (!i.hidden || href.startsWith("/dashboard/")) && !i.elders));
      assert.ok(hub,href); hubs.add(hub.href);
    }
  }
  assert.deepEqual(hubs,new Set(HUBS.map(h=>h.href).filter(p=>p!=="/audits")));
  assert.equal(bronlink("/evaluaties/vcu",2025),"/evaluaties/vcu?year=2025");
  assert.equal(bronlink("/recruitment/geplaatst",2025),"/recruitment/geplaatst?jaar=2025&periode=jaar");
  assert.equal(canAccessPath("/audits",{role:"USER",allowedHubs:["/audits"],allowedPages:[]}),false);
});
