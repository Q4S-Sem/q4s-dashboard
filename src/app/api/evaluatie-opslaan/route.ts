import { z } from "zod";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { canAccessPath } from "@/components/nav";
import { parseForm } from "@/lib/form";
import { criterionKeys, getFormDef, parseJsonMap } from "@/lib/evaluation-forms";
import { jaarBereik } from "@/lib/evaluatiejaar";
import { EVALUATION_TYPE_VALUES, EVALUATION_STATUS_VALUES } from "@/lib/domain";
import { revalidatePath } from "next/cache";

const EvaluationSchema = z.object({
  type: z.enum(EVALUATION_TYPE_VALUES),
  status: z.enum(EVALUATION_STATUS_VALUES),
  year: z.coerce.number().int().min(2000).max(2100),
  quarter: z.coerce.number().int().min(1).max(4),
  evaluationDate: z.coerce.date().optional(),
  clientName: z.string().optional(),
  clientAddress: z.string().optional(),
  department: z.string().optional(),
  reference: z.string().optional(),
  functionTitle: z.string().optional(),
  workLocation: z.string().optional(),
  periodText: z.string().optional(),
  evaluatorName: z.string().optional(),
});

type EvaluationInput = z.infer<typeof EvaluationSchema>;

/**
 * Map the parsed form to Prisma data. Scores (`s_<key>` radios, 1..4) and answers
 * (`a_<key>` — ja/nee, vrije tekst, toelichtingen) are template-driven, so they
 * are collected dynamically from the FormData and stored as JSON.
 */
function toData(d: EvaluationInput, formData: FormData) {
  const scores: Record<string, number> = {};
  const answers: Record<string, string> = Object.create(null);
  for (const [k, v] of formData.entries()) {
    if (typeof v !== "string") continue;
    if (k.startsWith("s_")) {
      const n = Number(v);
      if (Number.isInteger(n) && n >= 1 && n <= 4) scores[k.slice(2)] = n;
    } else if (k.startsWith("a_")) {
      const val = v.trim();
      if (val && !k.startsWith("a__")) answers[k.slice(2)] = val;
    }
  }
  return {
    type: d.type,
    status: d.status,
    year: d.year,
    quarter: d.quarter,
    evaluationDate: d.evaluationDate ?? null,
    clientName: d.clientName ?? null,
    clientAddress: d.clientAddress ?? null,
    department: d.department ?? null,
    reference: d.reference ?? null,
    functionTitle: d.functionTitle ?? null,
    workLocation: d.workLocation ?? null,
    periodText: d.periodText ?? null,
    evaluatorName: d.evaluatorName ?? null,
    scoresJson: Object.keys(scores).length ? JSON.stringify(scores) : null,
    answersJson: Object.keys(answers).length ? JSON.stringify(answers) : null,
  };
}

function fout(error:string,status=400) {return Response.json({error},{status});}
export async function POST(req:Request) {
  if (req.headers.get("origin") !== new URL(req.url).origin) return fout("Ongeldige herkomst.",403);
  const user=await currentUser();
  if (!user) return fout("Log opnieuw in.",403);
  const form=await req.formData().catch(()=>null);
  if (!form) return fout("Ongeldig formulier.");
  const parsed=parseForm(EvaluationSchema,form);
  if (!parsed.success) return fout("Controleer jaar, kwartaal, datum en status.");
  const data=toData(parsed.data,form);
  const def=getFormDef(data.type);
  if (def.type!==data.type || !canAccessPath(def.listPath,user)) return fout("Geen toegang tot dit formulier.",403);
  const id=String(form.get("id") || "");
  const placementId=String(form.get("placementId") || "");
  if (!placementId) return fout("Kies eerst een plaatsing.");
  const {gte,lt}=jaarBereik(data.year);
  const p=await db.placement.findFirst({where:{id:placementId,status:{in:["ACTIVE","ENDED"]},startDate:{lt},OR:[{endDate:null},{endDate:{gte}}]},select:{consultantId:true,clientId:true,client:{select:{companyName:true}}}});
  if (!p) return fout("Deze plaatsing valt niet in het gekozen jaar.");
  const scores=parseJsonMap(data.scoresJson);
  if (data.evaluationDate && data.evaluationDate.getUTCFullYear()!==data.year) return fout("Datum en evaluatiejaar komen niet overeen.");
  if (data.status==="DEFINITIEF" && (!data.evaluationDate || !data.evaluatorName || criterionKeys(def).some(k=>!scores[k]))) return fout("Vul datum, beoordelaar en alle scores in of bewaar als concept.");
  const values={...data,clientName:p.client?.companyName ?? data.clientName,clientId:p.clientId,consultantId:p.consultantId,
    answersJson:JSON.stringify({...parseJsonMap(data.answersJson),_placementId:placementId})};
  let saved=id;
  if (id) {
    const old=await db.evaluation.findUnique({where:{id}});
    if (!old || old.type!==data.type || old.consultantId!==p.consultantId || old.updatedAt.toISOString()!==form.get("version")) return fout("Evaluatie gewijzigd of andere medewerker. Controleer het dossier.",409);
    const link=parseJsonMap(old.answersJson)._placementId;
    if ((link && link!==placementId) || old.year!==data.year) return fout("Gebruik voor een ander jaar of een andere opdracht een nieuwe evaluatie.");
    const result=await db.evaluation.updateMany({where:{id,updatedAt:old.updatedAt},data:values});
    if (!result.count) return fout("Iemand heeft de evaluatie gewijzigd. Ververs eerst.",409);
  } else {
    saved=(await db.evaluation.create({data:values,select:{id:true}})).id;
  }
  revalidatePath("/evaluaties","layout");
  return Response.json({href:`${def.listPath}?year=${data.year}&opgeslagen=${saved}`});
}
