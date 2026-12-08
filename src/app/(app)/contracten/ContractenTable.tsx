"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search, Plus, ArrowRight, Maximize2, X, ArrowDown, ArrowUp, FileText, ExternalLink, Printer,
  Upload, Hash, Building2, CalendarDays, Wallet, Briefcase, FilePlus2, Landmark, Percent,
} from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Initiaal, Pil, Weergaven, Eigenschap } from "@/components/ui/lijst";
import { sinds } from "@/lib/lijst";
import {
  WEERGAVEN, SOORT_LABEL, inWeergave, statusPil, periodePil, dossierSignaal, ontbreekt, zoekTekst,
  periodeRang, totalen, type ContractRij, type Weergave,
} from "@/lib/contracten-lijst";

type Sleutel = "naam" | "nummer" | "status" | "periode" | "laatsteWijziging";

const TH = "sticky top-0 z-[1] h-9 border-b border-ink-200 bg-white px-3 text-left text-[11.5px] font-semibold whitespace-nowrap text-ink-500";
const TD = "h-[46px] border-b border-ink-100 px-3 whitespace-nowrap";
const ICOON = "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";

function waarde(r: ContractRij, k: Sleutel, nu: Date): string | number {
  if (k === "periode") return periodeRang(r, nu);
  if (k === "status") return statusPil(r).label;
  return r[k] ?? "";
}

/**
 * Contractenlijst v2: één regel per contract, plus een regel voor wie er nog
 * géén heeft ("Nog op te stellen") — zo blijft zichtbaar waar het contract
 * ontbreekt. Weergaven, zoeken met "/", sorteren, klik = snel-paneel met de
 * dossierstukken, dubbelklik = het contract zelf.
 */
