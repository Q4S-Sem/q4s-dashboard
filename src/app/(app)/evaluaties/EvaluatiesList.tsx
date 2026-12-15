import { plaatsingen } from "./plaatsingen";
import { jaarstand } from "@/lib/evaluatiejaar";
import { Jaarlijst } from "./Jaarlijst";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { db } from "@/lib/db";
import { averageOfScores, parseJsonMap } from "@/lib/evaluation-forms";
import type { EvaluatieRij } from "@/lib/evaluaties-lijst";
import { EvaluatiesTable } from "./EvaluatiesTable";

type SP = { year?: string; quarter?: string; opgeslagen?: string };

/**
 * Het evaluatie-overzicht van één formuliersoort (VG of inlener). Elke soort
 * heeft z'n eigen pagina, dus geen soort-schakelaar — alleen jaar + kwartaal,
 * en die filteren nu in de lijst zelf (?year=/?quarter= blijven de beginstand).
 */
export async function EvaluatiesList({
  type,
  title,
  description,
  sp,
}: {
  type: string;
  title: string;
  description: string;
  sp: SP;
}) {
  const bewaard = sp.opgeslagen?.trim() || null;

  const year=sp.year && /^20\d{2}$/.test(sp.year) ? Number(sp.year) : new Date().getFullYear();
  const opdrachten=await plaatsingen(year);
  const evals = await db.evaluation.findMany({
    where: { type },
    orderBy: [{ year: "desc" }, { quarter: "desc" }, { evaluationDate: "desc" }],
    select: {
      type:true,consultantId:true,answersJson:true,id: true, year: true, quarter: true, status: true, clientName: true, functionTitle: true,
      workLocation: true, periodText: true, evaluatorName: true, evaluationDate: true,
      scoresJson: true, updatedAt: true,
      consultant: { select: { firstName: true, lastName: true } },
    },
  });

  const annual=evals.filter(r=>r.year===year);
  const rows=opdrachten.map(p=>{
    const ev=jaarstand(p,annual,year,type);
    const klaar=ev?.status==="DEFINITIEF";
    return {id:p.id,naam:p.naam,functie:p.functionTitle,klant:p.clientName,periode:p.periodText,
      status: klaar ? "Definitief" : ev ? "Concept" : "Open",
      href:ev ? `/evaluaties/${ev.id}${klaar ? "" : "/bewerken"}` : `/evaluaties/nieuw?type=${type}&year=${year}&placementId=${p.id}`};
  }).sort((a,b)=>Number(a.status==="Definitief")-Number(b.status==="Definitief") || a.naam.localeCompare(b.naam,"nl"));
  const los=annual.filter(r=>!parseJsonMap(r.answersJson)._placementId).length;
  const rijen: EvaluatieRij[] = evals.map((e) => ({
    id: e.id,
    naam: `${e.consultant.firstName} ${e.consultant.lastName}`.trim(),
    inlener: e.clientName,
    functie: e.functionTitle,
    werkplek: e.workLocation,
    periode: e.periodText,
    jaar: e.year,
    kwartaal: e.quarter,
    status: e.status,
    gemiddelde: averageOfScores(parseJsonMap(e.scoresJson)),
    evaluator: e.evaluatorName,
    datum: e.evaluationDate?.toISOString() ?? null,
    bijgewerkt: e.updatedAt.toISOString(),
  }));

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      {/* Na opslaan land je hier, niet op het detailscherm. Deze regel bevestigt
          dat het gelukt is en houdt dat scherm één klik weg. */}
      {bewaard && (
        <p className="mx-6 mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> Evaluatie opgeslagen.
          <Link href={`/evaluaties/${bewaard}`} className="font-medium underline">
            Openen
          </Link>
          <span className="text-emerald-700/70">of</span>
          <Link href={`/evaluaties/${bewaard}/print`} className="font-medium underline">
            printen / PDF
          </Link>
        </p>
      )}
      <Jaarlijst key={year} rows={rows} year={year} title={title} type={type} los={los}/>
      <details open={!!sp.quarter || los>0}>
      <summary className="cursor-pointer border-y border-ink-200 bg-ink-50 px-6 py-4 text-sm font-semibold">Archief · alle formulieren, kwartalen en sjablonen</summary>
      <EvaluatiesTable
        rijen={rijen}
        titel={title}
        omschrijving={description}
        nieuwHref={`/evaluaties/nieuw?type=${type}`}
        sjabloonHref={`/evaluaties/sjabloon/${type.toLowerCase()}`}
        beginJaar={String(year)}
        beginKwartaal={sp.quarter?.trim() ?? ""}
      />
      </details>
    </div>
  );
}
