"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ClipboardPaste, CloudUpload, ExternalLink, Globe, Kanban, PencilLine, Plus, Search, Sparkles, Users } from "lucide-react";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { buttonVariants } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { LIJST_ICOON as ICOON } from "@/components/ui/lijst";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { ZOEK_ICOON, ZOEK_INPUT } from "@/components/ui/tabel-zoek";
import { ZijPaneel } from "@/components/ui/zij-paneel";
import { DISCIPLINES, labelFor } from "@/lib/domain";
import { KOLOMMEN, kolomVan, letOp, magAiSchrijven, zoekVelden, type Kolom, type OnlineRij } from "@/lib/online-flow";
import { publicVacancyUrl } from "@/lib/public-site";
import { cn } from "@/lib/utils";
import { pauseVacancy, quickCreateVacancy } from "../../vacatures/actions";
import { zetOnline } from "../../website/actions";
import { AllesSchrijven, SchrijfKnop } from "./TekstSchrijven";

// Het werkbord: vier kolommen, elke vacature op één plek met precies één volgende stap.
// Welke kolom, en wat er mist, beslist src/lib/online-flow.ts.

/** Vaste klassen, zodat Tailwind ze vindt. */
const KLEUR: Record<Kolom, string> = { tekst: "bg-amber-400", website: "bg-blue-500", social: "bg-violet-500", klaar: "bg-emerald-500" };

const dossier = (r: OnlineRij) => `/online/vacatures/${r.dealId ?? r.vacatureId}`;

