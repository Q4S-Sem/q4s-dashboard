"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search, Plus, Download, Phone, Mail, ArrowRight, Maximize2, X, ArrowDown, ArrowUp,
  Briefcase, Clock, CalendarDays, FileText, Building2,
} from "lucide-react";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Initiaal, Pil, Weergaven, Eigenschap } from "@/components/ui/lijst";
import { EMPLOYEE_DEPARTMENTS, EMPLOYEE_EMPLOYMENT_TYPES, labelFor } from "@/lib/domain";
import { sinds, downloadCsv } from "@/lib/lijst";
import {
  WEERGAVEN, inWeergave, medewerkerStatus, docSignaal, vakantiePct, huidigeKlant, zoekTekst, naarCsv,
  type MedewerkerLijstRij, type Weergave,
} from "@/lib/medewerkers-lijst";

type Sleutel = "naam" | "department" | "vakantieTaken" | "bonusJaar" | "beoordeling" | "laatsteActiviteit";

const TH = "sticky top-0 z-[1] h-9 border-b border-ink-200 bg-white px-3 text-left text-[11.5px] font-semibold whitespace-nowrap text-ink-500";
const TD = "h-[46px] border-b border-ink-100 px-3 whitespace-nowrap";
const ICOON = "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";

/** Sorteerwaarde per kolom: afdeling op label, lege beoordeling onderaan. */
function waarde(r: MedewerkerLijstRij, k: Sleutel): string | number {
  if (k === "department") return labelFor(EMPLOYEE_DEPARTMENTS, r.department);
  if (k === "beoordeling") return r.beoordeling ?? -1;
  return r[k] ?? "";
}

function geld(n: number) {
  return n > 0.005 ? formatCurrency(n) : <span className="text-ink-300">€ 0</span>;
}

