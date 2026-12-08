"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search, Plus, Download, Phone, Mail, ArrowRight, Maximize2, X, ArrowDown, ArrowUp, User, Clock, Receipt,
} from "lucide-react";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Initiaal, Pil, Weergaven, Eigenschap } from "@/components/ui/lijst";
import { WEERGAVEN, inWeergave, klantStatus, sinds, naarCsv, domein, type KlantLijstRij, type Weergave } from "@/lib/klanten-lijst";

type Sleutel = "companyName" | "city" | "omzetJaar" | "openstaand" | "laatsteContact";
const KOLOMMEN: { k: Sleutel; label: string; rechts?: boolean }[] = [
  { k: "companyName", label: "Bedrijf" },
  { k: "city", label: "Plaats" },
  { k: "omzetJaar", label: "Omzet", rechts: true },
  { k: "openstaand", label: "Openstaand", rechts: true },
  { k: "laatsteContact", label: "Laatste contact" },
];

const TH = "sticky top-0 z-[1] h-9 border-b border-ink-200 bg-white px-3 text-left text-[11.5px] font-semibold whitespace-nowrap text-ink-500";
const TD = "h-[46px] border-b border-ink-100 px-3 whitespace-nowrap";
const ICOON = "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";

function geld(n: number) {
  return n > 0.005 ? formatCurrency(n) : <span className="text-ink-300">€ 0</span>;
}

function download(rijen: KlantLijstRij[]) {
  const url = URL.createObjectURL(new Blob([naarCsv(rijen)], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "klanten.csv" });
  a.click();
  URL.revokeObjectURL(url);
}

