"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search, ArrowDown, ArrowUp, Trash2, CalendarRange } from "lucide-react";
import { cn, formatDate, formatHours } from "@/lib/utils";
import { Initiaal, Pil, Weergaven } from "@/components/ui/lijst";
import { ConfirmSubmit } from "@/components/confirm-submit";
import {
  WEERGAVEN, inWeergave, periodePil, soortPil, zoekTekst, standaardOrde, totalen, dagenTot,
  type AfwezigRij, type Weergave,
} from "@/lib/afwezigheid-lijst";
import { deleteAbsence } from "./actions";

type Sleutel = "naam" | "soort" | "van" | "dagen";

const TH = "sticky top-0 z-[1] h-9 border-b border-ink-200 bg-white px-3 text-left text-[11.5px] font-semibold whitespace-nowrap text-ink-500";
const TD = "h-[46px] border-b border-ink-100 px-3 whitespace-nowrap";
const ICOON = "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";

function waarde(r: AfwezigRij, k: Sleutel, nu: Date): string | number {
  if (k === "van") return dagenTot(r.van, nu);
  if (k === "soort") return soortPil(r.soort).label;
  return r[k] ?? "";
}

/**
 * Afwezigheidslijst v2: weergaven met aantallen (alles, nu afwezig, gepland,
 * ziek), zoeken met "/", sorteerbare kolommen. Melden gebeurt in het formulier
 * boven de lijst; verwijderen staat per rij op een vaste plek.
 */
