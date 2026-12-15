"use client";

import { useState } from "react";
import Link from "next/link";
import { UserRound, ClipboardList, Eraser, Check } from "lucide-react";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { TextAutocomplete } from "@/components/ui/text-autocomplete";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SCORE_CHECKED } from "@/lib/evaluaties";
import { EVALUATION_STATUSES, EVAL_SCORES, QUARTERS } from "@/lib/domain";
import { EVAL_FORM_LIST, getFormDef, type HeaderKey } from "@/lib/evaluation-forms";

export type EvaluationFormData = {
  id?: string;
  consultantId: string;
  type: string;
  status: string;
  year: number;
  quarter: number;
  evaluationDate: string; // yyyy-mm-dd | ""
  clientName: string;
  clientAddress: string;
  department: string;
  reference: string;
  functionTitle: string;
  workLocation: string;
  periodText: string;
  evaluatorName: string;
  scores: Record<string, number>;
  answers: Record<string, string>;
};

function SectionTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 border-b border-ink-100 pb-3">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
        {icon}
      </span>
      <h2 className="text-sm font-semibold text-ink-800">{children}</h2>
    </div>
  );
}

function ScoreRow({
  name,
  label,
  value,
  onPick,
}: {
  name: string;
  label: string;
  value: number | null;
  onPick: (v: number) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-2 px-3 py-3 transition-colors hover:bg-ink-50/60 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-4">
      <span className="text-sm font-medium text-ink-700">{label}</span>
      <div className="grid grid-cols-4 gap-1.5 sm:flex sm:gap-1.5">
        {EVAL_SCORES.map((s) => (
          <label key={s.value} className="cursor-pointer">
            <input
              type="radio"
              name={name}
              value={s.value}
              checked={String(value ?? "") === s.value}
              onChange={() => onPick(Number(s.value))}
              className="peer sr-only"
            />
            <span
              className={cn(
                "block rounded-lg border border-ink-200 px-2 py-2 text-center text-xs font-medium text-ink-500 transition-colors hover:bg-white sm:w-[72px] sm:px-3 sm:py-1.5",
                SCORE_CHECKED[s.value],
              )}
            >
              {s.label}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

function BoolRow({ name, label, value }: { name: string; label: string; value: string }) {
  return (
    <Field label={label}>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        {[
          {
            v: "ja",
            label: "Ja",
            on: "peer-checked:border-emerald-600 peer-checked:bg-emerald-600 peer-checked:text-white",
          },
          {
            v: "nee",
            label: "Nee",
            on: "peer-checked:border-red-500 peer-checked:bg-red-500 peer-checked:text-white",
          },
        ].map((o) => (
          <label key={o.v} className="cursor-pointer">
            <input
              type="radio"
              name={name}
              value={o.v}
              defaultChecked={value === o.v}
              className="peer sr-only"
            />
            <span
              className={cn(
                "block rounded-lg border border-ink-200 px-8 py-2 text-center text-sm font-medium text-ink-500 transition-colors hover:bg-ink-50",
                o.on,
              )}
            >
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </Field>
  );
}

/** Wat we automatisch kunnen overnemen uit de lopende plaatsing van een persoon. */
import type { Opdracht } from "./plaatsingen";

export function EvaluationForm({ opties, version, suggestions, evaluation:e, defaults, cancelHref }: {
  opties: Opdracht[]; version?:string; suggestions:Record<string,string[]>; evaluation?:EvaluationFormData;
  defaults:{year:number;quarter:number;type?:string;placementId?:string};cancelHref:string;
}) {
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [id,choose]=useState(e?.answers._placementId ?? defaults.placementId ?? "");
  const selected=opties.find(p=>p.id===id);
  const headerVal=(k:HeaderKey)=>e ? e[k] : selected?.[k] ?? "";
  async function save(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || busy) return;
    const body=new FormData(event.currentTarget);
    body.set("placementId",selected.id);
    body.set("version",version ?? "");
    setBusy(true);setError("");
    try {
      const res=await fetch("/api/evaluatie-opslaan",{method:"POST",body,redirect:"error"});
      const result=await res.json();
      if (res.ok && result.href) {window.location.assign(result.href);return;}
      setError(result.error || "Opslaan mislukt.");
    } catch {setError("Geen bevestiging ontvangen. Controleer het jaaroverzicht voordat je opnieuw opslaat.");}
    setBusy(false);
  }
  const [type, setType] = useState(e?.type ?? defaults.type ?? "VCU");
  const def = getFormDef(type);
  // Het soort formulier ligt vast: er zijn twee aparte pagina's (VG-evaluatie en
  // Evaluatie inlener), elk met hun eigen type. Bij bewerken staat het type ook
  // vast. De keuze is dus niet meer aanpasbaar in het formulier zelf.
  const lockType = Boolean(e?.type ?? defaults.type);
  const [status, setStatus] = useState(e?.status ?? "CONCEPT");
  const answers = e?.answers ?? {};


  // Scores in state, zodat de voortgang en het gemiddelde live meelopen.
  const [scoreMap, setScoreMap] = useState<Record<string, number>>(e?.scores ?? {});
  const setScore = (key: string, v: number) => setScoreMap((m) => ({ ...m, [key]: v }));

  const allCriteria = def.scoreSections.flatMap((s) => s.criteria.map((c) => c.key));
  const doneCount = allCriteria.filter((k) => scoreMap[k] >= 1).length;
  const avg =
    doneCount > 0
      ? Math.round(
          (allCriteria.reduce((sum, k) => sum + (scoreMap[k] ?? 0), 0) / doneCount) * 10,
        ) / 10
      : null;
  const complete = doneCount === allCriteria.length && allCriteria.length > 0;

  return (
    <form onSubmit={save} data-no-persist className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(320px,32%)_minmax(0,1fr)]">
      {e?.id && <input type="hidden" name="id" value={e.id} />}
      <aside className="min-w-0 space-y-5 rounded-2xl border border-ink-200 bg-ink-50/60 p-4 sm:p-5">
        <SectionTitle icon={<UserRound className="h-4 w-4" />}>Plaatsing · {defaults.year}</SectionTitle>
        <div className="grid min-w-0 grid-cols-1 gap-4">
          <Field label="Medewerker en opdracht" required>
            <Select className="min-w-0 max-w-full" name="opdracht" defaultValue={selected?.id ?? ""} disabled={!!e?.answers._placementId} onValueChange={choose}>
              <option value="">Kies een plaatsing…</option>
              {opties.map(p=><option key={p.id} value={p.id}>{`${p.naam} · ${p.clientName} · ${p.functionTitle} · ${p.periodText}`}</option>)}
            </Select>
          </Field>
          {selected ? <div className="break-words rounded-xl border border-ink-200 bg-white p-3 text-sm">
            <strong>{selected.naam}</strong><p>{selected.clientName} · {selected.functionTitle}</p><p className="text-xs text-ink-600">{selected.periodText}</p>
          </div> : <p className="text-sm text-ink-600">{opties.length ? "Selecteer de juiste opdracht om op te slaan." : "Geen passende plaatsing in dit jaar. Controleer de periode en medewerker."}</p>}
          <Field label="Soort formulier" required>
            {lockType ? (
              <>
                <input type="hidden" name="type" value={type} />
                <div
                  className="flex min-h-10 items-center rounded-lg border border-ink-200 bg-ink-50 px-3 text-sm text-ink-600"
                  aria-readonly
                  title="Het soort formulier ligt vast — kies vanuit de VG-evaluatie- of Evaluatie inlener-pagina."
                >
                  {def.shortLabel}
                </div>
              </>
            ) : (
              <Select name="type" defaultValue={type} onValueChange={setType}>
                {EVAL_FORM_LIST.map((f) => (
                  <option key={f.type} value={f.type}>
                    {f.shortLabel}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Status">
            <div className="flex flex-wrap items-center gap-2">
              <Select
                name="status"
                defaultValue={e?.status ?? "CONCEPT"}
                onValueChange={setStatus}
                className="flex-1"
              >
                {EVALUATION_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>

            </div>
          </Field>
          <Field label="Jaar">
            <Input type="number" name="year" readOnly min={2000} max={2100} defaultValue={e?.year ?? defaults.year} />
          </Field>
          <Field label="Kwartaal">
            <Select name="quarter" defaultValue={String(e?.quarter ?? defaults.quarter)}>
              {QUARTERS.map((q) => (
                <option key={q.value} value={q.value}>
                  {q.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Datum">
            <Input type="date" name="evaluationDate" defaultValue={e?.evaluationDate} />
          </Field>
        </div>
        <details className="border-t border-ink-200 pt-4" open={!selected}>
          <summary className="cursor-pointer text-sm font-semibold">Opdrachtgegevens controleren</summary>
          <div key={id} className="mt-4 grid gap-3">
            {def.headerFields.map((h) => (
              <Field key={h.key} label={h.label}>
                <TextAutocomplete
                  name={h.key}
                  defaultValue={headerVal(h.key)}
                  suggestions={suggestions[h.key] ?? []}
                />
              </Field>
            ))}
          </div>
        </details>
      </aside>
      <div key={type} className="min-w-0 space-y-6 rounded-2xl border border-ink-200 p-4 sm:p-6">
        <div><h2 className="font-semibold">{def.subtitle}</h2>
          <progress aria-label="Voortgang beoordeling" className="mt-3 h-2 w-full accent-brand-600" value={doneCount} max={allCriteria.length || 1}/>
        </div>
        {/* Score sections */}
        {def.scoreSections.map((sec) => {
          const keys = sec.criteria.map((c) => c.key);
          const done = keys.filter((k) => scoreMap[k] >= 1).length;
          return (
            <section key={sec.title} className="space-y-3">
              <SectionTitle icon={<ClipboardList className="h-4 w-4" />}>{sec.title}</SectionTitle>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className={cn(
                      "rounded-sm px-2 py-0.5 font-medium",
                      done === keys.length
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-ink-100 text-ink-500",
                    )}
                  >
                    {done} / {keys.length} beoordeeld
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setScoreMap((m) => {
                        const next = { ...m };
                        for (const k of keys) next[k] = 4;
                        return next;
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-sm border border-ink-200 px-2 py-0.5 font-medium text-ink-500 transition-colors hover:border-emerald-300 hover:text-emerald-700"
                  >
                    <Check className="h-3 w-3" /> Alles goed
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setScoreMap((m) => {
                        const next = { ...m };
                        for (const k of keys) delete next[k];
                        return next;
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-sm border border-ink-200 px-2 py-0.5 font-medium text-ink-500 transition-colors hover:border-ink-400 hover:text-ink-700"
                  >
                    <Eraser className="h-3 w-3" /> Wissen
                  </button>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-medium text-ink-400">
                  <span>Slecht</span>
                  <span className="h-2 w-20 rounded-full bg-gradient-to-r from-red-500 via-orange-400 via-lime-400 to-emerald-500" />
                  <span>Goed</span>
                </div>
              </div>
              <div className="divide-y divide-ink-100 overflow-hidden rounded-xl border border-ink-200">
                {sec.criteria.map((c) => (
                  <ScoreRow
                    key={c.key}
                    name={`s_${c.key}`}
                    label={c.label}
                    value={typeof scoreMap[c.key] === "number" ? scoreMap[c.key] : null}
                    onPick={(v) => setScore(c.key, v)}
                  />
                ))}
              </div>
              <Field label="Toelichting">
                <Textarea name={`a_${sec.noteKey}`} rows={2} defaultValue={answers[sec.noteKey] ?? ""} />
              </Field>
            </section>
          );
        })}

        {/* Closing block: free text + yes/no */}
        {(def.textFields.length > 0 || def.boolQuestions.length > 0) && (
          <section className="space-y-4">
            <SectionTitle icon={<ClipboardList className="h-4 w-4" />}>
              {def.closingTitle ?? "Afronding"}
            </SectionTitle>
            {def.textFields.map((t) => (
              <Field key={t.key} label={t.label}>
                <Textarea name={`a_${t.key}`} rows={2} defaultValue={answers[t.key] ?? ""} />
              </Field>
            ))}
            {def.boolQuestions.map((b) => (
              <BoolRow key={b.key} name={`a_${b.key}`} label={b.label} value={answers[b.key] ?? ""} />
            ))}
            <Field label="Toelichting">
              <Textarea
                name={`a_${def.closingNoteKey}`}
                rows={2}
                defaultValue={answers[def.closingNoteKey] ?? ""}
              />
            </Field>
          </section>
        )}

        {/* Ondertekening */}
        <Field label={`${def.evaluatorLabel} (ingevuld door)`} className="sm:max-w-md">
          <Input name="evaluatorName" defaultValue={e?.evaluatorName} />
        </Field>
      </div>

      {/* Vaste balk onderaan: voortgang + opslaan altijd in beeld */}
      <div className="sticky bottom-0 z-10 col-span-full flex flex-col-reverse gap-3 border-t border-ink-200 bg-white/95 px-5 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 text-sm">
          <span
            className={cn(
              "rounded-sm px-2.5 py-1 text-xs font-medium",
              complete ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700",
            )}
          >
            {doneCount} van {allCriteria.length} beoordeeld
          </span>
          {avg !== null && (
            <span className="text-xs text-ink-500">
              gemiddeld{" "}
              <span className="font-semibold text-ink-900">
                {avg.toFixed(1).replace(".", ",")}
              </span>{" "}
              / 4
            </span>
          )}
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Link
            href={cancelHref}
            className={buttonVariants({ variant: "outline", className: "w-full sm:w-auto" })}
          >
            Annuleren
          </Link>
          {error && <span role="alert" className="max-w-sm text-sm text-red-700">{error}</span>}
          <button type="submit" disabled={busy || !selected} className={buttonVariants({ className: "w-full sm:w-auto" })}>{busy ? "Opslaan…" : status==="CONCEPT" ? "Concept bewaren" : "Definitief opslaan"}</button>
        </div>
      </div>
    </form>
  );
}
