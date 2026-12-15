import { z } from "zod";
import { currentUser } from "@/lib/session";
import { askAssistant } from "@/lib/assistant";
import { zonderAiUsageLog } from "@/lib/ai-usage-scope";

const input = z.strictObject({
  question: z.string().trim().min(1).max(4000),
  ai: z.boolean(),
  history: z.array(z.strictObject({role:z.enum(["user","assistant"]),text:z.string().max(4000)})).max(8),
});

export async function POST(request:Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin || request.headers.get("content-type") !== "application/json") return new Response(null,{status:403});
  const user=await currentUser();
  if (!user) return new Response(null,{status:401});
  const parsed=input.safeParse(await request.json().catch(()=>null));
  if (!parsed.success) return new Response(null,{status:400});
  const {question,ai,history}=parsed.data;
  const reply=await zonderAiUsageLog(()=>askAssistant(question,user,ai,history));
  return Response.json(reply,{headers:{"Cache-Control":"private, no-store"}});
}
