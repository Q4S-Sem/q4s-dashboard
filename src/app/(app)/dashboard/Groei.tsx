import type { LucideIcon } from "lucide-react";
import { AlarmClock, Armchair, Award, Banknote, CalendarX, CheckCircle2, ChevronDown, Hourglass, TrendingDown } from "lucide-react";
import { db } from "@/lib/db";
import { CANDIDATE_AVAILABLE_VALUES, DISCIPLINES, disciplineValueOf, labelFor } from "@/lib/domain";
import { LAGE_MARGE_PCT, margePct, margePer, vakGroep, vraagAanbod } from "@/lib/groei";
import { computeTimesheetMoney, isDagtarief, UREN_PER_DAG } from "@/lib/toeslag";
import { cn, formatCurrency } from "@/lib/utils";

const DAG = 86_400_000;
const datum = (d: Date) => d.toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
const vakLabel = (v: string | null) => (v ? vakGroep(labelFor(DISCIPLINES, disciplineValueOf(v))) : "Niet ingevuld");
const som = (a: number[]) => a.reduce((x, y) => x + y, 0);

type Lek = { titel: string; uitleg: string; icoon: LucideIcon; waarde: string; rijen: { naam: string; info: string }[] };

/** Kansen & lekken: waar geld blijft liggen en waar ruimte zit om te groeien. Alleen lezen. */
export async function Groei() {
  const nu = new Date();
  const vandaag = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate());
  const over30 = new Date(vandaag.getTime() + 30 * DAG);
  const sinds90 = new Date(vandaag.getTime() - 90 * DAG);
  const persoon = { select: { firstName: true, lastName: true, discipline: true } };

  const [plaatsingen, staten, facturen, bank, certificaten, open, beschikbaar, nieuw, inPipeline, gewonnen, gestart] = await Promise.all([
    db.placement.findMany({
      where: { status: "ACTIVE", OR: [{ endDate: null }, { endDate: { gte: vandaag } }] },
      select: { chargeRate: true, costRate: true, rateUnit: true, currency: true, endDate: true, client: { select: { companyName: true } }, consultant: persoon },
    }),
    db.timesheet.findMany({
      where: { status: "APPROVED", invoiceLine: null },
      select: { weekStart: true, overtimeHours: true, kilometers: true, entries: { select: { date: true, hours: true } }, placement: { include: { consultant: persoon } } },
      orderBy: { weekStart: "asc" },
    }),
    db.invoice.findMany({
      where: { status: { in: ["SENT", "OVERDUE"] }, dueDate: { lt: vandaag } },
      select: { number: true, total: true, dueDate: true, client: { select: { companyName: true } } },
      orderBy: { dueDate: "asc" },
    }),
    db.consultant.findMany({ where: { active: true, placements: { none: { status: "ACTIVE" } } }, ...persoon }),
    db.certificate.findMany({
      where: { expiryDate: { lt: over30 }, consultant: { active: true, placements: { some: { status: "ACTIVE" } } } },
      select: { name: true, expiryDate: true, consultant: persoon },
      orderBy: { expiryDate: "asc" },
    }),
    db.deal.findMany({ where: { status: "OPEN", candidateId: null }, select: { title: true, company: true, discipline: true, positions: true, createdAt: true }, orderBy: { createdAt: "asc" } }),
    db.candidate.findMany({ where: { availability: { in: [...CANDIDATE_AVAILABLE_VALUES] }, rating: { not: "NIET_MEER" } }, select: { discipline: true } }),
    db.candidate.count({ where: { createdAt: { gte: sinds90 } } }),
    db.deal.count({ where: { candidateId: { not: null }, createdAt: { gte: sinds90 } } }),
    db.deal.count({ where: { candidateId: { not: null }, status: "WON", closedAt: { gte: sinds90 } } }),
    db.placement.count({ where: { status: { in: ["ACTIVE", "ENDED"] }, startDate: { gte: sinds90, lte: nu } } }),
  ]);

  const wie = (c: { firstName: string; lastName: string }) => `${c.firstName} ${c.lastName}`;
  const tarieven = plaatsingen
    .filter((p) => p.currency === "EUR")
    .map((p) => {
      const deel = isDagtarief(p) ? UREN_PER_DAG : 1;
      return { naam: wie(p.consultant), klant: p.client?.companyName ?? "Geen klant", vak: vakLabel(p.consultant.discipline), verkoop: p.chargeRate / deel, inkoop: p.costRate / deel };
    });
  const laag = tarieven.filter((p) => (margePct(p) ?? 100) < LAGE_MARGE_PCT).sort((a, b) => margePct(a)! - margePct(b)!);
  const zonderTarief = plaatsingen.length - tarieven.filter((p) => margePct(p) !== null).length;
  const omzet = staten.map((t) => ({ naam: wie(t.placement.consultant), week: t.weekStart, bedrag: computeTimesheetMoney(t, t.placement).sell.total }));
  const aflopend = plaatsingen.filter((p) => p.endDate && p.endDate < over30).sort((a, b) => a.endDate!.getTime() - b.endDate!.getTime());
  const oud = open.filter((d) => nu.getTime() - d.createdAt.getTime() > 30 * DAG);

  const lekken: Lek[] = [
    { titel: "Nog te factureren", uitleg: "Goedgekeurde uren zonder verkoopfactuur in dit dashboard, excl. btw", icoon: Hourglass, waarde: omzet.length ? formatCurrency(som(omzet.map((o) => o.bedrag))) : "", rijen: omzet.map((o) => ({ naam: `${o.naam} · week van ${datum(o.week)}`, info: formatCurrency(o.bedrag) })) },
    { titel: "Te laat betaald", uitleg: "Verkoopfacturen over de vervaldatum, incl. btw", icoon: Banknote, waarde: facturen.length ? formatCurrency(som(facturen.map((f) => f.total))) : "", rijen: facturen.map((f) => ({ naam: `${f.client.companyName} · ${f.number}`, info: `${formatCurrency(f.total)} · ${Math.floor((vandaag.getTime() - f.dueDate.getTime()) / DAG)} dagen` })) },
    { titel: "Lage marge", uitleg: `Plaatsingen onder ${LAGE_MARGE_PCT}% marge op het basistarief`, icoon: TrendingDown, waarde: `${laag.length}`, rijen: laag.map((p) => ({ naam: `${p.naam} · ${p.klant}`, info: `${formatCurrency(p.verkoop - p.inkoop)} p/u · ${margePct(p)!.toLocaleString("nl-NL")}%` })) },
    { titel: "Loopt binnen 30 dagen af", uitleg: "Verleng op tijd of zoek een nieuwe opdracht", icoon: CalendarX, waarde: `${aflopend.length}`, rijen: aflopend.map((p) => ({ naam: `${wie(p.consultant)} · ${p.client?.companyName ?? "geen klant"}`, info: datum(p.endDate!) })) },
    { titel: "Zonder opdracht", uitleg: "Actieve vakmensen zonder lopende plaatsing", icoon: Armchair, waarde: `${bank.length}`, rijen: bank.map((c) => ({ naam: wie(c), info: vakLabel(c.discipline) })) },
    { titel: "Vacatures te lang open", uitleg: "Meer dan 30 dagen zonder kandidaat", icoon: AlarmClock, waarde: `${oud.length}`, rijen: oud.map((d) => ({ naam: d.company ? `${d.title} · ${d.company}` : d.title, info: `${Math.floor((nu.getTime() - d.createdAt.getTime()) / DAG)} dagen` })) },
    { titel: "Certificaat verloopt", uitleg: "Van mensen die nu aan het werk zijn: verlopen of binnen 30 dagen", icoon: Award, waarde: `${certificaten.length}`, rijen: certificaten.map((c) => ({ naam: `${wie(c.consultant)} · ${c.name}`, info: c.expiryDate! < vandaag ? `verlopen ${datum(c.expiryDate!)}` : datum(c.expiryDate!) })) },
  ];
  const raak = lekken.filter((l) => l.rijen.length > 0);
  const goed = lekken.filter((l) => l.rijen.length === 0);

  const balans = vraagAanbod(open.map((d) => ({ vak: vakLabel(d.discipline), plekken: d.positions })), beschikbaar.map((k) => vakLabel(k.discipline)));
  const perKlant = new Map<string, number>();
  for (const p of plaatsingen) perKlant.set(p.client?.companyName ?? "Geen klant", (perKlant.get(p.client?.companyName ?? "Geen klant") ?? 0) + 1);
  const grootste = [...perKlant].sort((a, b) => b[1] - a[1])[0];
  const trechter = [["Nieuwe kandidaten", nieuw], ["In pipeline gezet", inPipeline], ["Gewonnen", gewonnen], ["Plaatsing gestart", gestart]] as const;
  const top = Math.max(1, ...trechter.map(([, n]) => n));

  return (
    <div className="space-y-8">
      <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">Kansen &amp; lekken</h1>

      <section aria-labelledby="lekken" className="space-y-3">
        <h2 id="lekken" className="text-base font-semibold text-ink-900">Hier lekt het</h2>
        <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {raak.map((l) => (
            <details key={l.titel} className="group rounded-xl border border-ink-200 bg-white open:border-ink-300">
              <summary className="flex cursor-pointer list-none items-start gap-3 rounded-xl p-4 hover:bg-ink-50 [&::-webkit-details-marker]:hidden">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600"><l.icoon aria-hidden className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-ink-600">{l.titel}</span>
                  <strong className="block text-2xl font-bold tracking-tight text-ink-900">{l.waarde}</strong>
                  <span className="mt-1 block text-[12.5px] leading-snug text-ink-500">{l.uitleg}</span>
                </span>
                <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-ink-400 transition-transform group-open:rotate-180" />
              </summary>
              <ul className="max-h-64 divide-y divide-ink-100 overflow-y-auto border-t border-ink-100 px-4 text-[13px]">
                {l.rijen.map((r, i) => (
                  <li key={i} className="flex justify-between gap-3 py-2"><span className="min-w-0 text-ink-900">{r.naam}</span><span className="shrink-0 text-ink-600">{r.info}</span></li>
                ))}
              </ul>
            </details>
          ))}
        </div>
        {goed.length > 0 && (
          <p className="flex items-start gap-2 text-[13px] text-ink-600"><CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> Geen meldingen: {goed.map((l) => l.titel.toLowerCase()).join(", ")}</p>
        )}
      </section>

      <section aria-labelledby="groei" className="space-y-3">
        <h2 id="groei" className="text-base font-semibold text-ink-900">Hier kun je groeien</h2>
        <div className="grid gap-3 xl:grid-cols-2">
          <Vak titel="Vraag en aanbod" sub="Open plekken tegenover beschikbare kandidaten, per vakgebied">
            {balans.length === 0 && <Leeg />}
            <ul className="max-h-80 space-y-4 overflow-y-auto pr-1">
              {balans.map((b) => {
                const max = Math.max(...balans.flatMap((x) => [x.plekken, x.mensen]), 1);
                const tekort = b.plekken - b.mensen;
                return (
                  <li key={b.vak}>
                    <div className="mb-1.5 flex justify-between gap-3 text-[13px]"><span className="font-medium text-ink-900">{b.vak}</span><span className={tekort > 0 ? "font-medium text-brand-700" : "text-ink-600"}>{tekort > 0 ? `${tekort} ${tekort === 1 ? "persoon" : "mensen"} tekort` : tekort < 0 ? `${-tekort} over: zoek opdrachten` : "In balans"}</span></div>
                    <Staaf label="Plekken" n={b.plekken} max={max} kleur="bg-brand-600" />
                    <Staaf label="Mensen" n={b.mensen} max={max} kleur="bg-ink-800" />
                  </li>
                );
              })}
            </ul>
          </Vak>
          <Vak titel="Van kandidaat naar plaatsing" sub="Aantallen in de laatste 90 dagen; niet per se dezelfde mensen">
            <ol className="space-y-2">
              {trechter.map(([label, n], i) => (
                <li key={label} className="flex items-center gap-3 text-[13px]">
                  <span className="w-32 shrink-0 text-ink-600">{label}</span>
                  <span className="h-10 flex-1 overflow-hidden rounded-md bg-ink-50"><span className={cn("block h-full rounded-md", ["bg-ink-800", "bg-ink-600", "bg-brand-500", "bg-emerald-500"][i])} style={{ width: `${(n / top) * 100}%` }} /></span>
                  <strong className="w-10 text-right text-lg font-bold text-ink-900">{n}</strong>
                </li>
              ))}
            </ol>
          </Vak>
          <Marge titel="Uurmarge per vakgebied" rijen={margePer(tarieven, "vak")} zonder={zonderTarief} />
          <Marge titel="Uurmarge per klant" rijen={margePer(tarieven, "klant")} zonder={zonderTarief} />
        </div>
        {grootste && <p className="text-[13px] text-ink-600">Grootste klant: <strong className="font-semibold text-ink-900">{grootste[0]}</strong> met {grootste[1]} van de {plaatsingen.length} lopende plaatsingen ({Math.round((grootste[1] / plaatsingen.length) * 100)}%).</p>}
      </section>
    </div>
  );
}

