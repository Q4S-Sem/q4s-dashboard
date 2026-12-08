"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search, Plus, Mail, ArrowRight, Maximize2, X, MapPin, ClipboardList, FileText, Kanban,
  CalendarDays, Clock, Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { PhoneButton } from "@/components/ui/phone-button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Pil, Weergaven, Eigenschap } from "@/components/ui/lijst";
import { CANDIDATE_SOURCES, DISCIPLINES, labelFor } from "@/lib/domain";
import {
  WEERGAVEN, inWeergave, soortLabel, soortToon, binnenTijd, zoekTekst, opTijd,
  type BinnenRij, type Weergave,
} from "@/lib/binnen-lijst";
import { RatingSelect } from "./RatingSelect";
import { sollicitatieNaarPipeline } from "@/app/(app)/crm/deals/actions";

const TH = "sticky top-0 z-[1] h-9 border-b border-ink-200 bg-white px-3 text-left text-[11.5px] font-semibold whitespace-nowrap text-ink-500";
const TD = "h-[46px] border-b border-ink-100 px-3 whitespace-nowrap";
const ICOON = "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";
/** Telefoonknop in de rij-acties: zelfde maat en kleur als de andere iconen. */
const TELEFOON = "h-7 w-7 border-transparent bg-transparent text-ink-500 hover:bg-ink-100 hover:text-ink-900";

/**
 * "Binnen (24 uur)" — stap 1 van de werving, in de lijst-stijl van de
 * talentpool: weergaven met aantallen, zoeken met "/", klik = snel-paneel,
 * dubbelklik = dossier. Nieuwste bovenaan (het is een inbox, geen sorteerbare
 * lijst). Beoordelen en "Lead" staan in de rij én in het paneel.
 */
