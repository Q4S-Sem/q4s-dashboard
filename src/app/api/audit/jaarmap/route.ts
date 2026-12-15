import { join } from "node:path";
import { z } from "zod";
import { strToU8,zipSync } from "fflate";
import { currentUser,authRequired } from "@/lib/session";
import { auditToegang,scanAudit } from "@/lib/audit-lokaal";
import { programma } from "@/app/(app)/audits/programma";

const input=z.strictObject({jaar:z.number().int().min(2000).max(2099),norm:z.enum(["ISO","NEN","VCU"]),
  actie:z.strictObject({id:z.string().max(64),code:z.string().regex(/^[a-f0-9]{64}$/),akkoord:z.boolean()}).optional(),
  selectie:z.array(z.string().max(140)).min(1).max(500).optional()});
const headers={"Cache-Control":"private, no-store"};
export async function POST(req:Request) {
  const user=await currentUser();
  if(!user || !auditToegang(req.headers.get("host"),req.headers.get("origin"),authRequired(),user.role) ||
    process.platform!=="win32" || !process.env.LOCALAPPDATA || req.headers.get("content-type")!=="application/json") return new Response(null,{status:403});
  const data=input.safeParse(await req.json().catch(()=>null));
  if(!data.success) return new Response(null,{status:400});
  const {jaar,norm,actie,selectie}=data.data;
  if(actie && (selectie || !programma[norm].some(([id])=>id===actie.id))) return new Response(null,{status:400});
  try {
    const {rows,files,base}=await scanAudit(join(process.env.LOCALAPPDATA,"Q4S-Audit"),jaar,norm,selectie,actie && {...actie,user:user.id});
    if(!selectie) return Response.json({rows,base},{headers});
    files["Inhoud.txt"]=strToU8(`Q4S · ${norm} ${jaar} · gecontroleerde selectie, geen verklaring van naleving\n${new Date().toISOString()}\n`+Object.keys(files).join("\n"));
    return new Response(new Uint8Array(zipSync(files,{level:0})),{headers:{...headers,"Content-Type":"application/zip","Content-Disposition":`attachment; filename="Q4S-${norm}-${jaar}.zip"`}});
  } catch {return new Response(null,{status:409,headers});}
}
