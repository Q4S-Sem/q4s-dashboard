import {notFound,redirect} from "next/navigation";
import {currentUser} from "@/lib/session";
import {canAccessPath} from "@/components/nav";
import {onderwerpen,venster,type Keuze} from "@/lib/analyse";
import {dashboardComposition} from "@/lib/dashboard-analytics";
import {formatCurrency} from "@/lib/utils";
import {cijfers} from "./cijfers";
import {Verkenner} from "./Verkenner";

export type Query=Promise<Keuze & {meting?:string}>;
export async function Analyse({slug,query}:{slug?:string;query:Query}) {
  const user=await currentUser();
  if(!user) redirect("/login");
  const id=onderwerpen.find(k=>k===slug);
  if((slug && !id) || !canAccessPath(id?`/dashboard/${id}`:"/dashboard",user)) notFound();
  const nu=new Date();
  const sp=await query;
  const p=venster(sp,nu);
  const opties=onderwerpen.filter(k=>canAccessPath(`/dashboard/${k}`,user));
  const selectie=id?[id]:opties.filter(k=>k!=="audits");
  const [rapporten,extra]=await Promise.all([
    Promise.all(selectie.map(async k=>{
      const metingen=await cijfers(k,p);
      return {id:k,metingen:id?metingen:metingen.map(m=>({...m,groepen:[]}))};
    })),
    !id && user.role==="ADMIN" && p.gte<p.tot?dashboardComposition({start:p.gte,end:p.tot},nu):null,
  ]);
  const datum=(d:Date)=>d.toLocaleDateString("nl-NL",{day:"numeric",month:"short",year:"numeric"});
  const periode=(a:Date,b:Date)=>`${datum(a)} – ${datum(new Date(b.getTime()-1))}`;
  return <div className="space-y-7">
    <Verkenner start={id && sp.meting && /^\d$/.test(sp.meting) && rapporten[0].metingen[+sp.meting]?+sp.meting:0} key={`${id}-${p.jaar}-${p.code}-${sp.meting}`} id={id} opties={opties} overzicht={canAccessPath("/dashboard",user)} rapporten={rapporten} jaar={p.jaar} nu={nu.getFullYear()} maand={nu.getMonth()+1} code={p.code} tijd={p.tot<=p.gte?"":periode(p.gte,p.tot)} vorige={periode(p.vorige,p.vorigeTot)}/>
    {extra && <section className="space-y-3 border-t border-ink-200 pt-5">
      <h2 className="text-lg font-semibold">Verdieping</h2>
      <div className="grid items-start gap-x-8 md:grid-cols-2 xl:grid-cols-3">
      {[
        ["Bezetting vandaag",extra.utilization,false],
        ["Actieve plaatsingen vandaag",extra.plaatsingenPerDienstverband,false],
        ["Open saldi vandaag · incl. btw",extra.invoiceAging.map(x=>({name:x.label,value:x.amount})),true],
        ["Omzet per discipline · periode",extra.omzetPerDiscipline,true],
        ["Omzet per dienstverband · periode",extra.omzetPerDienstverband,true],
        ["Declaraties · periode",extra.declaratiesPerCategorie,true],
        ["Beschikbaarheid vandaag",extra.talentpoolBeschikbaarheid,false],
        ["Open verkoopkansen vandaag",extra.pipelineWaarde,true],
        ["Inkoop per status vandaag",extra.ontvangenStatus,true],
      ].map(([label,rows,geld])=>{
        const items=rows as {name:string;value:number}[];
        return <details key={String(label)} className="border-b border-ink-100 py-3 text-sm"><summary className="cursor-pointer font-medium">{String(label)}</summary>
          {!items.length && <p className="py-3 text-ink-500">Geen gegevens</p>}
          {items.map((r,i)=><div key={i} className="mt-3 flex justify-between gap-3"><span>{r.name}</span><b className="tabular-nums">{geld?formatCurrency(r.value):r.value}</b></div>)}
        </details>;
      })}
      </div>
      <p className="text-sm text-ink-600">Komende 30 dagen: {extra.aflopendePlaatsingen30} aflopende plaatsingen en {extra.verlopendeCertificaten30} verlopende certificaten. Gemiddelde betaaltermijn in de gekozen periode: {extra.dso==null?"—":`${extra.dso} dagen`}.</p>
    </section>}
  </div>;
}
