import "server-only";
import {db} from "@/lib/db";
import {bereken,type Onderwerp,type venster} from "@/lib/analyse";
import {isDagtarief,UREN_PER_DAG} from "@/lib/toeslag";
import {labelFor,APPLICATION_STATUSES,DISCIPLINES,EVENT_TYPES,CONTRACT_STATUSES,TIMESHEET_STATUSES,VACANCY_STATUSES} from "@/lib/domain";

type Punt=[Date|null,string|null,number?];
type Periode=ReturnType<typeof venster>;
const maand=new Intl.DateTimeFormat("nl-NL",{month:"short"});
export async function cijfers(id:Onderwerp,p:Periode) {
  const bereik={gte:p.vorige,lt:p.tot};
  const aangemaakt={createdAt:bereik};
  const verkoop={issueDate:bereik,status:{in:["SENT","PAID","OVERDUE"]}};
  const nieuw={status:{in:["ACTIVE","ENDED"]}};
  const dagen=p.lengte===1;
  const aantal=dagen?new Date(p.jaar,p.gte.getMonth()+1,0).getDate():p.lengte;
  function meet(titel:string,punten:Punt[],eenheid="",gemiddeld=false){
    const groepen=new Map<string,{nu:number[];voor:number[]}>();
    const nu:number[]=[],voor:number[]=[];
    const reeks=Array.from({length:aantal},(_,i)=>({datum:new Date(p.jaar,p.gte.getMonth()+(dagen?0:i),dagen?i+1:1),waarden:[] as number[]}));
    for(const [datum,groep,waarde=1] of punten){
      if(!datum || datum<p.vorige || datum>=p.tot || (datum<p.gte && datum>=p.vorigeTot)) continue;
      const key=groep?.trim()||"Niet ingevuld";
      const rij=groepen.get(key)??{nu:[],voor:[]};
      groepen.set(key,rij);
      if(datum<p.gte){voor.push(waarde);rij.voor.push(waarde);continue;}
      nu.push(waarde);rij.nu.push(waarde);
      reeks[dagen?datum.getDate()-1:datum.getMonth()-p.gte.getMonth()].waarden.push(waarde);
    }
    const som=(a:number[])=>bereken(a,gemiddeld);
    return {titel,eenheid,gemiddeld,waarde:som(nu),vorig:som(voor),aantal:nu.length,
      reeks:reeks.filter(r=>r.datum<p.tot).map(r=>({label:dagen?String(r.datum.getDate()):maand.format(r.datum),waarde:som(r.waarden)})),
      groepen:Array.from(groepen,([label,r])=>({label,waarde:som(r.nu),vorig:som(r.voor),aantal:r.nu.length})).sort((a,b)=>(b.waarde??0)-(a.waarde??0))};
  }
  switch(id){
    case "facturatie": {
      const [invoices,costs]=await Promise.all([
        db.invoice.findMany({where:verkoop,select:{issueDate:true,subtotal:true,status:true,total:true}}),
        db.receivedInvoice.findMany({where:{issueDate:bereik,status:{in:["APPROVED","PAID"]}},select:{issueDate:true,amount:true,vatAmount:true,status:true}})]);
      const sales:Punt[]=invoices.map(i=>[i.issueDate,i.status==="PAID"?"Betaald":i.status==="OVERDUE"?"Vervallen":"Verzonden",i.subtotal]);
      const ink:Punt[]=costs.map(i=>[i.issueDate,i.status==="PAID"?"Betaald":"Goedgekeurd",i.amount-(i.vatAmount??0)]);
      return [meet("Omzet",sales,"€"),meet("Inkoop",ink,"€"),meet("Factuursaldo",[...sales.map<Punt>(([d,,v])=>[d,"Verkoop",v]),...ink.map<Punt>(([d,,v])=>[d,"Inkoop",-v!])],"€"),meet("Open incl. btw",invoices.filter(i=>i.status!=="PAID").map(i=>[i.issueDate,i.status==="OVERDUE"?"Vervallen":"Verzonden",i.total]),"€")];
    }
    case "rapportage": {
      const f=await db.invoice.findMany({where:verkoop,select:{issueDate:true,subtotal:true,total:true,status:true,client:{select:{companyName:true}}}});
      return [meet("Omzet per klant",f.map(i=>[i.issueDate,i.client?.companyName??null,i.subtotal]),"€"),meet("Facturen",f.map(i=>[i.issueDate,i.client?.companyName??null])),meet("Open incl. btw",f.filter(i=>i.status!=="PAID").map(i=>[i.issueDate,i.client?.companyName??null,i.total]),"€"),meet("Gem. factuur",f.map(i=>[i.issueDate,i.client?.companyName??null,i.subtotal]),"€",true)];
    }
    case "plaatsingen": {
      const f=await db.placement.findMany({where:{...nieuw,startDate:bereik},select:{startDate:true,currency:true,rateUnit:true,chargeRate:true,costRate:true,client:{select:{companyName:true}},consultant:{select:{discipline:true}}}});
      const eur=f.filter(i=>i.currency==="EUR");
      return [meet("Gestart",f.map(i=>[i.startDate,i.client?.companyName??null])),meet("Gem. marge / uur",eur.map(i=>[i.startDate,i.client?.companyName??null,(i.chargeRate-i.costRate)/(isDagtarief(i)?UREN_PER_DAG:1)]),"€",true),meet("Gem. tarief / uur",eur.map(i=>[i.startDate,i.client?.companyName??null,i.chargeRate/(isDagtarief(i)?UREN_PER_DAG:1)]),"€",true),meet("Per discipline",f.map(i=>[i.startDate,labelFor(DISCIPLINES,i.consultant.discipline)]))];
    }
    case "uren": {
      const f=await db.timesheetEntry.findMany({where:{date:bereik},select:{date:true,hours:true,timesheet:{select:{status:true,placement:{select:{client:{select:{companyName:true}}}}}}}});
      const klant=(i:typeof f[number]):Punt=>[i.date,i.timesheet.placement.client?.companyName??null,i.hours];
      return [meet("Geregistreerd",f.map(klant),"u"),meet("Goedgekeurd",f.filter(i=>["APPROVED","INVOICED"].includes(i.timesheet.status)).map(klant),"u"),meet("Gefactureerd",f.filter(i=>i.timesheet.status==="INVOICED").map(klant),"u"),meet("Nog te beoordelen",f.filter(i=>i.timesheet.status==="SUBMITTED").map(i=>[i.date,labelFor(TIMESHEET_STATUSES,i.timesheet.status),i.hours]),"u")];
    }
    case "recruitment": {
      const [f,s]=await Promise.all([db.candidate.findMany({where:aangemaakt,select:{createdAt:true,source:true,discipline:true}}),db.application.findMany({where:aangemaakt,select:{createdAt:true,status:true}})]);
      return [meet("Kandidaten",f.map(i=>[i.createdAt,i.source])),meet("Sollicitaties",s.map(i=>[i.createdAt,labelFor(APPLICATION_STATUSES,i.status)])),meet("Geplaatst",s.filter(i=>i.status==="PLACED").map(i=>[i.createdAt,"Geplaatst"])),meet("Per discipline",f.map(i=>[i.createdAt,labelFor(DISCIPLINES,i.discipline)]))];
    }
    case "crm": {
      const f=await db.deal.findMany({where:{OR:[aangemaakt,{closedAt:bereik}]},select:{createdAt:true,closedAt:true,value:true,status:true,stage:{select:{name:true}}}});
      const won=f.filter(i=>i.status==="WON");
      return [meet("Nieuwe kansen",f.map(i=>[i.createdAt,i.stage.name])),meet("Gewonnen",won.map(i=>[i.closedAt,i.stage.name])),meet("Verloren",f.filter(i=>i.status==="LOST").map(i=>[i.closedAt,i.stage.name])),meet("Gewonnen waarde",won.map(i=>[i.closedAt,i.stage.name,i.value]),"€")];
    }
    case "online": {
      const [f,s]=await Promise.all([db.vacancy.findMany({where:aangemaakt,select:{createdAt:true,title:true,status:true,views:true}}),db.socialPost.findMany({where:{publishedAt:bereik},select:{publishedAt:true,platform:true}})]);
      return [meet("Vacatures",f.map(i=>[i.createdAt,labelFor(VACANCY_STATUSES,i.status)])),meet("Nu gepubliceerd",f.filter(i=>i.status==="PUBLISHED").map(i=>[i.createdAt,i.title])),meet("Weergaven",f.map(i=>[i.createdAt,i.title,i.views])),meet("Sociale berichten",s.map(i=>[i.publishedAt,i.platform]))];
    }
    case "cv": {
      const f=await db.cvProfile.findMany({where:aangemaakt,select:{createdAt:true,anonymize:true,sourceFileName:true}});
      return [meet("CV-profielen",f.map(i=>[i.createdAt,i.anonymize?"Anonimiseren aan":"Anonimiseren uit"])),meet("Anonimiseren aan",f.filter(i=>i.anonymize).map(i=>[i.createdAt,"Aan"])),meet("Met bronbestand",f.filter(i=>i.sourceFileName).map(i=>[i.createdAt,"Bron aanwezig"]))];
    }
    case "contracten": {
      const f=await db.contract.findMany({where:{OR:[aangemaakt,{endDate:bereik}]},select:{status:true,createdAt:true,endDate:true}});
      const rij=(i:typeof f[number]):Punt=>[i.createdAt,labelFor(CONTRACT_STATUSES,i.status)];
      return [meet("Aangemaakt",f.map(rij)),meet("Getekend",f.filter(i=>i.status==="SIGNED").map(rij)),meet("Niet getekend",f.filter(i=>i.status!=="SIGNED").map(rij)),meet("Einddatum",f.map(i=>[i.endDate,labelFor(CONTRACT_STATUSES,i.status)]))];
    }
    case "medewerkers": {
      const f=await db.employee.findMany({where:{OR:[{startDate:bereik},{endDate:bereik}]},select:{startDate:true,endDate:true,department:true,hoursPerWeek:true}});
      return [meet("In dienst",f.map(i=>[i.startDate,i.department])),meet("Uit dienst",f.map(i=>[i.endDate,i.department])),meet("Gem. uren / week",f.filter(i=>i.hoursPerWeek!=null).map(i=>[i.startDate,i.department,i.hoursPerWeek!]),"u",true)];
    }
    case "agenda": {
      const [f,t]=await Promise.all([db.calendarEvent.findMany({where:{start:bereik},select:{start:true,status:true,type:true}}),db.task.findMany({where:{OR:[aangemaakt,{doneAt:bereik}]},select:{doneAt:true,createdAt:true,priority:true}})]);
      return [meet("Afspraken",f.filter(i=>i.status!=="CANCELLED").map(i=>[i.start,labelFor(EVENT_TYPES,i.type)])),meet("Afgerond",f.filter(i=>i.status==="DONE").map(i=>[i.start,labelFor(EVENT_TYPES,i.type)])),meet("Nieuwe taken",t.map(i=>[i.createdAt,String(i.priority)])),meet("Taken afgerond",t.map(i=>[i.doneAt,String(i.priority)]))];
    }
    case "evaluaties": {
      const f=await db.evaluation.findMany({where:aangemaakt,select:{type:true,status:true,createdAt:true}});
      const rij=(i:typeof f[number]):Punt=>[i.createdAt,i.type==="VCU"?"VG":"Inlener"];
      return [meet("Formulieren",f.map(rij)),meet("Definitief",f.filter(i=>i.status==="DEFINITIEF").map(rij)),meet("Concept",f.filter(i=>i.status==="CONCEPT").map(rij))];
    }
    case "data": {
      const [f,c]=await Promise.all([db.document.findMany({where:aangemaakt,select:{createdAt:true,category:true}}),db.certificate.findMany({where:{OR:[aangemaakt,{expiryDate:bereik}]},select:{createdAt:true,expiryDate:true,name:true}})]);
      return [meet("Documenten",f.map(i=>[i.createdAt,i.category])),meet("Certificaten",c.map(i=>[i.createdAt,i.name])),meet("Vervaldatum",c.map(i=>[i.expiryDate,i.name]))];
    }
    case "ai": {
      const f=await db.aiUsage.findMany({where:aangemaakt,select:{createdAt:true,provider:true,totalTokens:true,estCostUsd:true}});
      return [meet("Tokens",f.map(i=>[i.createdAt,i.provider,i.totalTokens])),meet("Aanroepen",f.map(i=>[i.createdAt,i.provider])),meet("Kostenraming",f.map(i=>[i.createdAt,i.provider,i.estCostUsd]),"$")];
    }
    case "groei":
    case "audits":return [];
  }
}
