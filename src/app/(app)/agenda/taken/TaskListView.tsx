"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search, Check, ArrowDown, ArrowUp, Trash2, User } from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Select } from "@/components/ui/field";
import { Pil, Weergaven } from "@/components/ui/lijst";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { sinds } from "@/lib/lijst";
import {
  WEERGAVEN, inWeergave, deadlinePil, prioriteitPil, deadlineRang, prioriteitRang, zoekTekst,
  standaardOrde, totalen, type TaakRij, type Weergave,
} from "@/lib/taken-lijst";
import { toggleTask, deleteTask, reassignTask } from "./actions";
import type { Person } from "./AssigneeSelect";

type Sleutel = "titel" | "deadline" | "prioriteit" | "toegewezen" | "aangemaakt";

const TH = "sticky top-0 z-[1] h-9 border-b border-ink-200 bg-white px-3 text-left text-[11.5px] font-semibold whitespace-nowrap text-ink-500";
const TD = "h-[46px] border-b border-ink-100 px-3 whitespace-nowrap";
const ICOON = "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";

function waarde(r: TaakRij, k: Sleutel, nu: Date): string | number {
  if (k === "deadline") return deadlineRang(r, nu);
  if (k === "prioriteit") return prioriteitRang(r);
  return r[k] ?? "";
}

/** Ronde knop links: taak afronden of heropenen. */
function Klaar({ id, klaar }: { id: string; klaar: boolean }) {
  return (
    <form action={toggleTask}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        aria-label={klaar ? "Heropenen" : "Afronden"}
        title={klaar ? "Heropenen" : "Afronden"}
        className={cn(
          "flex h-5 w-5 items-center justify-center rounded-full border transition-colors",
          klaar
            ? "border-ink-900 bg-ink-900 text-white hover:bg-ink-700"
            : "border-ink-300 bg-white text-transparent hover:border-ink-500",
        )}
      >
        <Check className="h-3 w-3" strokeWidth={3} />
      </button>
    </form>
  );
}

/**
 * Takenlijst v2: weergaven met aantallen (open, vandaag, te laat, afgerond),
 * zoeken met "/", sorteerbare kolommen. Afronden, toewijzen en verwijderen
 * blijven in de rij staan — dat is het werk op dit scherm.
 */
