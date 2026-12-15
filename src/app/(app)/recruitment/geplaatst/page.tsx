import { notFound, redirect } from "next/navigation";
import { canAccessPath } from "@/components/nav";
import { PageHeader } from "@/components/ui/page-header";
import { currentUser } from "@/lib/session";
import { db } from "@/lib/db";
import { werkperiode, recruiterUren, type RecruiterRij } from "@/lib/recruiter-uren";
import { formatDate } from "@/lib/utils";
import { ymd } from "@/lib/week-nav";
import { weekKeyVanDatum } from "@/lib/wizard-weeknav";
import { recruiterVoor } from "@/lib/recruiter-toegang";
import { Filters } from "./Filters";
import { Plaatsingen, VrijePlaatsingen } from "./Plaatsingen";

export const metadata = { title: "Geplaatst · Recruitment" };
export const dynamic = "force-dynamic";

export default async function Geplaatst({ searchParams }: {
  searchParams: Promise<{maand?:string; jaar?:string; periode?:string; medewerker?:string}>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!canAccessPath("/recruitment/geplaatst", user)) notFound();
  const sp = await searchParams;
  const admin = user.role === "ADMIN";
  const now = new Date();
  const oud = typeof sp.maand === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(sp.maand) ? sp.maand : undefined;
  const {gte,lt,label,code} = werkperiode(sp.jaar ?? oud?.slice(0,4),sp.periode ?? oud?.slice(5),now);
  const datum = { gte, lt };
  const opties = admin ? await db.employee.findMany({
    where: {active:true}, select:{id:true,firstName:true,lastName:true}, orderBy:{firstName:"asc"},
  }) : [];
  const gekozen = opties.find(m => m.id === sp.medewerker);
  const recruiterId = await recruiterVoor(user,gekozen?.id);
  const vrij = recruiterId ? await db.placement.findMany({
    where: {recruiterId:null,recruiterBonusPct:null,status:{in:["ACTIVE","INCOMPLETE","ENDED"]},
      startDate:{lt},OR:[{endDate:null},{endDate:{gte}}]},
    select:{id:true,title:true,startDate:true,consultant:{select:{firstName:true,lastName:true}},client:{select:{companyName:true}}},
    orderBy:{startDate:"desc"},
  }) : [];
  const plaatsingen = recruiterId ? await db.placement.findMany({
    where:{ recruiterId, OR:[
      { startDate:{lt}, OR:[{endDate:null},{endDate:{gte}}],status:{in:["ACTIVE","ENDED","INCOMPLETE"]} },
      { timesheets:{some:{entries:{some:{date:datum}}}} },
    ]},
    orderBy:{startDate:"desc"},
    select:{id:true,title:true,status:true,startDate:true,endDate:true,recruiterBonusPct:true,
      consultant:{select:{firstName:true,lastName:true,employmentType:true}}, client:{select:{companyName:true}},
      timesheets:{where:{entries:{some:{date:datum}}},orderBy:{weekStart:"asc"},select:{
        weekStart:true,status:true,entries:{where:{date:datum},select:{hours:true}},
        invoiceLine:{select:{invoice:{select:{status:true}}}},
      }},
    },
  }) : [];
  const rows: RecruiterRij[] = plaatsingen.map(p => ({
    id:p.id,naam:`${p.consultant.firstName} ${p.consultant.lastName}`,klant:p.client?.companyName || "Geen opdrachtgever",
    functie:p.title,aandeel:p.recruiterBonusPct,actief:p.status === "ACTIVE",zzp:p.consultant.employmentType === "ZZP",
    start:formatDate(p.startDate),einde:p.endDate ? formatDate(p.endDate) : null,uren:recruiterUren(p.timesheets),
    weken:p.timesheets.map(t=>({week:weekKeyVanDatum(ymd(t.weekStart)) ?? ymd(t.weekStart),uren:recruiterUren([t])})),
  }));
  return <div className="space-y-5">
    <PageHeader title={gekozen ? `Plaatsingen van ${gekozen.firstName} ${gekozen.lastName}` : "Mijn plaatsingen"}
      actions={recruiterId && <VrijePlaatsingen key={`${recruiterId}-${label}`} recruiterId={recruiterId} naam={gekozen ? `${gekozen.firstName} ${gekozen.lastName}` : user.name}
          opties={vrij.map(p=>({id:p.id,naam:`${p.consultant.firstName} ${p.consultant.lastName}`,
            klant:p.client?.companyName || "Geen klant",functie:p.title,start:formatDate(p.startDate)}))}/>}
    />
    <Filters key={`${code}-${gte.getFullYear()}-${recruiterId}`} jaar={gte.getFullYear()} periode={code}
      medewerkers={admin ? opties : undefined} gekozen={gekozen?.id} huidig={now.getFullYear()}/>
    {!recruiterId ? <p className="rounded-lg border border-ink-200 p-5 text-sm">{admin ? "Kies hierboven een medewerker om de gekoppelde plaatsingen te bekijken." : "Je account is niet eenduidig gekoppeld. Laat een beheerder je e-mailadres op de actieve medewerkerskaart controleren."}</p> :
      <Plaatsingen key={`${label}-${recruiterId}`} rows={rows} beheerId={recruiterId} maand={label}/>}
  </div>;
}
