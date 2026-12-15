import {test} from "node:test";
import assert from "node:assert/strict";
import {v2BlokkeertSchrijven} from "../src/lib/proxy-auth";
import {programma} from "../src/app/(app)/audits/programma";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {auditToegang,vingerafdruk,scanAudit} from "../src/lib/audit-lokaal";

test("only local, authenticated administrators can use the exact audit POST",()=>{
  const pad="/api/audit/jaarmap";
  assert.equal(v2BlokkeertSchrijven("POST",pad),false);
  assert.equal(v2BlokkeertSchrijven("PUT",pad),true);
  assert.equal(v2BlokkeertSchrijven("POST",pad+"/x"),true);
  assert.ok(auditToegang("localhost:3000","http://localhost:3000",true,"ADMIN"));
  for(const args of [["localhost:3000","https://example.org",true,"ADMIN"],["example.org","http://localhost:3000",true,"ADMIN"],["localhost:3000","http://localhost:3000",false,"ADMIN"],["localhost:3000","http://localhost:3000",true,"USER"]] as const) assert.ok(!auditToegang(args[0],args[1],args[2],args[3]));
});
test("scoped evidence and changes invalidate the review",()=>{
  for(const rows of Object.values(programma)) {
    assert.equal(new Set(rows.map(r=>r[0])).size,rows.length);
    for(const [id] of rows) assert.match(id,/^\d{2}-[a-z-]+$/);
  }
  const file=Buffer.from("a");
  assert.notEqual(vingerafdruk("a.pdf",file),vingerafdruk("b.pdf",file));
  assert.notEqual(vingerafdruk("a.pdf",file),vingerafdruk("a.pdf",Buffer.from("b")));
});

test("review persists per year and selected files are checked again before export",async()=>{
  const root=await mkdtemp(join(tmpdir(),"q4s-audit-"));
  try {
    const {base}=await scanAudit(root,2026,"ISO");
    const id=programma.ISO[0][0];
    const p=join(base,id,"check.csv");
    await writeFile(p,"status\nok");
    const row=(await scanAudit(root,2026,"ISO")).rows[0];
    const selection=[`${id}/${row.stukken[0].hash}`];
    await assert.rejects(scanAudit(root,2026,"ISO",selection));
    await scanAudit(root,2026,"ISO",[],{id,code:row.code,akkoord:true,user:"test"});
    const result=await scanAudit(root,2026,"ISO",selection);
    assert.equal(result.rows[0].status,"Gecontroleerd");
    assert.deepEqual(Object.keys(result.files),[`2026/ISO/${id}/check.csv`]);
    assert.equal((await scanAudit(root,2027,"ISO")).rows[0].status,"Ontbreekt");
    await writeFile(p,"status\nnieuw");
    await assert.rejects(scanAudit(root,2026,"ISO",selection));
    assert.equal((await scanAudit(root,2026,"ISO")).rows[0].status,"Te controleren");
  } finally {await rm(root,{recursive:true,force:true});}
});
