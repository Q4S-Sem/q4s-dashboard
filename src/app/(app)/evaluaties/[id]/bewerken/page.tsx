import { currentUser } from "@/lib/session";
import { canAccessPath } from "@/components/nav";
import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { parseJsonMap } from "@/lib/evaluation-forms";
import { getEvalSuggestions } from "@/lib/evaluation-suggestions";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { EvaluationForm } from "../../EvaluationForm";
import { plaatsingen } from "../../plaatsingen";

export const metadata = { title: "Evaluatie bewerken" };

function toInput(d: Date | null): string {
  if (!d) return "";
  const x = new Date(d);
  const m = String(x.getMonth() + 1).padStart(2, "0");
  const day = String(x.getDate()).padStart(2, "0");
  return `${x.getFullYear()}-${m}-${day}`;
}

export default async function EvaluatieBewerkenPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ev=await db.evaluation.findUnique({where:{id}});
  const user=await currentUser();
  if (!ev || !user || !canAccessPath(ev.type==="VCU" ? "/evaluaties/vcu" : "/evaluaties/inlener",user)) notFound();
  const [opties,suggestions]=await Promise.all([plaatsingen(ev.year,ev.consultantId),getEvalSuggestions()]);
  const rawScores = parseJsonMap(ev.scoresJson);
  const scores: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawScores)) {
    const n = Number(v);
    if (Number.isFinite(n)) scores[k] = n;
  }
  const rawAnswers = parseJsonMap(ev.answersJson);
  const answers: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawAnswers)) answers[k] = String(v);

  return (
    <div className="space-y-6">
      <BackLink href={`/evaluaties/${id}`}>
        Terug naar evaluatie
      </BackLink>
      <PageHeader title="Evaluatie bewerken" />
      <EvaluationForm opties={opties} version={ev.updatedAt.toISOString()}
            suggestions={suggestions}
            defaults={{ year: ev.year, quarter: ev.quarter }}
            cancelHref={`/evaluaties/${id}`}
            evaluation={{
              id: ev.id,
              consultantId: ev.consultantId,
              type: ev.type,
              status: ev.status,
              year: ev.year,
              quarter: ev.quarter,
              evaluationDate: toInput(ev.evaluationDate),
              clientName: ev.clientName ?? "",
              clientAddress: ev.clientAddress ?? "",
              department: ev.department ?? "",
              reference: ev.reference ?? "",
              functionTitle: ev.functionTitle ?? "",
              workLocation: ev.workLocation ?? "",
              periodText: ev.periodText ?? "",
              evaluatorName: ev.evaluatorName ?? "",
              scores,
              answers,
            }}
          />

    </div>
  );
}
