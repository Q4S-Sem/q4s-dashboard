import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft, Pencil, Check, Download, Archive, CheckCircle2, Printer, MoreHorizontal, Star, User,
  CalendarDays, Building2, Briefcase, MapPin, Clock, ClipboardCheck,
} from "lucide-react";
import { db } from "@/lib/db";
import { formatDate, cn } from "@/lib/utils";
import { SCORE_SOLID } from "@/lib/evaluaties";
import { getFormDef, parseJsonMap, averageOfScores, type HeaderKey } from "@/lib/evaluation-forms";
import { EVALUATION_TYPES, EVAL_SCORES, labelFor } from "@/lib/domain";
import { scorePil, statusPil } from "@/lib/evaluaties-lijst";
import { Initiaal, Pil, Eigenschap, Sectie, SECTIE_TABEL, SECTIE_TH, SECTIE_TD } from "@/components/ui/lijst";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { deleteEvaluation, archiveEvaluationToDossier } from "../actions";

export const metadata = { title: "Evaluatie" };

const RAILKOP = "mb-1.5 flex items-center text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase";

/**
 * Eén ingevulde evaluatie in dossier-opzet: kop met de medewerker, de score en
 * de status, links het ingevulde formulier per blok, rechts een rail met de
 * kopgegevens van het formulier (inlener, functie, werkplek, evaluator).
 */