/** Medewerkerslijst v2: weergaven, zoeken, sorteren, selecteren + export, klik = snel-paneel. */
export function MedewerkersTable({ medewerkers, jaar }: { medewerkers: MedewerkerLijstRij[]; jaar: number }) {
  const router = useRouter();
  const [weergave, setWeergave] = useState<Weergave>("alle");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ k: Sleutel; op: boolean }>({ k: "naam", op: true });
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
    const r = medewerkers.filter((m) => inWeergave(m, weergave) && (!term || zoekTekst(m).includes(term)));
    const dir = sort.op ? 1 : -1;
    return r.sort((a, b) => {
      const va = waarde(a, sort.k);
      const vb = waarde(b, sort.k);
      const p = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "nl");
      // Gelijk? Wie in dienst is eerst, dan A→Z.
      return p !== 0 ? p * dir : Number(b.actief) - Number(a.actief) || a.naam.localeCompare(b.naam, "nl");
    });
  }, [medewerkers, weergave, term, sort]);

  const peek = medewerkers.find((m) => m.id === peekId) ?? null;
  const alles = zichtbaar.length > 0 && zichtbaar.every((m) => gekozen.has(m.id));
  const kies = (id: string) =>
    setGekozen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const download = (rijen: MedewerkerLijstRij[]) => downloadCsv(naarCsv(rijen, jaar), "medewerkers.csv");

  return (
    <div className="relative">
      {/* Kop */}
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-3.5">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            Medewerkers <span className="font-semibold text-ink-300">{medewerkers.length}</span>
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-500">
            Het eigen Q4S-team: dossier, detachering, verlof en beoordeling. Klik op een rij voor het snel-paneel.
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => download(zichtbaar)} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Download className="h-4 w-4" /> Excel
          </button>
          <Link href="/medewerkers/nieuw" className={buttonVariants({ size: "sm" })}>
            <Plus className="h-4 w-4" /> Medewerker
          </Link>
        </div>
      </div>

      {/* Werkbalk */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-6 pb-3">
        <Weergaven
          opties={WEERGAVEN.map((w) => ({ ...w, aantal: medewerkers.filter((m) => inWeergave(m, w.id)).length }))}
          actief={weergave}
          onKies={setWeergave}
        />
        <label className="flex h-8 w-full items-center gap-1.5 rounded-lg border border-ink-200 px-2.5 text-ink-400 focus-within:border-ink-400 sm:w-64">
          <Search className="h-4 w-4 shrink-0" />
          <input
            ref={zoekRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Zoek op naam, functie, afdeling…"
            aria-label="Zoek medewerker"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink-900 outline-none placeholder:text-ink-400"
          />
          <kbd className="rounded border border-ink-200 px-1 font-mono text-[10.5px] text-ink-500">/</kbd>
        </label>
        {term && (
          <span className="text-[12.5px] text-ink-500">
            {zichtbaar.length} van {medewerkers.length}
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
                  onChange={() => setGekozen(alles ? new Set() : new Set(zichtbaar.map((m) => m.id)))}
                  className="h-[15px] w-[15px] accent-brand-600"
                />
              </th>
              <SortKop k="naam" label="Medewerker" sort={sort} setSort={setSort} />
              <SortKop k="department" label="Afdeling" sort={sort} setSort={setSort} />
              <th className={TH}>Status</th>
              <th className={TH}>Huidige klant</th>
              <th className={TH}>Documenten</th>
              <SortKop k="vakantieTaken" label={`Vakantie ${jaar}`} sort={sort} setSort={setSort} />
              <SortKop k="bonusJaar" label={`Bonus ${jaar}`} rechts sort={sort} setSort={setSort} />
              <SortKop k="beoordeling" label="Beoordeling" rechts sort={sort} setSort={setSort} />
              <SortKop k="laatsteActiviteit" label="Laatste activiteit" sort={sort} setSort={setSort} />
              <th className={cn(TH, "pr-6")} />
            </tr>
          </thead>
          <tbody>
            {zichtbaar.map((m) => {
              const st = medewerkerStatus(m);
              const doc = docSignaal(m.docs);
              const klant = huidigeKlant(m);
              return (
                <tr
                  key={m.id}
                  onClick={() => setPeekId(m.id)}
                  onDoubleClick={() => router.push(`/medewerkers/${m.id}`)}
                  className={cn(
                    "group cursor-pointer",
                    peekId === m.id ? "[&>td]:bg-brand-50" : "hover:[&>td]:bg-ink-50",
                    !m.actief && "opacity-60",
                  )}
                >
                  <td className={cn(TD, "w-7 pl-6")} onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`${m.naam} selecteren`}
                      checked={gekozen.has(m.id)}
                      onChange={() => kies(m.id)}
                      className="h-[15px] w-[15px] accent-brand-600"
                    />
                  </td>
                  <td className={TD}>
                    <div className="flex items-center gap-2.5">
                      <Initiaal naam={m.naam} />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-ink-900">{m.naam}</div>
                        {m.jobTitle && <div className="truncate text-[12px] font-medium text-ink-400">{m.jobTitle}</div>}
                      </div>
                    </div>
                  </td>
                  <td className={cn(TD, "text-ink-700")}>{labelFor(EMPLOYEE_DEPARTMENTS, m.department)}</td>
                  <td className={TD}>
                    <Pil toon={st.toon}>{st.label}</Pil>
                  </td>
                  <td className={cn(TD, "max-w-[200px] truncate text-ink-700")}>
                    {klant ?? <span className="text-ink-300">—</span>}
                  </td>
                  <td className={TD}>
                    <Pil toon={doc.toon}>{doc.label}</Pil>
                  </td>
                  <td className={TD}>
                    <div className="flex items-center gap-2">
                      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-ink-100">
                        <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${vakantiePct(m)}%` }} />
                      </span>
                      <span className="text-[12px] text-ink-500 tabular-nums">
                        {m.vakantieTaken}/{m.vakantieRecht} dgn
                      </span>
                    </div>
                  </td>
                  <td className={cn(TD, "text-right tabular-nums")}>{geld(m.bonusJaar)}</td>
                  <td className={cn(TD, "text-right font-semibold tabular-nums")}>
                    {m.beoordeling === null ? <span className="font-normal text-ink-300">—</span> : `${Math.round(m.beoordeling)}%`}
                  </td>
                  <td className={cn(TD, "text-ink-500")}>{sinds(m.laatsteActiviteit)}</td>
                  <td className={cn(TD, "w-[100px] pr-6 text-right")} onClick={(e) => e.stopPropagation()}>
                    {/* Vaste plekken: ontbreekt een actie, dan blijft de cel leeg en schuift er niets. */}
                    <span className="inline-grid grid-cols-3 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      {m.phone ? <a href={`tel:${m.phone}`} title="Bellen" className={ICOON}><Phone /></a> : <span />}
                      {m.email ? <a href={`mailto:${m.email}`} title="Mailen" className={ICOON}><Mail /></a> : <span />}
                      <Link href={`/medewerkers/${m.id}`} title="Dossier openen" className={ICOON}><ArrowRight /></Link>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {zichtbaar.length === 0 && (
          <p className="px-6 py-10 text-center text-[13.5px] text-ink-500">
            Geen medewerkers in deze weergave{term && ` voor “${q}”`}.
          </p>
        )}
      </div>

      <div className="flex h-10 items-center px-6 text-[12.5px] text-ink-500">
        {zichtbaar.length} van {medewerkers.length} · dubbelklik op een rij opent direct het dossier
      </div>

      {gekozen.size > 0 && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-[10px] bg-ink-900 py-1.5 pr-1.5 pl-3.5 text-[13px] font-semibold text-white shadow-[0_10px_30px_rgb(0_0_0/0.25)]">
          {gekozen.size} geselecteerd
          <button type="button" onClick={() => download(medewerkers.filter((m) => gekozen.has(m.id)))} className="flex h-7 items-center gap-1.5 rounded-md bg-white/10 px-2.5 hover:bg-white/20">
            <Download className="h-3.5 w-3.5" /> Excel
          </button>
          <button type="button" onClick={() => setGekozen(new Set())} aria-label="Selectie wissen" className="grid h-7 w-7 place-items-center rounded-md bg-white/10 hover:bg-white/20">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {peek && <SnelPaneel m={peek} jaar={jaar} sluit={() => setPeekId(null)} />}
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
        onClick={() => setSort(aan ? { k, op: !sort.op } : { k, op: k === "naam" || k === "department" })}
        className={cn("inline-flex items-center gap-1", aan ? "text-ink-900" : "hover:text-ink-900")}
      >
        {label}
        {aan && <Pijl className="h-3 w-3 text-brand-600" />}
      </button>
    </th>
  );
}

function SnelPaneel({ m, jaar, sluit }: { m: MedewerkerLijstRij; jaar: number; sluit: () => void }) {
  const doc = docSignaal(m.docs);
  return (
    <aside
      aria-label={`Snel-paneel ${m.naam}`}
      className="animate-dialog-in fixed inset-y-0 right-0 z-40 flex w-full max-w-[440px] flex-col border-l border-ink-200 bg-white shadow-[-16px_0_40px_rgb(0_0_0/0.08)] min-[900px]:inset-y-2.5 min-[900px]:right-2.5 min-[900px]:rounded-xl min-[900px]:border"
    >
      <div className="flex items-start gap-3 border-b border-ink-100 px-5 py-4">
        <Initiaal naam={m.naam} className="h-[38px] w-[38px] rounded-[10px] text-sm" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[17px] font-bold tracking-[-0.02em] text-ink-900">{m.naam}</h2>
          <p className="truncate text-[13px] text-ink-500">
            {[m.jobTitle, labelFor(EMPLOYEE_DEPARTMENTS, m.department)].filter(Boolean).join(" · ")}
          </p>
        </div>
        <Link href={`/medewerkers/${m.id}`} title="Volledig openen" className={ICOON}><Maximize2 /></Link>
        <button type="button" onClick={sluit} title="Sluiten (Esc)" className={ICOON}><X /></button>
      </div>
      <div className="flex items-center gap-1.5 border-b border-ink-100 px-5 py-3">
        {m.phone && <a href={`tel:${m.phone}`} className={buttonVariants({ variant: "outline", size: "sm" })}><Phone className="h-4 w-4" />Bellen</a>}
        {m.email && <a href={`mailto:${m.email}`} className={buttonVariants({ variant: "outline", size: "sm" })}><Mail className="h-4 w-4" />Mailen</a>}
        <Link href={`/medewerkers/${m.id}`} className={buttonVariants({ size: "sm", className: "ml-auto" })}>
          Open dossier <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <div className="grid grid-cols-3 rounded-[10px] border border-ink-200">
          {(
            [
              { l: "Vakantie", v: `${m.vakantieTaken}/${m.vakantieRecht}`, leeg: m.vakantieTaken === 0 },
              { l: `Bonus ${jaar}`, v: m.bonusJaar > 0 ? formatCurrency(m.bonusJaar) : "€ 0", leeg: m.bonusJaar <= 0 },
              { l: "Beoordeling", v: m.beoordeling === null ? "—" : `${Math.round(m.beoordeling)}%`, leeg: m.beoordeling === null },
            ] as const
          ).map((k, i) => (
            <div key={k.l} className={cn("min-w-0 px-3.5 py-3", i > 0 && "border-l border-ink-200")}>
              <div className="text-[12px] font-semibold text-ink-500">{k.l}</div>
              <div className={cn("mt-1 truncate text-[17px] font-bold tracking-[-0.02em] tabular-nums", k.leeg ? "text-ink-300" : "text-ink-900")}>{k.v}</div>
            </div>
          ))}
        </div>
        <div>
          <p className="mb-1.5 text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">Kerngegevens</p>
          <Eigenschap icoon={<Mail />} label="E-mail">{m.email}</Eigenschap>
          <Eigenschap icoon={<Phone />} label="Telefoon">{m.phone}</Eigenschap>
          <Eigenschap icoon={<Briefcase />} label="Dienstverband">
            {labelFor(EMPLOYEE_EMPLOYMENT_TYPES, m.employmentType)}
          </Eigenschap>
          <Eigenschap icoon={<CalendarDays />} label="In dienst">
            {m.inDienst ? formatDate(m.inDienst) : null}
          </Eigenschap>
          {m.uitDienst && (
            <Eigenschap icoon={<CalendarDays />} label="Uit dienst">{formatDate(m.uitDienst)}</Eigenschap>
          )}
          <Eigenschap icoon={<Clock />} label="Uren per week">{`${m.urenPerWeek} u`}</Eigenschap>
        </div>
        <div>
          <p className="mb-2 flex items-center gap-2 text-[14px] font-bold text-ink-900">
            Documenten <span className="font-semibold text-ink-400">{m.docs.totaal}</span>
            <Link href={`/medewerkers/${m.id}/documenten`} className="ml-auto flex items-center gap-1 text-[12.5px] font-semibold text-ink-500 hover:text-ink-900">
              Openen <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </p>
          <div className="flex items-center gap-2.5 rounded-[10px] border border-ink-200 px-3.5 py-3">
            <FileText className="h-4 w-4 shrink-0 text-ink-400" />
            <Pil toon={doc.toon}>{doc.label}</Pil>
            <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink-500">
              {m.docs.verlopen + m.docs.bijna > 0
                ? "certificaat verloopt of is verlopen"
                : m.docs.totaal === 0
                  ? "nog niets in het dossier"
                  : "dossier is bij"}
            </span>
          </div>
        </div>
        <div>
          <p className="mb-2 text-[14px] font-bold text-ink-900">
            Lopende detachering <span className="font-semibold text-ink-400">{m.lopend.length}</span>
          </p>
          {m.lopend.length === 0 ? (
            <p className="rounded-[10px] border border-dashed border-ink-200 px-4 py-5 text-center text-[13px] text-ink-500">
              {m.actief ? "Werkt nu intern — niet gedetacheerd." : "Niet meer in dienst."}
            </p>
          ) : (
            <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200">
              {m.lopend.map((p) => (
                <li key={p.id}>
                  <Link href={`/plaatsingen/${p.id}`} className="flex h-[42px] items-center gap-3 px-3 text-[13px] hover:bg-ink-50">
                    <Building2 className="h-4 w-4 shrink-0 text-ink-400" />
                    <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">{p.klant ?? "Geen klant"}</span>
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
