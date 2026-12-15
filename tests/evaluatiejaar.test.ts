import test from "node:test";
import assert from "node:assert/strict";
import { jaarstand, jaarBereik } from "../src/lib/evaluatiejaar";
import { v2BlokkeertSchrijven } from "../src/lib/proxy-auth";
test("jaarstand telt alleen expliciet gekoppelde definitieve formulieren van dezelfde opdracht",()=>{
 const p={id:"p",consultantId:"a"};
 const ev={id:"1",year:2026,type:"VCU",status:"DEFINITIEF",consultantId:"a",answersJson:'{"_placementId":"p"}'};
 const rows=[{...ev,year:2025},{...ev,type:"UITZENDKRACHT"},{...ev,answersJson:null},{...ev,consultantId:"b"},{...ev,answersJson:"{}"}];
 assert.equal(jaarstand(p,rows,2026,"VCU"),undefined);
 assert.equal(jaarstand(p,[...rows,{...ev,status:"CONCEPT",id:"2"},ev],2026,"VCU")?.id,"1");
 assert.equal(jaarBereik(2026).lt.getFullYear(),2027);
});
test("alleen exacte evaluatie-POST",()=>{
 for(const [m,p,blocked] of [["POST","",false],["POST","/extra",true],["DELETE","",true]] as const) assert.equal(v2BlokkeertSchrijven(m,"/api/evaluatie-opslaan"+p),blocked);
});