export function ContractenTable({
  rijen,
  nu: nuIso,
  salarisVerborgen,
  beginZoek,
}: {
  rijen: ContractRij[];
  nu: string;
  /** Geen beheerder: het maandsalaris van eigen personeel blijft afgeschermd. */
  salarisVerborgen: boolean;
  /** ?q= uit de URL als beginstand, zodat oude links blijven werken. */
  beginZoek: string;
}) {
  const router = useRouter();
  const [weergave, setWeergave] = useState<Weergave>("alle");
  const [q, setQ] = useState(beginZoek);
  const [sort, setSort] = useState<{ k: Sleutel; op: boolean }>({ k: "laatsteWijziging", op: false });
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
  const zichtbaar = useMemo(() => {
    const r = rijen.filter((x) => inWeergave(x, weergave, nu) && (!term || zoekTekst(x).includes(term)));
    const dir = sort.op ? 1 : -1;
    return r.sort((a, b) => {
      const va = waarde(a, sort.k, nu);
      const vb = waarde(b, sort.k, nu);
      const p = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "nl");
      // Gelijk? Op naam, zodat dezelfde persoon bij elkaar blijft staan.
      return p !== 0 ? p * dir : a.naam.localeCompare(b.naam, "nl");
    });
  }, [rijen, weergave, term, sort, nu]);

  const open = rijen.find((r) => r.sleutel === peek) ?? null;
  const som = useMemo(() => totalen(rijen, nu), [rijen, nu]);

  return (
    <div className="relative">
      {/* Kop */}
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-3.5">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            Contracten <span className="font-semibold text-ink-300">{som.contracten}</span>
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-500">
            Alle contracten van iedereen die bij ons werkt — opdrachtnemers én eigen personeel
            {som.tekenen > 0 && <> · <span className="font-semibold text-amber-700">{som.tekenen} te tekenen</span></>}
            {som.zonder > 0 && <> · <span className="font-semibold text-amber-700">{som.zonder} zonder contract</span></>}
            {" · klik op een rij voor het snel-paneel."}
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <Link href="/contracten/timesheet" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <FileText className="h-4 w-4" /> Urenstaat
          </Link>
          <Link href="/contracten/blanco" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <FileText className="h-4 w-4" /> Blanco
          </Link>
          <Link href="/contracten/nieuw" className={buttonVariants({ size: "sm" })}>
            <Plus className="h-4 w-4" /> Contract
          </Link>
        </div>
      </div>

      {/* Werkbalk */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-6 pb-3">
        <Weergaven
          opties={WEERGAVEN.map((w) => ({ ...w, aantal: rijen.filter((r) => inWeergave(r, w.id, nu)).length }))}
          actief={weergave}
          onKies={setWeergave}
        />
        <label className="flex h-8 w-full items-center gap-1.5 rounded-lg border border-ink-200 px-2.5 text-ink-400 focus-within:border-ink-400 sm:w-64">
          <Search className="h-4 w-4 shrink-0" />
          <input
            ref={zoekRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Zoek op naam, bedrijf, KvK of klant…"
            aria-label="Zoek contract"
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
              <SortKop k="naam" label="Opdrachtnemer" pl6 sort={sort} setSort={setSort} />
              <SortKop k="nummer" label="Contract" sort={sort} setSort={setSort} />
              <th className={TH}>Klant / project</th>
              <th className={cn(TH, "text-right")}>Tarief</th>
              <SortKop k="status" label="Status" sort={sort} setSort={setSort} />
              <SortKop k="periode" label="Looptijd" sort={sort} setSort={setSort} />
              <th className={TH}>Dossier</th>
              <SortKop k="laatsteWijziging" label="Laatste wijziging" sort={sort} setSort={setSort} />
              <th className={cn(TH, "pr-6")} />
            </tr>
          </thead>
          <tbody>
            {zichtbaar.map((r) => {
              const st = statusPil(r);
              const per = periodePil(r, nu);
              const dos = dossierSignaal(r);
              const mist = ontbreekt(r);
              const tarief = r.soort === "personeel" && salarisVerborgen ? "••••" : r.tarief;
              return (
                <tr
                  key={r.sleutel}
                  onClick={() => setPeek(r.sleutel)}
                  onDoubleClick={() => router.push(r.href)}
                  className={cn("group cursor-pointer", peek === r.sleutel ? "[&>td]:bg-brand-50" : "hover:[&>td]:bg-ink-50")}
                >
                  <td className={cn(TD, "pl-6")}>
                    <div className="flex items-center gap-2.5">
                      <Initiaal naam={r.naam} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-semibold text-ink-900">{r.naam}</span>
                          {r.soort !== "zzp" && (
                            <span className="shrink-0 rounded bg-ink-100 px-1.5 text-[9.5px] font-bold tracking-wide text-ink-500 uppercase">
                              {r.soort === "los" ? "nieuw persoon" : "eigen personeel"}
                            </span>
                          )}
                        </div>
                        {r.sub && <div className="truncate text-[12px] font-medium text-ink-400">{r.sub}</div>}
                      </div>
                    </div>
                  </td>
                  <td className={cn(TD, "text-ink-700")}>
                    {r.nummer ?? <span className="text-ink-300">—</span>}
                  </td>
                  <td className={cn(TD, "max-w-[200px] truncate text-ink-700")}>
                    {r.klant ?? <span className="text-ink-300">—</span>}
                  </td>
                  <td className={cn(TD, "text-right tabular-nums")}>
                    {tarief ?? <span className="text-ink-300">—</span>}
                  </td>
                  <td className={TD}>
                    <Pil toon={st.toon}>{st.label}</Pil>
                  </td>
                  <td className={TD} title={r.eind ? `${r.start ? formatDate(r.start) : "?"} — ${formatDate(r.eind)}` : undefined}>
                    <Pil toon={per.toon}>{per.label}</Pil>
                  </td>
                  <td className={TD} title={mist.length > 0 ? `Ontbreekt: ${mist.join(", ")}` : "Dossier is compleet"}>
                    <Pil toon={dos.toon}>{dos.label}</Pil>
                  </td>
                  <td className={cn(TD, "text-ink-500")}>{sinds(r.laatsteWijziging)}</td>
                  <td className={cn(TD, "w-[100px] pr-6 text-right")} onClick={(e) => e.stopPropagation()}>
                    {/* Vaste plekken: ontbreekt een actie, dan blijft de cel leeg en schuift er niets. */}
                    <span className="inline-grid grid-cols-3 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      {r.contractId ? (
                        <Link href={`/contracten/${r.contractId}/print`} target="_blank" title="Printen" className={ICOON}>
                          <Printer />
                        </Link>
                      ) : (
                        <span />
                      )}
                      {r.nieuwHref ? (
                        <Link href={r.nieuwHref} title="Nieuw contract, al ingevuld met zijn gegevens" className={ICOON}>
                          <FilePlus2 />
                        </Link>
                      ) : (
                        <span />
                      )}
                      <Link href={r.href} title={r.contractId ? "Contract openen" : "Dossier openen"} className={ICOON}>
                        <ArrowRight />
                      </Link>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {zichtbaar.length === 0 && (
          <p className="px-6 py-10 text-center text-[13.5px] text-ink-500">
            Geen contracten in deze weergave{term && ` voor “${q}”`}.
          </p>
        )}
      </div>

      <div className="flex h-10 items-center px-6 text-[12.5px] text-ink-500">
        {zichtbaar.length} van {rijen.length} · dubbelklik op een rij opent het contract
      </div>

      {open && <SnelPaneel r={open} nu={nu} salarisVerborgen={salarisVerborgen} sluit={() => setPeek(null)} />}
    </div>
  );
}

function SortKop({
  k, label, rechts, pl6, sort, setSort,
}: {
  k: Sleutel; label: string; rechts?: boolean; pl6?: boolean; sort: { k: Sleutel; op: boolean }; setSort: (s: { k: Sleutel; op: boolean }) => void;
}) {
  const aan = sort.k === k;
  const Pijl = sort.op ? ArrowUp : ArrowDown;
  return (
    <th className={cn(TH, rechts && "text-right", pl6 && "pl-6")} aria-sort={aan ? (sort.op ? "ascending" : "descending") : undefined}>
      <button
        type="button"
        onClick={() => setSort(aan ? { k, op: !sort.op } : { k, op: k !== "laatsteWijziging" })}
        className={cn("inline-flex items-center gap-1", aan ? "text-ink-900" : "hover:text-ink-900")}
      >
        {label}
        {aan && <Pijl className="h-3 w-3 text-brand-600" />}
      </button>
    </th>
  );
}

function SnelPaneel({
  r,
  nu,
  salarisVerborgen,
  sluit,
}: {
  r: ContractRij;
  nu: Date;
  salarisVerborgen: boolean;
  sluit: () => void;
}) {
  const st = statusPil(r);
  const per = periodePil(r, nu);
  const mist = ontbreekt(r);
  const tarief = r.soort === "personeel" && salarisVerborgen ? "••••" : r.tarief;
  return (
    <aside
      aria-label={`Snel-paneel ${r.naam}`}
      className="animate-dialog-in fixed inset-y-0 right-0 z-40 flex w-full max-w-[440px] flex-col border-l border-ink-200 bg-white shadow-[-16px_0_40px_rgb(0_0_0/0.08)] min-[900px]:inset-y-2.5 min-[900px]:right-2.5 min-[900px]:rounded-xl min-[900px]:border"
    >
      <div className="flex items-start gap-3 border-b border-ink-100 px-5 py-4">
        <Initiaal naam={r.naam} className="h-[38px] w-[38px] rounded-[10px] text-sm" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[17px] font-bold tracking-[-0.02em] text-ink-900">{r.naam}</h2>
          <p className="truncate text-[13px] text-ink-500">
            {[r.sub, SOORT_LABEL[r.soort]].filter(Boolean).join(" · ")}
          </p>
        </div>
        <Link href={r.href} title="Volledig openen" className={ICOON}><Maximize2 /></Link>
        <button type="button" onClick={sluit} title="Sluiten (Esc)" className={ICOON}><X /></button>
      </div>
      <div className="flex items-center gap-1.5 border-b border-ink-100 px-5 py-3">
        {r.contractId && (
          <Link href={`/contracten/${r.contractId}/print`} target="_blank" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Printer className="h-4 w-4" /> Printen
          </Link>
        )}
        {r.nieuwHref && (
          <Link href={r.nieuwHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <FilePlus2 className="h-4 w-4" /> Nieuw contract
          </Link>
        )}
        <Link href={r.href} className={buttonVariants({ size: "sm", className: "ml-auto" })}>
          {r.contractId ? "Open contract" : "Open dossier"} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <Pil toon={st.toon}>{st.label}</Pil>
          <Pil toon={per.toon}>{per.label}</Pil>
        </div>

        <div>
          <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Contract</p>
          <Eigenschap icoon={<Hash />} label="Nummer">{r.nummer}</Eigenschap>
          <Eigenschap icoon={<Briefcase />} label="Klant / project">{r.klant}</Eigenschap>
          <Eigenschap icoon={<Wallet />} label={r.soort === "personeel" ? "Salaris p/m" : "Dagtarief"}>{tarief}</Eigenschap>
          <Eigenschap icoon={<CalendarDays />} label="Start">{r.start ? formatDate(r.start) : null}</Eigenschap>
          <Eigenschap icoon={<CalendarDays />} label="Einde">
            {r.eind ? formatDate(r.eind) : r.duur?.trim() || null}
          </Eigenschap>
        </div>

        {r.soort !== "personeel" && (
          <div>
            <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Opdrachtnemer</p>
            <Eigenschap icoon={<Building2 />} label="Bedrijf">{r.sub}</Eigenschap>
            <Eigenschap icoon={<Landmark />} label="KvK">{r.kvk}</Eigenschap>
            <Eigenschap icoon={<Percent />} label="Soort">{SOORT_LABEL[r.soort]}</Eigenschap>
          </div>
        )}

        <div>
          <p className="mb-2 flex items-center gap-2 text-[14px] font-bold text-ink-900">
            Dossierstukken
            {mist.length > 0 ? (
              <span className="font-semibold text-amber-700">{mist.length} ontbreekt</span>
            ) : (
              <span className="font-semibold text-emerald-700">compleet</span>
            )}
          </p>
          {mist.length > 0 && (
            <p className="mb-2 rounded-[10px] border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-[13px] text-ink-700">
              Nog nodig: {mist.join(" · ")}
            </p>
          )}
          {r.bestanden.length === 0 ? (
            <p className="rounded-[10px] border border-dashed border-ink-200 px-4 py-5 text-center text-[13px] text-ink-500">
              Nog niets geüpload.
            </p>
          ) : (
            <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200">
              {r.bestanden.map((b) => (
                <li key={b.id}>
                  <a
                    href={b.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-[42px] items-center gap-3 px-3 text-[13px] hover:bg-ink-50"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-ink-400" />
                    <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">{b.titel}</span>
                    <span className="text-[11.5px] text-ink-400">{b.soort}</span>
                    <span className="text-ink-400 tabular-nums">{formatDate(b.wanneer)}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-ink-400" />
                  </a>
                </li>
              ))}
            </ul>
          )}
          {r.uploadHref && (
            <Link
              href={r.uploadHref}
              className={buttonVariants({ variant: "outline", size: "sm", className: "mt-2" })}
            >
              <Upload className="h-4 w-4" /> Bestand uploaden
            </Link>
          )}
        </div>
      </div>
    </aside>
  );
}
