import { db } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { jaarBereik, jaarstand } from "@/lib/evaluatiejaar";
import { auditJaar, type Norm } from "@/lib/auditjaar";
import { plaatsingen } from "../evaluaties/plaatsingen";
import { Bewijs } from "./Bewijs";
import { bronnen } from "./programma";

export type JaarQuery=Promise<{jaar?:string;punt?:string}>;

export async function JaarDossier({norm,query}:{norm?:Norm;query:JaarQuery}) {
  const user=await currentUser();
  if(user?.role!=="ADMIN") return null;
  const nu=Number(new Intl.DateTimeFormat("nl-NL",{year:"numeric",timeZone:"Europe/Amsterdam"}).format(new Date()));
  const sp=await query;
  const jaar=auditJaar(sp.jaar,nu);
  const periode=jaarBereik(jaar);
  const [lijst,evals,verkoop,inkoop,bonnen,contracten,certificaten,kandidaten,vacatures,profielen,afspraken,documenten,accounts,klanten,medewerkers,uren]=await Promise.all([
    plaatsingen(jaar),
    db.evaluation.findMany({where:{year:jaar},select:{id:true,year:true,type:true,consultantId:true,status:true,answersJson:true}}),
    db.invoice.count({where:{issueDate:periode,status:{not:"DRAFT"}}}),
    db.purchaseInvoice.count({where:{issueDate:periode}}),db.expense.count({where:{date:periode}}),
    db.contract.count({where:{startDate:periode}}),db.certificate.count({where:{expiryDate:periode}}),
    db.candidate.count({where:{createdAt:periode}}),db.vacancy.count({where:{createdAt:periode}}),
    db.cvProfile.count({where:{createdAt:periode}}),db.calendarEvent.count({where:{start:periode}}),
    db.document.count({where:{createdAt:periode}}),db.appUser.count({where:{createdAt:periode}}),
    db.client.count({where:{createdAt:periode}}),db.employee.count({where:{startDate:periode}}),
    db.timesheet.count({where:{weekStart:periode}}),
  ]);
  function stand(type:string){
    const klaar=lijst.filter(p=>jaarstand(p,evals,jaar,type)?.status==="DEFINITIEF").length;
    return `${klaar} van ${lijst.length} definitief · ${lijst.length-klaar} open`;
  }
  const cijfers:Record<string,string>={
    "/evaluaties/vcu":stand("VCU"),"/evaluaties/inlener":stand("UITZENDKRACHT"),
    "/plaatsingen":`${lijst.length} actieve of beëindigde plaatsingen in de periode`,
    "/facturatie/verkoop":`${verkoop} verkoopfacturen buiten concept op factuurdatum`,
    "/facturatie/inkoop":`${inkoop} inkoopfacturen op factuurdatum`,"/facturatie/bonnetjes":`${bonnen} bonnetjes op bonddatum`,
    "/facturatie/cijfers":`${uren} urenstaten op weekstart`,"/contracten":`${contracten} contracten gestart`,
    "/certificeringen":`${certificaten} certificaten met vervaldatum in dit jaar`,"/kandidaten/alle":`${kandidaten} kandidaten toegevoegd`,
    "/online/vacatures":`${vacatures} vacatures aangemaakt`,"/cv-opmaak":`${profielen} cv-profielen gemaakt`,
    "/agenda":`${afspraken} agenda-items op startdatum`,"/data":`${documenten} documenten toegevoegd`,
    "/gebruikers/rechten":`${accounts} accounts aangemaakt`,"/klanten":`${klanten} klanten toegevoegd`,
    "/medewerkers":`${medewerkers} medewerkers gestart`,"/dashboard/rapportage":`${lijst.length} plaatsingen · ${uren} urenstaten`,
  };
  return <section className="space-y-5" aria-label="Jaarcontrole">
    <Bewijs key={`${user.id}-${jaar}-${norm}-${sp.punt}`} norm={norm} jaar={jaar} nu={nu} start={sp.punt} cijfers={cijfers}/>
    <details className="text-sm text-ink-600"><summary className="cursor-pointer font-medium">Bronnen en reikwijdte · stand 15 december 2026</summary>
      <p className="my-2">Q4S-werkprogramma, geen verklaring van naleving. Controleer per audit de normeditie, toepasselijke cao, referentieperiode, vestigingen en opvraagbrief. Een steekproef kan meerdere jaren betreffen. Ritmes zijn interne controlemomenten tenzij de bron anders bepaalt.</p>
      {(norm?bronnen[norm]:Object.values(bronnen).flat()).map(([label,url])=><a key={url} className="mr-4 inline-block underline" href={url} target="_blank" rel="noreferrer">{label}</a>)}
    </details>
  </section>;
}