/** Klantenlijst v2: weergaven, zoeken, sorteren, selecteren + export, klik = snel-paneel. */
export function KlantenTable({ klanten, jaar }: { klanten: KlantLijstRij[]; jaar: number }) {
  const router = useRouter();
  const [weergave, setWeergave] = useState<Weergave>("alle");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ k: Sleutel; op: boolean }>({ k: "omzetJaar", op: false });
  const [gekozen, setGekozen] = useState<Set<string>>(new Set());
  const [peekId, setPeekId] = useState<string | null>(null);
  const zoekRef = useRef<HTMLInputElement>(null);

  // "/" springt naar zoeken, Esc sluit het snel-paneel.
  useEffect(() => {
    const toets = (e: KeyboardEvent) => {
      const inVeld = (e.target as HTMLElement).closest("input,textarea,select");
      if (e.key === "/" && !inVeld) {
        e.preventDefault();
        zoekRef.current?.focus();
      }
      if (e.key === "Escape") setPeekId(null);
    };
    document.addEventListener("keydown", toets);
    return () => document.removeEventListener("keydown", toets);
  }, []);

  const term = q.trim().toLowerCase();
  const zichtbaar = useMemo(() => {
    const r = klanten.filter(
      (c) =>
        inWeergave(c, weergave) &&
        (!term || [c.companyName, c.city, c.contactName, c.website].some((v) => (v ?? "").toLowerCase().includes(term))),
    );
    const dir = sort.op ? 1 : -1;
    return r.sort((a, b) => {
      const va = a[sort.k] ?? "";
      const vb = b[sort.k] ?? "";
      const p = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "nl");
      // Gelijk? Klanten met lopend werk eerst, dan A→Z.
      return p !== 0 ? p * dir : b.lopend.length - a.lopend.length || a.companyName.localeCompare(b.companyName, "nl");
    });
  }, [klanten, weergave, term, sort]);

  const peek = klanten.find((c) => c.id === peekId) ?? null;
  const alles = zichtbaar.length > 0 && zichtbaar.every((c) => gekozen.has(c.id));
  const kies = (id: string) =>
    setGekozen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className="relative">
      {/* Kop */}
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-3.5">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            Klanten <span className="font-semibold text-ink-300">{klanten.length}</span>
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-500">Alle opdrachtgevers. Klik op een rij voor het snel-paneel.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => download(zichtbaar)} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Download className="h-4 w-4" /> Excel
          </button>
          <Link href="/klanten/nieuw" className={buttonVariants({ size: "sm" })}>
            <Plus className="h-4 w-4" /> Klant
          </Link>
        </div>
      </div>

      {/* Werkbalk */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-6 pb-3">
        <Weergaven
          opties={WEERGAVEN.map((w) => ({ ...w, aantal: klanten.filter((c) => inWeergave(c, w.id)).length }))}
          actief={weergave}
          onKies={setWeergave}
        />
        <label className="flex h-8 w-full items-center gap-1.5 rounded-lg border border-ink-200 px-2.5 text-ink-400 focus-within:border-ink-400 sm:w-64">
          <Search className="h-4 w-4 shrink-0" />
          <input
            ref={zoekRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Zoek op naam, plaats, contact…"
            aria-label="Zoek klant"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink-900 outline-none placeholder:text-ink-400"
          />
          <kbd className="rounded border border-ink-200 px-1 font-mono text-[10.5px] text-ink-500">/</kbd>
        </label>
        {term && (
          <span className="text-[12.5px] text-ink-500">
            {zichtbaar.length} van {klanten.length}
          </span>
        )}
      </div>

      {/* Tabel */}
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-[13.5px]">
          <thead>
            <tr>
              <th className={cn(TH, "w-7 pl-6")}>
                <input
                  type="checkbox"
                  aria-label="Alles selecteren"
                  checked={alles}
                  onChange={() => setGekozen(alles ? new Set() : new Set(zichtbaar.map((c) => c.id)))}
                  className="h-[15px] w-[15px] accent-brand-600"
                />
              </th>
              {KOLOMMEN.slice(0, 2).map((c) => (
                <SortKop key={c.k} {...c} sort={sort} setSort={setSort} />
              ))}
              <th className={TH}>Status</th>
              {KOLOMMEN.slice(2).map((c) => (
                <SortKop key={c.k} {...c} label={c.k === "omzetJaar" ? `Omzet ${jaar}` : c.label} sort={sort} setSort={setSort} />
              ))}
              <th className={cn(TH, "pr-6")} />
            </tr>
          </thead>
          <tbody>
            {zichtbaar.map((c) => {
              const st = klantStatus(c);
              return (
                <tr
                  key={c.id}
                  onClick={() => setPeekId(c.id)}
                  onDoubleClick={() => router.push(`/klanten/${c.id}`)}
                  className={cn("group cursor-pointer", peekId === c.id ? "[&>td]:bg-brand-50" : "hover:[&>td]:bg-ink-50")}
                >
                  <td className={cn(TD, "w-7 pl-6")} onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`${c.companyName} selecteren`}
                      checked={gekozen.has(c.id)}
                      onChange={() => kies(c.id)}
                      className="h-[15px] w-[15px] accent-brand-600"
                    />
                  </td>
                  <td className={TD}>
                    <div className="flex items-center gap-2.5">
                      <Initiaal naam={c.companyName} />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-ink-900">{c.companyName}</div>
                        {c.website && <div className="truncate text-[12px] font-medium text-ink-400">{domein(c.website)}</div>}
                      </div>
                    </div>
                  </td>
                  <td className={cn(TD, "text-ink-700")}>{c.city ?? <span className="text-ink-300">—</span>}</td>
                  <td className={TD}>
                    <Pil toon={st.toon}>{st.label}</Pil>
                  </td>
                  <td className={cn(TD, "text-right tabular-nums")}>{geld(c.omzetJaar)}</td>
                  <td className={cn(TD, "text-right tabular-nums", c.openstaand > 0.005 && "font-semibold text-amber-700")}>{geld(c.openstaand)}</td>
                  <td className={cn(TD, "text-ink-500")}>{sinds(c.laatsteContact)}</td>
                  <td className={cn(TD, "w-[100px] pr-6 text-right")} onClick={(e) => e.stopPropagation()}>
                    {/* Vaste plekken: ontbreekt een actie, dan blijft de cel leeg en schuift er niets. */}
                    <span className="inline-grid grid-cols-3 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      {c.phone ? <a href={`tel:${c.phone}`} title="Bellen" className={ICOON}><Phone /></a> : <span />}
                      {c.email ? <a href={`mailto:${c.email}`} title="Mailen" className={ICOON}><Mail /></a> : <span />}
                      <Link href={`/klanten/${c.id}`} title="Dossier openen" className={ICOON}><ArrowRight /></Link>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {zichtbaar.length === 0 && (
          <p className="px-6 py-10 text-center text-[13.5px] text-ink-500">Geen klanten in deze weergave{term && ` voor “${q}”`}.</p>
        )}
      </div>

      <div className="flex h-10 items-center px-6 text-[12.5px] text-ink-500">
        {zichtbaar.length} van {klanten.length} · dubbelklik op een rij opent direct het dossier
      </div>

      {gekozen.size > 0 && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-[10px] bg-ink-900 py-1.5 pr-1.5 pl-3.5 text-[13px] font-semibold text-white shadow-[0_10px_30px_rgb(0_0_0/0.25)]">
          {gekozen.size} geselecteerd
          <button type="button" onClick={() => download(klanten.filter((c) => gekozen.has(c.id)))} className="flex h-7 items-center gap-1.5 rounded-md bg-white/10 px-2.5 hover:bg-white/20">
            <Download className="h-3.5 w-3.5" /> Excel
          </button>
          <button type="button" onClick={() => setGekozen(new Set())} aria-label="Selectie wissen" className="grid h-7 w-7 place-items-center rounded-md bg-white/10 hover:bg-white/20">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {peek && <SnelPaneel c={peek} jaar={jaar} sluit={() => setPeekId(null)} />}
    </div>
  );
}

function SortKop({
  k, label, rechts, sort, setSort,
}: {
  k: Sleutel; label: string; rechts?: boolean; sort: { k: Sleutel; op: boolean }; setSort: (s: { k: Sleutel; op: boolean }) => void;
}) {
  const aan = sort.k === k;
  const Pijl = sort.op ? ArrowUp : ArrowDown;
  return (
    <th className={cn(TH, rechts && "text-right")} aria-sort={aan ? (sort.op ? "ascending" : "descending") : undefined}>
      <button
        type="button"
        onClick={() => setSort(aan ? { k, op: !sort.op } : { k, op: k === "companyName" || k === "city" })}
        className={cn("inline-flex items-center gap-1", aan ? "text-ink-900" : "hover:text-ink-900")}
      >
        {label}
        {aan && <Pijl className="h-3 w-3 text-brand-600" />}
      </button>
    </th>
  );
}

function SnelPaneel({ c, jaar, sluit }: { c: KlantLijstRij; jaar: number; sluit: () => void }) {
  return (
    <aside
      aria-label={`Snel-paneel ${c.companyName}`}
      className="animate-dialog-in fixed inset-y-0 right-0 z-40 flex w-full max-w-[440px] flex-col border-l border-ink-200 bg-white shadow-[-16px_0_40px_rgb(0_0_0/0.08)] min-[900px]:inset-y-2.5 min-[900px]:right-2.5 min-[900px]:rounded-xl min-[900px]:border"
    >
      <div className="flex items-start gap-3 border-b border-ink-100 px-5 py-4">
        <Initiaal naam={c.companyName} className="h-[38px] w-[38px] rounded-[10px] text-sm" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[17px] font-bold tracking-[-0.02em] text-ink-900">{c.companyName}</h2>
          <p className="truncate text-[13px] text-ink-500">{[c.city, c.website && domein(c.website)].filter(Boolean).join(" · ") || "—"}</p>
        </div>
        <Link href={`/klanten/${c.id}`} title="Volledig openen" className={ICOON}><Maximize2 /></Link>
        <button type="button" onClick={sluit} title="Sluiten (Esc)" className={ICOON}><X /></button>
      </div>
      <div className="flex items-center gap-1.5 border-b border-ink-100 px-5 py-3">
        {c.phone && <a href={`tel:${c.phone}`} className={buttonVariants({ variant: "outline", size: "sm" })}><Phone className="h-4 w-4" />Bellen</a>}
        {c.email && <a href={`mailto:${c.email}`} className={buttonVariants({ variant: "outline", size: "sm" })}><Mail className="h-4 w-4" />Mailen</a>}
        <Link href={`/klanten/${c.id}`} className={buttonVariants({ size: "sm", className: "ml-auto" })}>
          Open dossier <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <div className="grid grid-cols-3 rounded-[10px] border border-ink-200">
          {[
            ["Actief", String(c.lopend.length)],
            [`Omzet ${jaar}`, c.omzetJaar > 0 ? formatCurrency(c.omzetJaar) : "€ 0"],
            ["Open", c.openstaand > 0 ? formatCurrency(c.openstaand) : "€ 0"],
          ].map(([l, v], i) => (
            <div key={l} className={cn("min-w-0 px-3.5 py-3", i > 0 && "border-l border-ink-200")}>
              <div className="text-[12px] font-semibold text-ink-500">{l}</div>
              <div className={cn("mt-1 truncate text-[17px] font-bold tracking-[-0.02em] tabular-nums", v === "€ 0" ? "text-ink-300" : "text-ink-900")}>{v}</div>
            </div>
          ))}
        </div>
        <div>
          <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Gegevens</p>
          <Eigenschap icoon={<User />} label="Contact">{c.contactName}</Eigenschap>
          <Eigenschap icoon={<Phone />} label="Telefoon">{c.phone}</Eigenschap>
          <Eigenschap icoon={<Receipt />} label="Factuurmail">{c.invoiceEmail}</Eigenschap>
          <Eigenschap icoon={<Clock />} label="Betaaltermijn">{`${c.paymentTermDays} dagen`}</Eigenschap>
        </div>
        <div>
          <p className="mb-2 text-[14px] font-bold text-ink-900">
            Lopend werk <span className="font-semibold text-ink-400">{c.lopend.length}</span>
          </p>
          {c.lopend.length === 0 ? (
            <p className="rounded-[10px] border border-dashed border-ink-200 px-4 py-5 text-center text-[13px] text-ink-500">Nu niemand aan het werk bij deze klant.</p>
          ) : (
            <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200">
              {c.lopend.map((p) => (
                <li key={p.id}>
                  <Link href={`/plaatsingen/${p.id}`} className="flex h-[42px] items-center gap-3 px-3 text-[13px] hover:bg-ink-50">
                    <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">{p.naam}</span>
                    <span className="truncate text-ink-500">{p.functie}</span>
                    <span className="text-ink-400 tabular-nums">{formatDate(p.sinds)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