export function Werkbord({ rijen, inPipeline, begin, fout }: { rijen: OnlineRij[]; inPipeline: number; begin?: string; fout?: string }) {
  const [zoek, setZoek] = React.useState("");
  const [vak, setVak] = React.useState("");
  const [plakken, setPlakken] = React.useState(fout === "leeg");
  // Op een telefoon past één kolom; op een breed scherm staan ze naast elkaar.
  const [mobiel, setMobiel] = React.useState<Kolom>(KOLOMMEN.find((k) => k.id === begin)?.id ?? "tekst");

  const term = zoek.trim().toLowerCase();
  const vakken = [...new Set(rijen.map((r) => r.discipline).filter((d): d is string => Boolean(d)))].sort((a, b) =>
    labelFor(DISCIPLINES, a).localeCompare(labelFor(DISCIPLINES, b), "nl"),
  );
  const zichtbaar = rijen.filter(
    (r) => (!vak || r.discipline === vak) && (!term || zoekVelden(r).some((v) => v?.toLowerCase().includes(term))),
  );
  const per = (k: Kolom) => zichtbaar.filter((r) => kolomVan(r) === k);
  const klaar = per("klaar").length;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-[22px] font-bold tracking-[-0.025em] text-ink-900">Vacatures</h1>
        {inPipeline > 0 && (
          <Link href="/crm" className={buttonVariants({ variant: "ghost" })}>
            <Kanban /> {inPipeline} in pipeline
          </Link>
        )}
        <button type="button" onClick={() => setPlakken(true)} className={buttonVariants({ variant: "outline" })}>
          <ClipboardPaste /> Tekst plakken
        </button>
        <Link href="/online/vacatures/nieuw" className={buttonVariants()}>
          <Plus /> Nieuwe vacature
        </Link>
      </header>

      {/* Voortgang: de balk laat zien hoeveel werk er nog in elke stap zit. */}
      <section aria-label="Voortgang" className="rounded-xl border border-ink-200 p-4">
        <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-ink-100" aria-hidden>
          {KOLOMMEN.map((k) => per(k.id).length > 0 && <span key={k.id} className={KLEUR[k.id]} style={{ flexGrow: per(k.id).length }} />)}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-1 lg:grid-cols-4">
          {KOLOMMEN.map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={mobiel === k.id}
              onClick={() => setMobiel(k.id)}
              className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-ink-600 lg:pointer-events-none", mobiel === k.id && "max-lg:bg-ink-100")}
            >
              <span aria-hidden className={cn("h-2.5 w-2.5 shrink-0 rounded-full", KLEUR[k.id])} />
              <strong className="text-lg leading-none font-bold text-ink-900 tabular-nums">{per(k.id).length}</strong>
              <span className="truncate">{k.label}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative w-full sm:w-80">
          <Search className={ZOEK_ICOON} />
          <input type="search" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek op functie, plaats, opdrachtgever…" aria-label="Zoek vacature" className={ZOEK_INPUT} />
        </label>
        <Select aria-label="Vakgebied" className="w-52" onValueChange={setVak}>
          <option value="">Alle vakgebieden</option>
          {vakken.map((d) => (
            <option key={d} value={d}>
              {labelFor(DISCIPLINES, d)}
            </option>
          ))}
        </Select>
        <span className="text-[13px] text-ink-500 sm:ml-auto">
          {klaar} van {zichtbaar.length} helemaal klaar
        </span>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-4">
        {KOLOMMEN.map((k) => {
          const hier = per(k.id);
          const schrijven = k.id === "tekst" ? hier.filter(magAiSchrijven).map((r) => r.id) : [];
          return (
            <section key={k.id} aria-label={k.label} className={cn("min-w-0 rounded-xl bg-ink-50 p-2.5", mobiel !== k.id && "max-lg:hidden")}>
              <div className="flex min-h-10 flex-wrap items-center gap-2 px-1 pb-2">
                <span aria-hidden className={cn("h-2.5 w-2.5 rounded-full", KLEUR[k.id])} />
                <h2 className="mr-auto text-[13.5px] font-semibold text-ink-900">
                  {k.label} <span className="font-medium text-ink-400">{hier.length}</span>
                </h2>
                {schrijven.length > 1 && <AllesSchrijven ids={schrijven} />}
                {k.id === "website" && hier.length > 1 && (
                  <ConfirmSubmit
                    action={zetOnline}
                    hidden={{ knop: hier.map((r) => r.vacatureId).join(",") }}
                    trigger="button"
                    variant="outline"
                    size="sm"
                    confirmVariant="success"
                    confirmLabel="Allemaal online zetten"
                    message={`${hier.length} vacatures online zetten?`}
                    description="Ze zijn direct zichtbaar op q4s.nl. Offline halen kan altijd."
                  >
                    Alles online
                  </ConfirmSubmit>
                )}
              </div>
              {hier.length === 0 ? (
                <p className="px-2 py-8 text-center text-[13px] text-ink-500">{term || vak ? "Niets gevonden." : k.leeg}</p>
              ) : (
                <ul className="space-y-2 lg:max-h-[calc(100dvh-21rem)] lg:min-h-64 lg:overflow-y-auto lg:overscroll-contain">
                  {hier.map((r) => (
                    <Kaart key={r.id} r={r} kolom={k.id} />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {plakken && (
        <ZijPaneel titel="Vacaturetekst plakken" sub="Je schrijft hem daarna direct uit" icoon={<ClipboardPaste className="mt-1 h-5 w-5 text-ink-500" />} sluit={() => setPlakken(false)}>
          <form action={quickCreateVacancy} className="space-y-4 @3xl:col-span-2">
            {fout === "leeg" && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Plak eerst de vacaturetekst.</p>}
            <Field label="Vacaturetekst" htmlFor="rawText">
              <Textarea id="rawText" name="rawText" rows={12} required placeholder="Plak hier de tekst zoals je hem kreeg…" />
            </Field>
            <Field label="Functietitel" htmlFor="title" hint="Leeg laten = de eerste regel van de tekst.">
              <Input id="title" name="title" placeholder="Bijv. NDO Inspecteur Level 2" />
            </Field>
            <SubmitButton className="w-full" pendingLabel="Aanmaken…">
              <Plus /> Toevoegen en uitschrijven
            </SubmitButton>
          </form>
          <p className="text-[13px] text-ink-500 @3xl:col-span-2">
            Meer tegelijk?{" "}
            <Link href="/vacatures/importeren" className="font-medium text-ink-900 underline">Vacatures importeren</Link>
            {" of "}
            <Link href="/vacaturehub" className="font-medium text-ink-900 underline">MSP-vacatures bekijken</Link>
          </p>
        </ZijPaneel>
      )}
    </div>
  );
}

/** Eén vacature: wie, waar, wat er mist en de ene knop die hem een kolom verder brengt. */
function Kaart({ r, kolom }: { r: OnlineRij; kolom: Kolom }) {
  const punten = letOp(r);
  const meta = [r.discipline && labelFor(DISCIPLINES, r.discipline), r.plaats, r.posities > 1 && `${r.posities} posities`].filter(Boolean);
  return (
    <li className="relative rounded-lg border border-ink-200 bg-white p-3 transition-colors hover:border-ink-400">
      <Link href={dossier(r)} className="block text-[13.5px] leading-snug font-semibold text-ink-900 after:absolute after:inset-0">
        {r.functie}
      </Link>
      <p className="mt-0.5 truncate text-[12.5px] text-ink-500">{meta.join(" · ") || "Nog geen gegevens"}</p>
      {r.opdrachtgever && <p className="truncate text-[12.5px] text-ink-500">{r.opdrachtgever}</p>}
      {punten.length > 0 && (
        <p className="mt-1.5 flex items-start gap-1.5 text-[12px] font-medium text-amber-700">
          <AlertTriangle aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {punten.join(" · ")}
        </p>
      )}

      <div className="relative z-10 mt-2.5 flex flex-wrap items-center gap-1.5">
        {kolom === "tekst" && magAiSchrijven(r) && <SchrijfKnop id={r.id} />}
        {(kolom === "tekst" || kolom === "website") && r.vacatureId && (
          <Link href={`/vacatures/${r.vacatureId}`} className={buttonVariants({ variant: kolom === "tekst" && !magAiSchrijven(r) ? "primary" : "outline", size: "sm" })}>
            <PencilLine /> {kolom === "tekst" ? "Zelf" : "Nalezen"}
          </Link>
        )}
        {kolom === "website" && (
          <ConfirmSubmit
            action={zetOnline}
            id={r.vacatureId!}
            trigger="button"
            variant="primary"
            size="sm"
            confirmVariant="success"
            confirmLabel="Online zetten"
            message={`“${r.functie}” online zetten?`}
            description="De vacature is direct zichtbaar op q4s.nl. Offline halen kan altijd."
          >
            <CloudUpload /> Online
          </ConfirmSubmit>
        )}
        {kolom === "social" && (
          <Link href={`/website/linkedin?vac=${r.vacatureId}`} className={buttonVariants({ size: "sm" })}>
            <Sparkles /> Maak post
          </Link>
        )}

        <span className="ml-auto flex items-center">
          {r.dealId && (
            <Link href={`/online/vacatures/${r.dealId}/match`} title="Zoek kandidaat met AI" aria-label={`Zoek kandidaat voor ${r.functie}`} className={ICOON}>
              <Search />
            </Link>
          )}
          {r.vacatureId && (
            <Link href={`/website/vacatures/${r.vacatureId}/sollicitaties`} title="Sollicitaties" aria-label={`${r.sollicitaties} sollicitaties op ${r.functie}`} className={cn(ICOON, r.sollicitaties > 0 && "flex w-auto items-center gap-1 px-1.5 text-[12px] font-semibold text-emerald-700")}>
              <Users /> {r.sollicitaties > 0 && r.sollicitaties}
            </Link>
          )}
          {r.websiteStatus === "PUBLISHED" && r.slug && (
            <a href={publicVacancyUrl(r.slug)} target="_blank" rel="noopener noreferrer" title="Bekijk op q4s.nl" aria-label={`${r.functie} bekijken op q4s.nl`} className={ICOON}>
              <ExternalLink />
            </a>
          )}
          {r.websiteStatus === "PUBLISHED" && (
            <ConfirmSubmit
              action={pauseVacancy}
              id={r.vacatureId!}
              hidden={{ from: "bord" }}
              trigger="icon"
              icon={<Globe />}
              iconClassName={cn(ICOON, "hover:bg-red-50 hover:text-red-600")}
              message={`“${r.functie}” offline halen?`}
              description="De vacature verdwijnt direct van q4s.nl. De tekst blijft bewaard en je kunt hem weer online zetten."
              confirmLabel="Offline halen"
            >
              Offline halen
            </ConfirmSubmit>
          )}
        </span>
      </div>
    </li>
  );
}
