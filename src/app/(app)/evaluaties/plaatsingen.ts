import {db} from "@/lib/db";
import {formatDate} from "@/lib/utils";
import {jaarBereik} from "@/lib/evaluatiejaar";

export async function plaatsingen(year:number,consultantId?:string) {
  const {gte,lt}=jaarBereik(year);
  const rows=await db.placement.findMany({
    where:{consultantId,status:{in:["ACTIVE","ENDED"]},startDate:{lt},OR:[{endDate:null},{endDate:{gte}}]},
    orderBy:[{status:"asc"},{startDate:"desc"}],
    select:{id:true,consultantId:true,startDate:true,endDate:true,title:true,workLocation:true,
      consultant:{select:{firstName:true,lastName:true}},client:{select:{companyName:true,address:true,postalCode:true,city:true}}},
  });
  return rows.map(p=>({id:p.id,consultantId:p.consultantId,naam:`${p.consultant.firstName} ${p.consultant.lastName}`,
    department:"",reference:"",clientName:p.client?.companyName ?? "",functionTitle:p.title,workLocation:p.workLocation ?? "",
    periodText:`${formatDate(p.startDate)} – ${p.endDate ? formatDate(p.endDate) : "lopend"}`,
    clientAddress:[p.client?.address,[p.client?.postalCode,p.client?.city].filter(Boolean).join(" ")].filter(Boolean).join(", "),
  }));
}
export type Opdracht=Awaited<ReturnType<typeof plaatsingen>>[number];
