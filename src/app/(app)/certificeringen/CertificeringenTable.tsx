"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search, Phone, Mail, ArrowRight, Maximize2, X, ArrowDown, ArrowUp, Award, FileText, BellRing, Plus,
} from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Initiaal, Pil, Weergaven } from "@/components/ui/lijst";
import { NogNiet } from "@/app/(app)/facturatie/TestBron";
import { sinds } from "@/lib/lijst";
import {
  WEERGAVEN, inWeergave, vervalPil, vervalKolom, vervalRang, telling, soorten, zoekTekst, totalen,
  eerstvolgende, statusVan, type CertMapRij, type Weergave,
} from "@/lib/certificeringen-lijst";
import { sendCertificateReminder } from "./actions";

type Sleutel = "naam" | "aantal" | "verval" | "laatsteWijziging";

const TH = "sticky top-0 z-[1] h-9 border-b border-ink-200 bg-white px-3 text-left text-[11.5px] font-semibold whitespace-nowrap text-ink-500";
const TD = "h-[46px] border-b border-ink-100 px-3 whitespace-nowrap";
const ICOON = "grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 [&_svg]:h-[15px] [&_svg]:w-[15px]";
const CHIP = "rounded-full bg-ink-100 px-2 py-0.5 text-[11.5px] font-semibold text-ink-600";

function waarde(r: CertMapRij, k: Sleutel, nu: Date): string | number {
  if (k === "aantal") return r.certificaten.length;
  if (k === "verval") return vervalRang(r, nu);
  return r[k] ?? "";
}

/**
 * Certificeringenlijst v2: één rij per persoon (de oude "map"), met weergaven
 * voor wat bijna of al verlopen is, zoeken, sorteren, klik = snel-paneel met
 * alle certificaten en dubbelklik = de map zelf. Certificaten toevoegen loopt
 * via een POST en is in v2 dood (`NogNiet`).
 */