export function AfwezigheidTable({ rijen, nu: nuIso }: { rijen: AfwezigRij[]; nu: string }) {
  const [weergave, setWeergave] = useState<Weergave>("alle");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ k: Sleutel; op: boolean } | null>(null);
  const zoekRef = useRef<HTMLInputElement>(null);
  const nu = useMemo(() => new Date(nuIso), [nuIso]);

  // "/" springt naar zoeken.
  useEffect(() => {
    const toets = (e: KeyboardEvent) => {
      const inVeld = (e.target as HTMLElement).closest("input,textarea,select");
      if (e.key === "/" && !inVeld) {
        e.preventDefault();
        zoekRef.current?.focus();
      }
    };
    document.addEventListener("keydown", toets);
    return () => document.removeEventListener("keydown", toets);
  }, []);

  const term = q.trim().toLowerCase();
  const zichtbaar = useMemo(() => {
    const r = rijen.filter((x) => inWeergave(x, weergave, nu) && (!term || zoekTekst(x).includes(term)));
    // Geen kolom gekozen? Dan wie nu weg is bovenaan.
    if (!sort) return r.sort((a, b) => standaardOrde(a, b, nu));
    const dir = sort.op ? 1 : -1;
    return r.sort((a, b) => {
      const va = waarde(a, sort.k, nu);
      const vb = waarde(b, sort.k, nu);
      const p = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "nl");
      return p !== 0 ? p * dir : standaardOrde(a, b, nu);
    });
  }, [rijen, weergave, term, sort, nu]);

  const som = useMemo(() => totalen(rijen, nu), [rijen, nu]);

  return (
    <div className="relative">
      {/* Werkbalk */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-6 pb-3">
        <Weergaven
          opties={WEERGAVEN.map((w) => ({ ...w, aantal: rijen.filter((r) => inWeergave(r, w.id, nu)).length }))}
          actief={weergave}
          onKies={setWeergave}
        />
        <label className="flex h-8 w-full items-center gap-1.5 rounded-lg border border-ink-200 px-2.5 text-ink-400 focus-within:border-ink-400 sm:w-56">
          <Search className="h-4 w-4 shrink-0" />
          <input
            ref={zoekRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Zoek op collega of opmerking…"
            aria-label="Zoek afwezigheid"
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
        <table className="q4s-cards w-full border-separate border-spacing-0 text-[13.5px]">
          <thead>
            <tr>
              <SortKop k="naam" label="Collega" pl6 sort={sort} setSort={setSort} />
              <SortKop k="soort" label="Soort" sort={sort} setSort={setSort} />
              <SortKop k="van" label="Periode" sort={sort} setSort={setSort} />
              <th className={TH}>Status</th>
              <SortKop k="dagen" label="Dagen" rechts sort={sort} setSort={setSort} />
              <th className={cn(TH, "pr-6")} />
            </tr>
          </thead>
          <tbody>
            {zichtbaar.map((r) => {
              const soort = soortPil(r.soort);
              const per = periodePil(r, nu);
              return (
                <tr key={r.id} className="group hover:[&>td]:bg-ink-50">
                  <td data-label="Collega" className={cn(TD, "pl-6")}>
                    <div className="flex items-center gap-2.5">
                      <Initiaal naam={r.naam} />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-ink-900">{r.naam}</div>
                        {r.opmerking && <div className="truncate text-[12px] font-medium text-ink-400">{r.opmerking}</div>}
                      </div>
                    </div>
                  </td>
                  <td data-label="Soort" className={TD}>
                    <Pil toon={soort.toon}>{soort.label}</Pil>
                  </td>
                  <td data-label="Periode" className={cn(TD, "text-ink-700 tabular-nums")}>
                    <span className="flex items-center gap-1.5">
                      <CalendarRange className="h-3.5 w-3.5 shrink-0 text-ink-400" />
                      {formatDate(r.van)} – {formatDate(r.tot)}
                    </span>
                  </td>
                  <td data-label="Status" className={TD}>
                    <Pil toon={per.toon}>{per.label}</Pil>
                  </td>
                  <td data-label="Dagen" className={cn(TD, "text-right tabular-nums")}>
                    {r.dagen > 0 ? `${formatHours(r.dagen)} dg` : <span className="text-ink-300">—</span>}
                  </td>
                  <td className={cn(TD, "w-[64px] pr-6 text-right")}>
                    {/* Vaste plek voor verwijderen; ontbreekt die, dan blijft de cel leeg. */}
                    <span className="inline-flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <ConfirmSubmit
                        action={deleteAbsence}
                        id={r.id}
                        message={`Afwezigheid van ${r.naam} verwijderen?`}
                        trigger="icon"
                        icon={<Trash2 className="h-[15px] w-[15px]" />}
                        iconClassName={cn(ICOON, "hover:text-red-700")}
                      >
                        Verwijderen
                      </ConfirmSubmit>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {zichtbaar.length === 0 && (
          <p className="px-6 py-10 text-center text-[13.5px] text-ink-500">
            {rijen.length === 0
              ? "Niemand afwezig — er staat momenteel geen vakantie of verlof gepland."
              : `Niets in deze weergave${term ? ` voor “${q}”` : ""}.`}
          </p>
        )}
      </div>

      <div className="flex h-10 items-center px-6 text-[12.5px] text-ink-500">
        {zichtbaar.length} van {rijen.length} · {som.nu} nu afwezig · {formatHours(som.dagen)} dagen gepland
      </div>
    </div>
  );
}

function SortKop({
  k, label, rechts, pl6, sort, setSort,
}: {
  k: Sleutel;
  label: string;
  rechts?: boolean;
  pl6?: boolean;
  sort: { k: Sleutel; op: boolean } | null;
  setSort: (s: { k: Sleutel; op: boolean }) => void;
}) {
  const aan = sort?.k === k;
  const Pijl = sort?.op ? ArrowUp : ArrowDown;
  return (
    <th className={cn(TH, rechts && "text-right", pl6 && "pl-6")} aria-sort={aan ? (sort!.op ? "ascending" : "descending") : undefined}>
      <button
        type="button"
        onClick={() => setSort(aan ? { k, op: !sort!.op } : { k, op: true })}
        className={cn("inline-flex items-center gap-1", aan ? "text-ink-900" : "hover:text-ink-900")}
      >
        {label}
        {aan && <Pijl className="h-3 w-3 text-brand-600" />}
      </button>
    </th>
  );
}