export function BinnenTable({
  rijen,
  titel,
  nieuwHref,
  alleHref,
  terug,
  nu: nuIso,
  flow,
}: {
  rijen: BinnenRij[];
  titel: string;
  nieuwHref: string;
  /** Doorklik naar de hele talentpool van dit spoor. */
  alleHref: string;
  /** Waar de pipeline-actie naar terugkeert (het spoor zijn eigen basispad). */
  terug: string;
  /** Peildatum van de server, zodat server en client dezelfde tijdstempels tonen. */
  nu: string;
  /** De werving-flow-balk (server-gerenderd) boven de werkbalk. */
  flow: React.ReactNode;
}) {
  const router = useRouter();
  const [weergave, setWeergave] = useState<Weergave>("alle");
  const [q, setQ] = useState("");
  const [peek, setPeek] = useState<string | null>(null);
  const zoekRef = useRef<HTMLInputElement>(null);
  const nu = useMemo(() => new Date(nuIso), [nuIso]);

  // "/" springt naar zoeken, Esc sluit het snel-paneel.
  useEffect(() => {
    const toets = (e: KeyboardEvent) => {
      const inVeld = (e.target as HTMLElement).closest("input,textarea,select");
      if (e.key === "/" && !inVeld) {
        e.preventDefault();
        zoekRef.current?.focus();
      }
      if (e.key === "Escape") setPeek(null);
    };
    document.addEventListener("keydown", toets);
    return () => document.removeEventListener("keydown", toets);
  }, []);

  const term = q.trim().toLowerCase();
  const zichtbaar = useMemo(
    () =>
      rijen
        .filter((r) => inWeergave(r, weergave) && (!term || zoekTekst(r).includes(term)))
        .sort(opTijd),
    [rijen, weergave, term],
  );
  const open = rijen.find((r) => r.sleutel === peek) ?? null;

  return (
    <div className="relative">
      {/* Kop */}
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-3.5">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            {titel} <span className="font-semibold text-ink-300">{rijen.length}</span>
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-500">
            Binnen → beoordelen → talentpool → pipeline. Wie het afgelopen etmaal binnenkwam beoordeel je hier;
            sollicitanten op een vacature zet je met Lead direct in de pipeline.
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <Link href={alleHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Users className="h-4 w-4" /> Hele talentpool
          </Link>
          <Link href={nieuwHref} className={buttonVariants({ size: "sm" })}>
            <Plus className="h-4 w-4" /> Kandidaat
          </Link>
        </div>
      </div>

      {/* Werving-flow: binnen → beoordelen → talentpool → pipeline */}
      <div className="px-6 pb-3.5">{flow}</div>

      {/* Werkbalk */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-6 pb-3">
        <Weergaven
          opties={WEERGAVEN.map((w) => ({ ...w, aantal: rijen.filter((r) => inWeergave(r, w.id)).length }))}
          actief={weergave}
          onKies={setWeergave}
        />
        <label className="flex h-8 w-full items-center gap-1.5 rounded-lg border border-ink-200 px-2.5 text-ink-400 focus-within:border-ink-400 sm:w-64">
          <Search className="h-4 w-4 shrink-0" />
          <input
            ref={zoekRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Zoek op naam, functie of vacature…"
            aria-label="Zoek wie binnenkwam"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink-900 outline-none placeholder:text-ink-400"
          />
          <kbd className="rounded border border-ink-200 px-1 font-mono text-[10.5px] text-ink-500">/</kbd>
        </label>
        {term && (
          <span className="text-[12.5px] text-ink-500">
            {zichtbaar.length} van {rijen.length}
          </span>
        )}
      </div>

      {/* Tabel */}
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-[13.5px]">
          <thead>
            <tr>
              <th className={cn(TH, "w-[72px] pl-6")}>Tijd</th>
              <th className={TH}>Kandidaat</th>
              <th className={TH}>Binnengekomen als</th>
              <th className={TH}>Discipline</th>
              <th className={TH}>Plaats</th>
              <th className={TH}>Bron</th>
              <th className={TH}>Beoordeling</th>
              <th className={cn(TH, "pr-6")} />
            </tr>
          </thead>
          <tbody>
            {zichtbaar.map((r) => (
              <tr
                key={r.sleutel}
                onClick={() => setPeek(r.sleutel)}
                onDoubleClick={() => router.push(`/kandidaten/${r.kandidaatId}`)}
                className={cn("group cursor-pointer", peek === r.sleutel ? "[&>td]:bg-brand-50" : "hover:[&>td]:bg-ink-50")}
              >
                <td className={cn(TD, "pl-6 text-[12px] text-ink-400 tabular-nums")}>{binnenTijd(r.wanneer, nu)}</td>
                <td className={TD}>
                  <div className="flex items-center gap-2.5">
                    <Avatar name={r.naam} src={r.foto} size="sm" plain />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-semibold text-ink-900">{r.naam}</span>
                        {r.buitenEu && (
                          <span className="shrink-0 rounded-full bg-red-50 px-1.5 text-[9.5px] font-bold text-red-700 uppercase">
                            buiten EU
                          </span>
                        )}
                      </div>
                      {r.headline && <div className="truncate text-[12px] font-medium text-ink-400">{r.headline}</div>}
                    </div>
                  </div>
                </td>
                <td className={cn(TD, "max-w-[260px] truncate")}>
                  <span className="flex items-center gap-1.5">
                    {r.soort === "cv" ? (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    ) : (
                      <ClipboardList className="h-3.5 w-3.5 shrink-0 text-violet-600" />
                    )}
                    <span className="truncate text-ink-700">{soortLabel(r)}</span>
                  </span>
                </td>
                <td className={cn(TD, "text-ink-700")}>
                  {r.discipline ? labelFor(DISCIPLINES, r.discipline) : <span className="text-ink-300">—</span>}
                </td>
                <td className={cn(TD, "max-w-[160px] truncate text-ink-700")}>
                  {r.locatie ?? <span className="text-ink-300">—</span>}
                </td>
                <td className={TD}>
                  {r.bron ? (
                    <Pil toon={soortToon(r)}>{labelFor(CANDIDATE_SOURCES, r.bron)}</Pil>
                  ) : (
                    <span className="text-ink-300">—</span>
                  )}
                </td>
                <td className={cn(TD, "w-[160px]")} onClick={(e) => e.stopPropagation()}>
                  {/* Beoordelen kan direct in de rij; dat was de kern van dit scherm. */}
                  {r.rating === null ? (
                    <span className="text-ink-300">—</span>
                  ) : (
                    <RatingSelect id={r.kandidaatId} value={r.rating} className="w-full" />
                  )}
                </td>
                <td className={cn(TD, "w-[132px] pr-6 text-right")} onClick={(e) => e.stopPropagation()}>
                  {/* Vaste plekken: ontbreekt een actie, dan blijft de cel leeg en schuift er niets.
                      Het telefoonnummer komt pas na een klik in beeld (persoonsgegeven). */}
                  <span className="inline-grid grid-cols-4 items-center gap-0.5">
                    <PhoneButton phone={r.telefoon} name={r.naam} className={TELEFOON} />
                    {r.email ? <a href={`mailto:${r.email}`} title="Mailen" className={ICOON}><Mail /></a> : <span />}
                    <Lead r={r} terug={terug} />
                    <Link href={`/kandidaten/${r.kandidaatId}`} title="Dossier openen" className={ICOON}><ArrowRight /></Link>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {zichtbaar.length === 0 && (
          <p className="px-6 py-10 text-center text-[13.5px] text-ink-500">
            {rijen.length === 0
              ? "Het afgelopen etmaal kwam er niemand binnen. Zodra iemand via de website een cv stuurt, solliciteert of per mail binnenkomt, staat hij hier."
              : `Niets in deze weergave${term ? ` voor “${q}”` : ""}.`}
          </p>
        )}
      </div>

      <div className="flex h-10 items-center px-6 text-[12.5px] text-ink-500">
        {zichtbaar.length} van {rijen.length} · nieuwste bovenaan · dubbelklik op een rij opent het dossier
      </div>

      {open && <SnelPaneel r={open} terug={terug} nu={nu} sluit={() => setPeek(null)} />}
    </div>
  );
}

/** Eén klik naar de pipeline: alleen bij een sollicitatie op een vacature. */
function Lead({ r, terug, groot }: { r: BinnenRij; terug: string; groot?: boolean }) {
  if (r.inPipeline) {
    return groot ? (
      <span className="flex h-8 items-center gap-1.5 rounded-md bg-violet-50 px-2.5 text-[12.5px] font-semibold text-violet-700">
        <Kanban className="h-4 w-4" /> In pipeline
      </span>
    ) : (
      <span title="Staat al in de pipeline" className={cn(ICOON, "text-violet-600")}><Kanban /></span>
    );
  }
  if (!r.applicationId) return groot ? null : <span />;
  return (
    <form action={sollicitatieNaarPipeline}>
      <input type="hidden" name="applicationId" value={r.applicationId} />
      <input type="hidden" name="returnTo" value={terug} />
      {groot ? (
        <SubmitButton size="sm" variant="outline" pendingLabel="…">
          <Kanban className="h-4 w-4" /> Lead in pipeline
        </SubmitButton>
      ) : (
        <SubmitButton
          size="icon"
          variant="ghost"
          pendingLabel="…"
          title={r.vacature ? `Als lead in de pipeline op "${r.vacature}"` : "Als lead in de pipeline"}
          aria-label="Als lead in de pipeline"
          className="h-7 w-7"
        >
          <Kanban className="h-4 w-4" />
        </SubmitButton>
      )}
    </form>
  );
}

function SnelPaneel({ r, terug, nu, sluit }: { r: BinnenRij; terug: string; nu: Date; sluit: () => void }) {
  return (
    <aside
      aria-label={`Snel-paneel ${r.naam}`}
      className="animate-dialog-in fixed inset-y-0 right-0 z-40 flex w-full max-w-[440px] flex-col border-l border-ink-200 bg-white shadow-[-16px_0_40px_rgb(0_0_0/0.08)] min-[900px]:inset-y-2.5 min-[900px]:right-2.5 min-[900px]:rounded-xl min-[900px]:border"
    >
      <div className="flex items-start gap-3 border-b border-ink-100 px-5 py-4">
        <Avatar name={r.naam} src={r.foto} size="md" plain />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[17px] font-bold tracking-[-0.02em] text-ink-900">{r.naam}</h2>
          <p className="truncate text-[13px] text-ink-500">
            {[r.headline, r.discipline ? labelFor(DISCIPLINES, r.discipline) : null].filter(Boolean).join(" · ") || "—"}
          </p>
        </div>
        <Link href={`/kandidaten/${r.kandidaatId}`} title="Volledig openen" className={ICOON}><Maximize2 /></Link>
        <button type="button" onClick={sluit} title="Sluiten (Esc)" className={ICOON}><X /></button>
      </div>
      <div className="flex items-center gap-1.5 border-b border-ink-100 px-5 py-3">
        <PhoneButton phone={r.telefoon} name={r.naam} />
        {r.email && (
          <a href={`mailto:${r.email}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Mail className="h-4 w-4" /> Mailen
          </a>
        )}
        <Lead r={r} terug={terug} groot />
        <Link href={`/kandidaten/${r.kandidaatId}`} className={buttonVariants({ size: "sm", className: "ml-auto" })}>
          Open <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {r.buitenEu && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-800">
            Herkend als buiten de EU/EER (op land of telefoonnummer) — valt in de talentpool automatisch af.
          </p>
        )}

        {r.rating !== null && (
          <div className="space-y-2">
            <p className="text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Beoordeling</p>
            <RatingSelect id={r.kandidaatId} value={r.rating} className="w-full" />
          </div>
        )}

        <div>
          <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Binnengekomen</p>
          <Eigenschap icoon={r.soort === "cv" ? <FileText /> : <ClipboardList />} label="Als">{soortLabel(r)}</Eigenschap>
          <Eigenschap icoon={<Clock />} label="Tijd">{binnenTijd(r.wanneer, nu)}</Eigenschap>
          <Eigenschap icoon={<CalendarDays />} label="Datum">
            {new Date(r.wanneer).toLocaleDateString("nl-NL", { timeZone: "Europe/Amsterdam" })}
          </Eigenschap>
          <Eigenschap icoon={<ClipboardList />} label="Bron">
            {r.bron ? labelFor(CANDIDATE_SOURCES, r.bron) : null}
          </Eigenschap>
        </div>

        <div>
          <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Gegevens</p>
          <Eigenschap icoon={<MapPin />} label="Plaats">{r.locatie}</Eigenschap>
          <Eigenschap icoon={<Mail />} label="E-mail">
            {r.email ? <a href={`mailto:${r.email}`} title={r.email} className="text-brand-700 hover:underline">{r.email}</a> : null}
          </Eigenschap>
        </div>
      </div>
    </aside>
  );
}