function Vak({ titel, sub, children }: { titel: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-ink-200 p-5">
      <h3 className="text-sm font-semibold text-ink-900">{titel}</h3>
      <p className="mb-4 text-[12.5px] text-ink-500">{sub}</p>
      {children}
    </section>
  );
}

const Leeg = () => <p className="py-8 text-center text-[13px] text-ink-500">Nog geen gegevens.</p>;

function Staaf({ label, n, max, kleur }: { label: string; n: number; max: number; kleur: string }) {
  return (
    <div className="mt-1 flex items-center gap-2 text-[12px] text-ink-600">
      <span className="w-14">{label}</span>
      <span className="h-2 flex-1 rounded-full bg-ink-100"><span className={cn("block h-full rounded-full", kleur)} style={{ width: `${(n / max) * 100}%` }} /></span>
      <span className="w-6 text-right font-semibold text-ink-900">{n}</span>
    </div>
  );
}

function Marge({ titel, rijen, zonder }: { titel: string; rijen: ReturnType<typeof margePer>; zonder: number }) {
  const max = Math.max(...rijen.map((r) => Math.abs(r.marge)), 1);
  return (
    <Vak titel={titel} sub={`Gemiddelde van lopende plaatsingen, zonder toeslagen${zonder ? ` · ${zonder} zonder compleet eurotarief niet meegeteld` : ""}`}>
      {rijen.length === 0 && <Leeg />}
      <ul className="max-h-72 space-y-3 overflow-y-auto pr-1">
        {rijen.map((r) => (
          <li key={r.naam} className="text-[13px]">
            <div className="mb-1 flex justify-between gap-3"><span className="min-w-0 truncate text-ink-900">{r.naam} <span className="text-ink-500">({r.aantal})</span></span><strong className="shrink-0 font-semibold text-ink-900">{formatCurrency(r.marge)}</strong></div>
            <span className="block h-2 rounded-full bg-ink-100"><span className={cn("block h-full rounded-full", r.marge < 0 ? "bg-red-600" : "bg-emerald-500")} style={{ width: `${(Math.abs(r.marge) / max) * 100}%` }} /></span>
          </li>
        ))}
      </ul>
    </Vak>
  );
}