export default async function EvaluatieDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { id } = await params;
  const { saved } = await searchParams;
  const e = await db.evaluation.findUnique({
    where: { id },
    include: { consultant: { select: { id: true, firstName: true, lastName: true } } },
  });
  if (!e) notFound();

  const naam = `${e.consultant.firstName} ${e.consultant.lastName}`.trim();
  const def = getFormDef(e.type);
  const scores = parseJsonMap(e.scoresJson);
  const answers = parseJsonMap(e.answersJson);
  const gemiddelde = averageOfScores(scores);
  const score = scorePil(gemiddelde);
  const st = statusPil(e.status);
  const headerVal: Record<HeaderKey, string | null> = {
    clientName: e.clientName,
    clientAddress: e.clientAddress,
    department: e.department,
    reference: e.reference,
    functionTitle: e.functionTitle,
    workLocation: e.workLocation,
    periodText: e.periodText,
  };
  const str = (k: string) => String(answers[k] ?? "").trim();
  // Terug naar de lijst van dezelfde formuliersoort.
  const lijstHref = e.type === "VCU" ? "/evaluaties/vcu" : "/evaluaties/inlener";

  const RAIL_ICOON: Record<HeaderKey, React.ReactNode> = {
    clientName: <Building2 />,
    clientAddress: <MapPin />,
    department: <Briefcase />,
    reference: <ClipboardCheck />,
    functionTitle: <Briefcase />,
    workLocation: <MapPin />,
    periodText: <Clock />,
  };

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <div className="grid min-h-[calc(100vh-70px)] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {/* Kop */}
          <div className="border-b border-ink-100 px-6 pt-5 lg:px-7">
            <Link href={lijstHref} className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-ink-900">
              <ArrowLeft className="h-3.5 w-3.5" /> Evaluaties
            </Link>
            <div className="flex flex-wrap items-center gap-3.5">
              <Initiaal naam={naam} groot />
              <div className="min-w-0">
                <h1 className="truncate text-[22px] font-bold tracking-[-0.025em] text-ink-900">
                  {naam} <span className="font-semibold text-ink-300">Q{e.quarter} · {e.year}</span>
                </h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-ink-500 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-ink-400">
                  <span className="flex items-center gap-1.5">
                    <ClipboardCheck />{labelFor(EVALUATION_TYPES, e.type)}
                  </span>
                  {e.clientName && <span className="flex items-center gap-1.5"><Building2 />{e.clientName}</span>}
                  <Pil toon={score.toon}>{score.label}</Pil>
                  <Pil toon={st.toon}>{st.label}</Pil>
                </div>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <Link href={`/evaluaties/${e.id}/print`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  <Printer className="h-4 w-4" /> Printen
                </Link>
                <a
                  href={`/evaluaties/${e.id}/pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <Download className="h-4 w-4" /> PDF
                </a>
                <form action={archiveEvaluationToDossier}>
                  <input type="hidden" name="id" value={e.id} />
                  <SubmitButton size="sm" pendingLabel="Opslaan…">
                    <Archive className="h-4 w-4" /> Bewaar in dossier
                  </SubmitButton>
                </form>
                <details className="relative">
                  <summary
                    aria-label="Meer acties"
                    className={buttonVariants({ variant: "outline", size: "sm", className: "w-8 list-none px-0 [&::-webkit-details-marker]:hidden" })}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </summary>
                  <div className="absolute right-0 z-30 mt-1.5 w-52 rounded-xl border border-ink-200 bg-white p-1 shadow-[0_12px_32px_rgb(16_24_40/0.14)]">
                    <Link href={`/evaluaties/${e.id}/bewerken`} className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] font-medium text-ink-700 hover:bg-canvas">
                      <Pencil className="h-4 w-4 text-ink-400" /> Evaluatie bewerken
                    </Link>
                    <Link href={`/werknemers/${e.consultant.id}`} className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] font-medium text-ink-700 hover:bg-canvas">
                      <User className="h-4 w-4 text-ink-400" /> Dossier medewerker
                    </Link>
                    <ConfirmSubmit action={deleteEvaluation} id={e.id} message="Deze evaluatie verwijderen?">
                      Verwijderen
                    </ConfirmSubmit>
                  </div>
                </details>
              </div>
            </div>
            <p className="mt-3 pb-4 text-[13px] text-ink-500">
              {def.title} — {def.subtitle}
            </p>
          </div>

          <div className="space-y-6 px-6 py-6 lg:px-7">
            {saved && (
              <p className="flex items-start gap-2 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> De ingevulde evaluatie is als PDF opgeslagen in
                het dossier van {naam} (Werknemers → Documenten).
              </p>
            )}

            {/* Scoreblokken */}
            {def.scoreSections.map((sec) => (
              <Sectie key={sec.title} titel={sec.title}>
                <div className="overflow-x-auto rounded-[10px] border border-ink-200">
                  <table className={SECTIE_TABEL}>
                    <thead>
                      <tr>
                        <th className={SECTIE_TH}>Criterium</th>
                        {EVAL_SCORES.map((s) => (
                          <th key={s.value} className={cn(SECTIE_TH, "w-20 text-center")}>
                            {s.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sec.criteria.map((crit) => {
                        const val = Number(scores[crit.key]);
                        return (
                          <tr key={crit.key} className="hover:[&>td]:bg-ink-50">
                            <td className={cn(SECTIE_TD, "whitespace-normal text-ink-700")}>{crit.label}</td>
                            {EVAL_SCORES.map((s) => {
                              const aan = val === Number(s.value);
                              return (
                                <td key={s.value} className={cn(SECTIE_TD, "text-center")}>
                                  <span
                                    className={cn(
                                      "inline-flex h-6 w-6 items-center justify-center rounded-full",
                                      aan ? cn(SCORE_SOLID[Number(s.value)], "text-white") : "bg-ink-100",
                                    )}
                                  >
                                    {aan && <Check className="h-3.5 w-3.5" />}
                                  </span>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {str(sec.noteKey) && (
                  <p className="mt-2.5 rounded-[10px] border border-ink-200 bg-ink-50/60 px-3.5 py-2.5 text-[13px] whitespace-pre-wrap text-ink-700">
                    <span className="font-semibold text-ink-500">Toelichting: </span>
                    {str(sec.noteKey)}
                  </p>
                )}
              </Sectie>
            ))}

            {/* Afronding: vrije tekst + ja/nee */}
            {(def.textFields.length > 0 || def.boolQuestions.length > 0) && (
              <Sectie titel={def.closingTitle ?? "Afronding"}>
                <div className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200">
                  {def.textFields.map((t) => (
                    <div key={t.key} className="px-3.5 py-3">
                      <div className="text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">{t.label}</div>
                      <p className={cn("mt-0.5 text-[13px] whitespace-pre-wrap", str(t.key) ? "text-ink-800" : "text-ink-300")}>
                        {str(t.key) || "—"}
                      </p>
                    </div>
                  ))}
                  {def.boolQuestions.map((b) => {
                    const v = str(b.key);
                    return (
                      <div key={b.key} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <span className="text-[13px] text-ink-700">{b.label}</span>
                        {v === "ja" ? (
                          <Badge color="green">Ja</Badge>
                        ) : v === "nee" ? (
                          <Badge color="red">Nee</Badge>
                        ) : (
                          <span className="text-ink-300">—</span>
                        )}
                      </div>
                    );
                  })}
                </div>
                {str(def.closingNoteKey) && (
                  <p className="mt-2.5 rounded-[10px] border border-ink-200 bg-ink-50/60 px-3.5 py-2.5 text-[13px] whitespace-pre-wrap text-ink-700">
                    <span className="font-semibold text-ink-500">Toelichting: </span>
                    {str(def.closingNoteKey)}
                  </p>
                )}
              </Sectie>
            )}

            <p className="text-[13px] text-ink-500">
              {def.evaluatorLabel}: <span className="font-semibold text-ink-900">{e.evaluatorName || "—"}</span>
              {e.evaluationDate && <> · {formatDate(e.evaluationDate)}</>}
            </p>
          </div>
        </div>

        {/* Eigenschappen-rail */}
        <aside className="space-y-6 border-t border-ink-100 bg-ink-50/40 px-5 py-5 lg:border-t-0 lg:border-l">
          <section>
            <h2 className={RAILKOP}>
              Formulier
              <Link href={`/evaluaties/${e.id}/bewerken`} title="Bewerken" className="ml-auto text-ink-400 hover:text-ink-900">
                <Pencil className="h-3.5 w-3.5" />
              </Link>
            </h2>
            <Eigenschap icoon={<User />} label="Medewerker">
              <Link href={`/werknemers/${e.consultant.id}`} className="text-brand-700 hover:underline">{naam}</Link>
            </Eigenschap>
            {def.headerFields.map((h) => (
              <Eigenschap key={h.key} icoon={RAIL_ICOON[h.key]} label={h.label}>
                {headerVal[h.key]}
              </Eigenschap>
            ))}
            <Eigenschap icoon={<CalendarDays />} label="Datum">
              {e.evaluationDate ? formatDate(e.evaluationDate) : null}
            </Eigenschap>
          </section>
          <section>
            <h2 className={RAILKOP}>Uitkomst</h2>
            <Eigenschap icoon={<Star />} label="Gemiddelde">
              {gemiddelde === null ? null : `${gemiddelde.toLocaleString("nl-NL")} / 4`}
            </Eigenschap>
            <Eigenschap icoon={<ClipboardCheck />} label="Beoordeling">{score.label}</Eigenschap>
            <Eigenschap icoon={<CheckCircle2 />} label="Status">{st.label}</Eigenschap>
            <Eigenschap icoon={<User />} label={def.evaluatorLabel}>{e.evaluatorName}</Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="Periode">{`Q${e.quarter} · ${e.year}`}</Eigenschap>
          </section>
        </aside>
      </div>
    </div>
  );
}