export function TaskListView({
  rijen,
  people,
  nu: nuIso,
}: {
  rijen: TaakRij[];
  people: Person[];
  nu: string;
}) {
  const [weergave, setWeergave] = useState<Weergave>("open");
  const [q, setQ] = useState("");
  const [wie, setWie] = useState("");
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
    const r = rijen.filter(
      (x) =>
        inWeergave(x, weergave, nu) &&
        (!wie || (wie === "niemand" ? x.toegewezenId === null : x.toegewezenId === wie)) &&
        (!term || zoekTekst(x).includes(term)),
    );
    // Geen kolom gekozen? Dan de standaardorde: open eerst, dan wat het eerst moet.
    if (!sort) return r.sort((a, b) => standaardOrde(a, b, nu));
    const dir = sort.op ? 1 : -1;
    return r.sort((a, b) => {
      const va = waarde(a, sort.k, nu);
      const vb = waarde(b, sort.k, nu);
      const p = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "nl");
      return p !== 0 ? p * dir : standaardOrde(a, b, nu);
    });
  }, [rijen, weergave, wie, term, sort, nu]);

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
            placeholder="Zoek op taak of collega…"
            aria-label="Zoek taak"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink-900 outline-none placeholder:text-ink-400"
          />
          <kbd className="rounded border border-ink-200 px-1 font-mono text-[10.5px] text-ink-500">/</kbd>
        </label>
        <Select aria-label="Filter op collega" defaultValue={wie} onValueChange={setWie} className="w-48">
          <option value="">Iedereen</option>
          <option value="niemand">Niet toegewezen</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </Select>
        {(term || wie) && (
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
              <th className={cn(TH, "w-9 pl-6")} />
              <SortKop k="titel" label="Taak" sort={sort} setSort={setSort} />
              <SortKop k="deadline" label="Vervaldatum" sort={sort} setSort={setSort} />
              <SortKop k="prioriteit" label="Prioriteit" sort={sort} setSort={setSort} />
              <SortKop k="toegewezen" label="Toegewezen" sort={sort} setSort={setSort} />
              <SortKop k="aangemaakt" label="Aangemaakt" sort={sort} setSort={setSort} />
              <th className={cn(TH, "pr-6")} />
            </tr>
          </thead>
          <tbody>
            {zichtbaar.map((t) => {
              const deadline = deadlinePil(t, nu);
              const prio = prioriteitPil(t.prioriteit);
              return (
                <tr key={t.id} className={cn("group", t.klaar && "opacity-60", "hover:[&>td]:bg-ink-50")}>
                  <td className={cn(TD, "w-9 pl-6")}>
                    <Klaar id={t.id} klaar={t.klaar} />
                  </td>
                  <td className={cn(TD, "max-w-[360px]")}>
                    <span className={cn("block truncate font-semibold", t.klaar ? "text-ink-400 line-through" : "text-ink-900")}>
                      {t.titel}
                    </span>
                  </td>
                  <td className={TD} title={t.deadline ? formatDate(t.deadline) : undefined}>
                    <Pil toon={deadline.toon}>{deadline.label}</Pil>
                    {t.klaar && t.afgerondOp && (
                      <div className="text-[11.5px] text-ink-400 tabular-nums">{formatDate(t.afgerondOp)}</div>
                    )}
                  </td>
                  <td className={TD}>
                    <Pil toon={prio.toon}>{prio.label}</Pil>
                  </td>
                  <td className={cn(TD, "w-[230px]")}>
                    {/* Afgeronde taken niet meer herverdelen: alleen laten zien wie het deed. */}
                    {t.klaar ? (
                      t.toegewezen ? (
                        <span className="flex items-center gap-2 text-ink-500">
                          <Avatar name={t.toegewezen} size="xs" /> {t.toegewezen}
                        </span>
                      ) : (
                        <span className="text-ink-300">Niet toegewezen</span>
                      )
                    ) : (
                      <span className="flex items-center gap-2">
                        {t.toegewezen ? <Avatar name={t.toegewezen} size="xs" /> : <User className="h-4 w-4 shrink-0 text-ink-300" />}
                        <Select
                          aria-label={`Toewijzen: ${t.titel}`}
                          defaultValue={t.toegewezenId ?? ""}
                          onValueChange={(v) => reassignTask(t.id, v || null)}
                          className="w-40"
                        >
                          <option value="">Niet toegewezen</option>
                          {people.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </Select>
                      </span>
                    )}
                  </td>
                  <td className={cn(TD, "text-ink-500")}>{sinds(t.aangemaakt)}</td>
                  <td className={cn(TD, "w-[64px] pr-6 text-right")}>
                    {/* Vaste plek voor verwijderen; de rest van de rij doet het werk. */}
                    <span className="inline-flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <ConfirmSubmit
                        action={deleteTask}
                        id={t.id}
                        message={`Taak "${t.titel}" verwijderen?`}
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
              ? "Nog geen taken. Maak er een aan en wijs hem toe aan een collega."
              : `Geen taken in deze weergave${term ? ` voor “${q}”` : ""}.`}
          </p>
        )}
      </div>

      <div className="flex h-10 items-center px-6 text-[12.5px] text-ink-500">
        {zichtbaar.length} van {rijen.length} · {som.open} open
        {som.telaat > 0 && <> · <span className="font-semibold text-red-700">{som.telaat} te laat</span></>}
      </div>
    </div>
  );
}

function SortKop({
  k, label, sort, setSort,
}: {
  k: Sleutel;
  label: string;
  sort: { k: Sleutel; op: boolean } | null;
  setSort: (s: { k: Sleutel; op: boolean }) => void;
}) {
  const aan = sort?.k === k;
  const Pijl = sort?.op ? ArrowUp : ArrowDown;
  return (
    <th className={TH} aria-sort={aan ? (sort!.op ? "ascending" : "descending") : undefined}>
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
