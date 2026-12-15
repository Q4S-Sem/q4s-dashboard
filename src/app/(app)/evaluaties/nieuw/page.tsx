import { currentUser } from "@/lib/session";
import { canAccessPath } from "@/components/nav";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { quarterOf } from "@/lib/evaluaties";
import { getEvalSuggestions } from "@/lib/evaluation-suggestions";
import { PageHeader } from "@/components/ui/page-header";
import { EvaluationForm } from "../EvaluationForm";
import { plaatsingen } from "../plaatsingen";
export const metadata = { title: "Nieuwe evaluatie" };
export const dynamic = "force-dynamic";
export default async function NieuwEvaluatiePage({searchParams}:{searchParams:Promise<{year?:string;type?:string;placementId?:string}>}) {
  const sp=await searchParams;
  const now=new Date();
  const year=sp.year && /^20\d{2}$/.test(sp.year) ? Number(sp.year) : now.getFullYear();
  const user=await currentUser();
  if (!user) notFound();
  const vg=canAccessPath("/evaluaties/vcu",user);
  const inlener=canAccessPath("/evaluaties/inlener",user);
  if (!vg && !inlener) notFound();
  const type=!vg ? "UITZENDKRACHT" : !inlener ? "VCU" : sp.type==="UITZENDKRACHT" || sp.type==="VCU" ? sp.type : undefined;
  const href=`/evaluaties/${type==="UITZENDKRACHT" ? "inlener" : "vcu"}?year=${year}`;
  const [opties,suggestions]=await Promise.all([plaatsingen(year),getEvalSuggestions()]);
  return <div className="space-y-5"><BackLink href={href}>Jaaroverzicht</BackLink>
    <PageHeader title={`Nieuwe evaluatie · ${year}`} description="Kies de opdracht. De gegevens van de medewerker en de inlener staan dan al klaar."/>
    {sp.placementId && !opties.some(p=>p.id===sp.placementId) && <p role="alert">Deze plaatsing is niet beschikbaar in {year}. Controleer het jaar.</p>}
    <EvaluationForm key={year} opties={opties} suggestions={suggestions} defaults={{year,quarter:quarterOf(now),type,placementId:sp.placementId}} cancelHref={href}/>
  </div>;
}