export function CertificeringenTable({ mappen, nu: nuIso }: { mappen: CertMapRij[]; nu: string }) {
  const router = useRouter();
  const [weergave, setWeergave] = useState<Weergave>("alle");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ k: Sleutel; op: boolean }>({ k: "verval", op: true });
  const [peekId, setPeekId] = useState<string | null>(null);
  const zoekRef = useRef<HTMLInputElement>(null);

  // De peildatum komt van de server, zodat server en client dezelfde pillen tonen.
  const nu = useMemo(() => new Date(nuIso), [nuIso]);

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
    const r = mappen.filter((m) => inWeergave(m, weergave, nu) && (!term || zoekTekst(m).includes(term)));
    const dir = sort.op ? 1 : -1;
    return r.sort((a, b) => {
      const va = waarde(a, sort.k, nu);
      const vb = waarde(b, sort.k, nu);
      const p = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "nl");
      // Gelijk? Het meest urgente certificaat eerst, dan A→Z.
      return p !== 0 ? p * dir : vervalRang(a, nu) - vervalRang(b, nu) || a.naam.localeCompare(b.naam, "nl");
    });
  }, [mappen, weergave, term, sort, nu]);

  const peek = mappen.find((m) => m.id === peekId) ?? null;
  const som = useMemo(() => totalen(mappen, nu), [mappen, nu]);

  return (
    <div className="relative">
      {/* Kop */}
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-3.5">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            Certificeringen <span className="font-semibold text-ink-300">{mappen.length}</span>
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-500">
            {som.totaal} certifica{som.totaal === 1 ? "at" : "ten"} over {mappen.length} dossiers
            {som.binnenkort > 0 && <> · <span className="font-semibold text-amber-700">{som.binnenkort} verloopt binnenkort</span></>}
            {som.verlopen > 0 && <> · <span className="font-semibold text-red-700">{som.verlopen} verlopen</span></>}
            {" · klik op een rij voor het snel-paneel."}
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <NogNiet title="Certificaten toevoegen komt bij de livegang (v2 is alleen-lezen).">
            <Plus className="h-4 w-4" /> Certificaat
          </NogNiet>
        </div>
      </div>

      {/* Werkbalk */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-6 pb-3">
        <Weergaven
          opties={WEERGAVEN.map((w) => ({ ...w, aantal: mappen.filter((m) => inWeergave(m, w.id, nu)).length }))}
          actief={weergave}
          onKies={setWeergave}
        />
        <label className="flex h-8 w-full items-center gap-1.5 rounded-lg border border-ink-200 px-2.5 text-ink-400 focus-within:border-ink-400 sm:w-64">
          <Search className="h-4 w-4 shrink-0" />
          <input
            ref={zoekRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Zoek op naam of certificaat…"
            aria-label="Zoek medewerker of certificaat"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink-900 outline-none placeholder:text-ink-400"
          />
          <kbd className="rounded border border-ink-200 px-1 font-mono text-[10.5px] text-ink-500">/</kbd>
        </label>
        {term && (
          <span className="text-[12.5px] text-ink-500">
            {zichtbaar.length} van {mappen.length}
          </span>
        )}
      </div>

      {/* Tabel */}
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-[13.5px]">
          <thead>
            <tr>
              <SortKop k="naam" label="Medewerker" pl6 sort={sort} setSort={setSort} />
              <SortKop k="aantal" label="Certificaten" rechts sort={sort} setSort={setSort} />
              <SortKop k="verval" label="Eerstvolgende vervaldatum" sort={sort} setSort={setSort} />
              <th className={TH}>Soorten</th>
              <SortKop k="laatsteWijziging" label="Laatste wijziging" sort={sort} setSort={setSort} />
              <th className={cn(TH, "pr-6")} />
            </tr>
          </thead>
          <tbody>
            {zichtbaar.map((m) => {
              const pil = vervalKolom(m, nu);
              const soort = soorten(m);
              const eerstIso = eerstvolgende(m);
              const eerst = m.certificaten.find((c) => c.vervalt === eerstIso);
              return (
                <tr
                  key={m.id}
                  onClick={() => setPeekId(m.id)}
                  onDoubleClick={() => router.push(m.href)}
                  className={cn("group cursor-pointer", peekId === m.id ? "[&>td]:bg-brand-50" : "hover:[&>td]:bg-ink-50")}
                >
                  <td className={cn(TD, "pl-6")}>
                    <div className="flex items-center gap-2.5">
                      <Initiaal naam={m.naam} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-semibold text-ink-900">{m.naam}</span>
                          {m.eigen && (
                            <span className="shrink-0 rounded bg-ink-100 px-1.5 text-[9.5px] font-bold tracking-wide text-ink-500 uppercase">
                              eigen medewerker
                            </span>
                          )}
                        </div>
                        {m.functie && <div className="truncate text-[12px] font-medium text-ink-400">{m.functie}</div>}
                      </div>
                    </div>
                  </td>
                  <td className={cn(TD, "text-right tabular-nums")}>
                    {m.certificaten.length > 0 ? m.certificaten.length : <span className="text-ink-300">0</span>}
                  </td>
                  <td className={TD} title={eerst?.vervalt ? `${eerst.naam} · ${formatDate(eerst.vervalt)}` : undefined}>
                    <Pil toon={pil.toon}>{pil.label}</Pil>
                  </td>
                  <td className={cn(TD, "max-w-[280px]")}>
                    {soort.chips.length === 0 ? (
                      <span className="text-ink-300">—</span>
                    ) : (
                      <span className="flex items-center gap-1">
                        {soort.chips.map((c) => (
                          <span key={c} className={CHIP}>{c}</span>
                        ))}
                        {soort.rest > 0 && <span className="text-[11.5px] font-semibold text-ink-400">+{soort.rest}</span>}
                      </span>
                    )}
                  </td>
                  <td className={cn(TD, "text-ink-500")}>{sinds(m.laatsteWijziging)}</td>
                  <td className={cn(TD, "w-[100px] pr-6 text-right")} onClick={(e) => e.stopPropagation()}>
                    {/* Vaste plekken: ontbreekt een actie, dan blijft de cel leeg en schuift er niets. */}
                    <span className="inline-grid grid-cols-3 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      {m.telefoon ? <a href={`tel:${m.telefoon}`} title="Bellen" className={ICOON}><Phone /></a> : <span />}
                      {m.email ? <a href={`mailto:${m.email}`} title="Mailen" className={ICOON}><Mail /></a> : <span />}
                      <Link href={m.href} title={m.eigen ? "Personeelsdossier openen" : "Map openen"} className={ICOON}>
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
            Geen dossiers in deze weergave{term && ` voor “${q}”`}.
          </p>
        )}
      </div>

      <div className="flex h-10 items-center px-6 text-[12.5px] text-ink-500">
        {zichtbaar.length} van {mappen.length} · dubbelklik op een rij opent direct de map
      </div>

      {peek && <SnelPaneel m={peek} nu={nu} sluit={() => setPeekId(null)} />}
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
        onClick={() => setSort(aan ? { k, op: !sort.op } : { k, op: k === "naam" || k === "verval" })}
        className={cn("inline-flex items-center gap-1", aan ? "text-ink-900" : "hover:text-ink-900")}
      >
        {label}
        {aan && <Pijl className="h-3 w-3 text-brand-600" />}
      </button>
    </th>
  );
}

function SnelPaneel({ m, nu, sluit }: { m: CertMapRij; nu: Date; sluit: () => void }) {
  const t = telling(m, nu);
  // Het meest urgente certificaat bovenaan; zonder einddatum onderaan.
  const certs = [...m.certificaten].sort((a, b) => (a.vervalt ?? "9999").localeCompare(b.vervalt ?? "9999"));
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
            {[m.functie, m.eigen ? "Eigen medewerker" : null].filter(Boolean).join(" · ") || "—"}
          </p>
        </div>
        <Link href={m.href} title="Volledig openen" className={ICOON}><Maximize2 /></Link>
        <button type="button" onClick={sluit} title="Sluiten (Esc)" className={ICOON}><X /></button>
      </div>
      <div className="flex items-center gap-1.5 border-b border-ink-100 px-5 py-3">
        {m.telefoon && (
          <a href={`tel:${m.telefoon}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Phone className="h-4 w-4" /> Bellen
          </a>
        )}
        {m.email && (
          <a href={`mailto:${m.email}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Mail className="h-4 w-4" /> Mailen
          </a>
        )}
        <Link href={m.href} className={buttonVariants({ size: "sm", className: "ml-auto" })}>
          {m.eigen ? "Open dossier" : "Open map"} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <div className="grid grid-cols-3 rounded-[10px] border border-ink-200">
          {(
            [
              { l: "Geldig", v: String(t.geldig), leeg: t.geldig === 0 },
              { l: "Verloopt", v: String(t.binnenkort), leeg: t.binnenkort === 0 },
              { l: "Verlopen", v: String(t.verlopen), leeg: t.verlopen === 0 },
            ] as const
          ).map((k, i) => (
            <div key={k.l} className={cn("min-w-0 px-3.5 py-3", i > 0 && "border-l border-ink-200")}>
              <div className="text-[12px] font-semibold text-ink-500">{k.l}</div>
              <div className={cn("mt-1 truncate text-[17px] font-bold tracking-[-0.02em] tabular-nums", k.leeg ? "text-ink-300" : "text-ink-900")}>
                {k.v}
              </div>
            </div>
          ))}
        </div>

        <div>
          <p className="mb-2 flex items-center gap-2 text-[14px] font-bold text-ink-900">
            Certificaten <span className="font-semibold text-ink-400">{t.totaal}</span>
            {t.zonderDatum > 0 && (
              <span className="text-[12px] font-medium text-ink-400">{t.zonderDatum} zonder einddatum</span>
            )}
          </p>
          {certs.length === 0 ? (
            <p className="rounded-[10px] border border-dashed border-ink-200 px-4 py-5 text-center text-[13px] text-ink-500">
              Nog geen certificaten in dit dossier.
            </p>
          ) : (
            <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200">
              {certs.map((c) => {
                const pil = vervalPil(c.vervalt, nu);
                const st = statusVan(c.vervalt, nu);
                // Herinneren kan alleen bij gedetacheerd personeel: eigen medewerkers
                // hebben hun diploma's in het personeelsdossier, daar zit geen mailactie.
                const herinneren = !m.eigen && (st === "expiring" || st === "expired");
                return (
                  <li key={c.id} className="flex items-center gap-2.5 px-3 py-2.5 text-[13px]">
                    <Award className="h-4 w-4 shrink-0 text-ink-400" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-ink-900">{c.naam}</p>
                      <p className="truncate text-[12px] text-ink-400">
                        {[c.uitgever, c.nummer && `nr. ${c.nummer}`, c.vervalt && formatDate(c.vervalt)]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </p>
                    </div>
                    {c.herinnerd && (
                      <span title={`Herinnerd op ${formatDate(c.herinnerd)}`} className="text-ink-300">
                        <BellRing className="h-3.5 w-3.5" />
                      </span>
                    )}
                    {c.bestand && (
                      <span title="Er hangt een scan of PDF aan" className="text-ink-300">
                        <FileText className="h-3.5 w-3.5" />
                      </span>
                    )}
                    <Pil toon={pil.toon}>{pil.label}</Pil>
                    {/* Vaste plek voor de herinnering; is die er niet, dan blijft de plek leeg. */}
                    <span className="w-7 shrink-0 text-right">
                      {herinneren &&
                        (m.email ? (
                          <form action={sendCertificateReminder}>
                            <input type="hidden" name="id" value={c.id} />
                            <button type="submit" title="Herinnering mailen" className={ICOON}>
                              <Mail />
                            </button>
                          </form>
                        ) : (
                          <span title="Geen e-mailadres bekend" className="text-amber-600">
                            <Mail className="h-[15px] w-[15px]" />
                          </span>
                        ))}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
