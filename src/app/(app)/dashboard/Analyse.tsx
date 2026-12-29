import {notFound,redirect} from "next/navigation";
import {currentUser} from "@/lib/session";
import {canAccessPath} from "@/components/nav";
import {groepVan,onderwerpen,venster,type Keuze} from "@/lib/analyse";
import {cijfers} from "./cijfers";
import {Groei} from "./Groei";
import {Verkenner} from "./Verkenner";

export type Query=Promise<Keuze>;
export async function Analyse({slug,query}:{slug:string;query:Query}) {
  const user=await currentUser();
  if(!user) redirect("/login");
  const id=onderwerpen.find(k=>k===slug);
  if(!id || !canAccessPath(`/dashboard/${id}`,user)) notFound();
  if(id==="groei") return <Groei/>;
  const nu=new Date();
  const p=venster(await query,nu);
  const tabs=groepVan(id).ids.filter(k=>canAccessPath(`/dashboard/${k}`,user));
  const datum=(d:Date)=>d.toLocaleDateString("nl-NL",{day:"numeric",month:"short",year:"numeric"});
  const periode=(a:Date,b:Date)=>`${datum(a)} – ${datum(new Date(b.getTime()-1))}`;
  return <Verkenner key={`${id}-${p.jaar}-${p.code}`} id={id} tabs={tabs} metingen={await cijfers(id,p)} jaar={p.jaar} nu={nu.getFullYear()} maand={nu.getMonth()+1} code={p.code} tijd={p.tot<=p.gte?"":periode(p.gte,p.tot)} vorige={periode(p.vorige,p.vorigeTot)}/>;
}
