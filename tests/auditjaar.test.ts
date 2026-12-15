import { test } from "node:test";
import assert from "node:assert/strict";
import { bewijsPad, jaarStatus, auditJaar } from "../src/lib/auditjaar";

test("isolates year, norm and flat evidence folders; changed evidence expires review",()=>{
  const map="2026/VCU/01-beleid";
  assert.equal(bewijsPad("Audit/2026/VCU/01-beleid/a.pdf",map),true);
  for(const path of ["2025/VCU/01-beleid/a.pdf","2026/NEN/01-beleid/a.pdf",map+"/privé/a.pdf",map+"/../a.pdf",map+"/x.exe"]) assert.equal(bewijsPad(path,map),false);
  assert.equal(jaarStatus([],"abc"),"Ontbreekt");
  assert.equal(jaarStatus(["abc"],"abc"),"Gecontroleerd");
  assert.equal(jaarStatus(["abc","def"],"abc"),"Te controleren");
  assert.equal(auditJaar("2026-02",2027),2027);
});
