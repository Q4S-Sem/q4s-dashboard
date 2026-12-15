import { canAccessPath } from "@/components/nav";
import { recruiterVoor } from "@/lib/recruiter-toegang";
import { aandeelUpdate } from "@/lib/recruiter-uren";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { currentUser } from "@/lib/session";
import { db } from "@/lib/db";
import { RECRUITER_BONUS_PCTS } from "@/lib/domain";

const wijziging = z.strictObject({
  id: z.string().min(1).max(128),
  recruiterId: z.string().min(1).max(128),
  koppelen: z.boolean().default(false),
  vorig: z.number().int().nullable(),
  aandeel: z.literal(RECRUITER_BONUS_PCTS),
});

export async function POST(request: Request) {
  const user = await currentUser();
  if (request.headers.get("origin") !== new URL(request.url).origin ||
      request.headers.get("content-type") !== "application/json" ||
      !user || !canAccessPath("/recruitment/geplaatst", user)) return new Response(null, {status:403});
  const parsed = wijziging.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, {status:400});
  const {id, vorig, aandeel, koppelen} = parsed.data;
  const recruiterId = await recruiterVoor(user,parsed.data.recruiterId);
  if (!recruiterId) return new Response(null,{status:403});
  const update = aandeelUpdate(id,recruiterId,vorig,aandeel,koppelen);
  const result = await db.placement.updateMany({
    ...update, where: {...update.where, ...(koppelen ? {status:{in:["ACTIVE","ENDED","INCOMPLETE"]}} : {})},
  });
  if (result.count !== 1) return new Response(null, {status:409});
  revalidatePath("/recruitment/geplaatst");
  revalidatePath(`/medewerkers/${recruiterId}/bonus`);
  return new Response(null, {status:204});
}
