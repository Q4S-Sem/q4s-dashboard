import test from "node:test";
import assert from "node:assert/strict";
import { zoekPlaatsingen, tariefCent, recruiterUren, raming, eigenMedewerker, werkperiode, doelRecruiter, aandeelUpdate } from "../src/lib/recruiter-uren";

test("jaar, kwartaal en schrikkelmaand gebruiken exclusieve eindgrenzen", () => {
  const nu = new Date(2026, 11, 14);
  for (const [keuze, begin, eind] of [["jaar",0,12],["Q4",9,12],["02",1,2]] as const) {
    const {gte,lt} = werkperiode("2024",keuze,nu);
    assert.deepEqual([gte,lt],[new Date(2024,begin,1),new Date(2024,eind,1)]);
  }
  assert.equal(werkperiode("x","13",nu).gte.getMonth(),11);
});
test("recruiter kan niemand anders kiezen en nooit een bezette plaatsing claimen", () => {
  assert.equal(doelRecruiter(false,"a","b"),null);
  assert.equal(doelRecruiter(false,null,"b"),null);
  assert.equal(doelRecruiter(false,"a","a"),"a");
  assert.equal(doelRecruiter(true,"a","b"),"b");
  assert.deepEqual(aandeelUpdate("p","a",null,50,true).where,{id:"p",recruiterId:null,recruiterBonusPct:null});
  assert.deepEqual(aandeelUpdate("p","a",25,50,false),{where:{id:"p",recruiterId:"a",recruiterBonusPct:25},data:{recruiterBonusPct:50}});
});
test("alleen een unieke koppeling geeft toegang", () => {
  assert.equal(eigenMedewerker([]),null);
  assert.equal(eigenMedewerker([{id:"a"},{id:"b"}]),null);
  assert.equal(eigenMedewerker([{id:"a"}]),"a");
});
test("betaalde uren tellen maar één keer en concepturen tellen niet mee", () => {
  const sheet = {status:"INVOICED", entries:[{hours:8},{hours:2}], invoiceLine:{invoice:{status:"PAID"}}};
  const u = recruiterUren([sheet,{...sheet,status:"SUBMITTED"},{...sheet,invoiceLine:null},
    {...sheet,invoiceLine:{invoice:{status:"SENT"}}},{...sheet,invoiceLine:{invoice:{status:"CANCELLED"}}}]);
  assert.deepEqual(u,{goedgekeurd:40,verzonden:20,betaald:10,controle:10});
  assert.deepEqual([25,50,75,100].map(p => raming(40,p,150)), [1500,3000,4500,6000]);
  assert.equal(raming(1,50,150),75);
  assert.equal(raming(1,33,150),null);
  assert.equal(raming(40,null,150),null);
  assert.equal(raming(40,100,null),null);
  assert.equal(raming(40,50,0),0);
});
test("uurbedragen blijven per plaatsing gescheiden en afronding gebeurt na de uren",()=>{
  assert.deepEqual(["1,50","2.25","0","","1,234","-1","1e3"].map(tariefCent),[150,225,0,null,null,null,null]);
  assert.deepEqual([raming(40,50,tariefCent("1,50")),raming(40,75,tariefCent("2.25"))],[3000,6750]);
});
test("zoek vrije plaatsingen op losse woorden, accenten en startdatum",()=>{
  const a={naam:"Renée Test",klant:"Demo Noord",functie:"QA inspecteur",start:"07-10-2026"};
  const b={...a,klant:"West",start:"08-11-2025"};
  assert.deepEqual(zoekPlaatsingen([a,b],"  NOORD renee   inspect "),[a]);
  assert.deepEqual(zoekPlaatsingen([a,b],"2025"),[b]);
  assert.deepEqual(zoekPlaatsingen([a,b],"west noord"),[]);
  assert.deepEqual(zoekPlaatsingen([a,b],""),[a,b]);
});