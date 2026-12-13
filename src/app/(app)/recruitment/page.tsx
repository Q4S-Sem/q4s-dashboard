import type * as React from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, ChevronRight, ClipboardCheck, Kanban, Plus, Search, Timer } from "lucide-react";
import { db } from "@/lib/db";
import { buttonVariants } from "@/components/ui/button";
import { Initiaal, LIJST_ICOON as ICOON } from "@/components/ui/lijst";
import { DISCIPLINES, labelFor } from "@/lib/domain";
import { herkomst } from "@/lib/eu-herkomst";
import { startVandaagNL } from "@/lib/vandaag";
import { cn } from "@/lib/utils";
import type { Toon } from "@/lib/lijst";
import {
  doorlooptijd,
  faseBalken,
  nuDoen,
  trechter,
  vacaturesDieKandidatenNodigHebben,
  type NuDoenRij,
  type NuDoenSoort,
  type OverzichtInvoer,
} from "@/lib/recruitment-overzicht";

// ---------------------------------------------------------------------------
// RECRUITMENT → OVERZICHT: hoe staat alles ervoor.
//
//  1. De TRECHTER bovenaan: binnen → beoordelen → talentpool → gematcht →
//     pipeline → geplaatst. Elke tegel is een link naar de plek waar dat werk is.
//  2. NU DOEN (links, breed): één wachtrij met wat vandaag actie vraagt, op
//     urgentie, met per regel één knop naar de juiste plek.
//  3. PIPELINE PER FASE (rechts) als balkjes + de doorlooptijd binnen → geplaatst.
//  4. VACATURES DIE KANDIDATEN NODIG HEBBEN (rechts onder).
//
// Rekenen en sorteren doet de pure laag (src/lib/recruitment-overzicht.ts); hier
// staat alleen hoe het eruitziet en waar elke knop naartoe gaat.
//
// "Geplaatst" leest de gewonnen pipeline-kaarten met een kandidaat: dat is de
// recruitment-kant van een plaatsing (de Plaatsing zelf hangt aan een
// medewerker, niet aan de kandidaat — zie prisma/schema.prisma).
// ---------------------------------------------------------------------------

export const metadata = { title: "Overzicht" };
export const dynamic = "force-dynamic";

/** Hoeveel regels "Nu doen" en vacatures we meteen laten zien. */
const NU_DOEN_RIJEN = 12;
const VACATURE_RIJEN = 6;

const STIP: Record<Toon, string> = {
  rood: "bg-red-500",
  amber: "bg-amber-500",
  groen: "bg-emerald-500",
  grijs: "bg-ink-300",
};

/** De BadgeColor-tokens van een pipeline-fase als balkkleur. */
const BALK: Record<string, string> = {
  slate: "bg-ink-400", violet: "bg-violet-500", amber: "bg-amber-500", green: "bg-emerald-500",
  emerald: "bg-emerald-500", blue: "bg-blue-500", red: "bg-red-500", cyan: "bg-cyan-500",
};

const SOORT: Record<NuDoenSoort, { label: string; icoon: React.ReactNode }> = {
  beoordelen: { label: "Te beoordelen", icoon: <ClipboardCheck /> },
  stil: { label: "Pipeline", icoon: <Kanban /> },
  "zonder-match": { label: "Vacature", icoon: <Search /> },
  interview: { label: "Gesprek", icoon: <CalendarClock /> },
};

function Blok({
  titel,
  aantal,
  link,
  rechts,
  className,
  children,
}: {
  titel: string;
  aantal?: number;
  link?: { href: string; label: string };
  /** Kleine grijze regel rechts in de kop. */
  rechts?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("min-w-0 overflow-hidden rounded-[10px] border border-ink-200 bg-white", className)}>
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-ink-200 px-4">
        <h2 className="text-[14px] font-bold text-ink-900">
          {titel} {aantal !== undefined && <span className="font-semibold text-ink-400">{aantal}</span>}
        </h2>
        {rechts && <span className="ml-auto truncate text-[12px] text-ink-400">{rechts}</span>}
        {link && (
          <Link
            href={link.href}
            className={cn("flex items-center gap-1 text-[12.5px] font-semibold text-ink-500 hover:text-ink-900", !rechts && "ml-auto")}
          >
            {link.label} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

const Leeg = ({ children }: { children: React.ReactNode }) => (
  <p className="px-4 py-10 text-center text-[13px] text-ink-400">{children}</p>
);

export default async function OverzichtPage() {
  const nu = new Date();
  const dag0 = startVandaagNL(nu);
  const overmorgen = new Date(dag0.getTime() + 2 * 86_400_000);

  const [kandidaten, kaarten, gewonnen, fases, vacatures, interviews] = await Promise.all([
    // De hele pool: de trechter telt beide sporen bij elkaar op en het EU-filter
    // kijkt naar land + telefoonnummer, dus dat kan geen `count` zijn.
    db.candidate.findMany({
      select: {
        id: true, firstName: true, lastName: true, rating: true, discipline: true,
        location: true, phone: true, createdAt: true,
      },
    }),
    db.deal.findMany({
      where: { status: "OPEN", candidateId: { not: null } },
      orderBy: { updatedAt: "asc" },
      select: {
        id: true, title: true, company: true, candidateId: true, stageId: true, updatedAt: true,
        client: { select: { companyName: true } },
        stage: { select: { name: true } },
      },
    }),
    // Gewonnen kaarten met een kandidaat = geplaatst (deze maand + doorlooptijd).
    db.deal.findMany({
      where: { status: "WON", candidateId: { not: null } },
      select: { id: true, candidateId: true, closedAt: true, updatedAt: true },
    }),
    // De werkende fases van het bord: gewonnen en verloren zijn geen wachtrij
    // (gewonnen staat als eigen stap in de trechter).
    db.crmStage.findMany({
      where: { active: true, isWon: false, isLost: false },
      orderBy: { order: "asc" },
      select: { id: true, name: true, color: true },
    }),
    db.vacancy.findMany({
      where: { status: "PUBLISHED" },
      select: {
        id: true, title: true, discipline: true, companyName: true,
        client: { select: { companyName: true } },
        _count: { select: { matches: true } },
      },
    }),
    // De gesprekken van vandaag en morgen uit de agenda (afgezegde niet).
    db.calendarEvent.findMany({
      where: { type: "INTERVIEW", status: { not: "CANCELLED" }, start: { gte: dag0, lt: overmorgen } },
      orderBy: { start: "asc" },
      select: { id: true, title: true, start: true, candidateId: true, candidate: { select: { firstName: true, lastName: true } } },
    }),
  ]);

  const naam = new Map(kandidaten.map((c) => [c.id, `${c.firstName} ${c.lastName}`.trim()]));
  const binnenOp = new Map(kandidaten.map((c) => [c.id, c.createdAt.toISOString()]));

  const invoer: OverzichtInvoer = {
    kandidaten: kandidaten.map((c) => ({
      id: c.id,
      naam: naam.get(c.id) ?? "",
      rating: c.rating,
      herkomst: herkomst(c),
      discipline: c.discipline,
      binnen: c.createdAt.toISOString(),
    })),
    kaarten: kaarten.map((d) => ({
      id: d.id,
      titel: d.title,
      bedrijf: d.client?.companyName ?? (d.company.trim() || null),
      kandidaat: d.candidateId ? (naam.get(d.candidateId) ?? null) : null,
      faseId: d.stageId,
      faseNaam: d.stage.name,
      beweging: d.updatedAt.toISOString(),
    })),
    vacatures: vacatures.map((v) => ({
      id: v.id,
      titel: v.title,
      bedrijf: v.client?.companyName ?? (v.companyName?.trim() || null),
      discipline: v.discipline,
      matches: v._count.matches,
    })),
    interviews: interviews.map((e) => ({
      id: e.id,
      wat: e.candidate ? `${e.candidate.firstName} ${e.candidate.lastName}`.trim() : e.title,
      wanneer: e.start.toISOString(),
      kandidaatId: e.candidateId,
    })),
    plaatsingen: gewonnen.map((d) => ({
      id: d.id,
      binnen: d.candidateId ? (binnenOp.get(d.candidateId) ?? null) : null,
      geplaatst: (d.closedAt ?? d.updatedAt).toISOString(),
    })),
    fases: fases.map((f) => ({ id: f.id, naam: f.name, kleur: f.color })),
  };

  const tegels = trechter(invoer, nu);
  const taken = nuDoen(invoer, nu);
  const balken = faseBalken(invoer.kaarten, invoer.fases);
  const loop = doorlooptijd(invoer.plaatsingen);
  const zoekt = vacaturesDieKandidatenNodigHebben(invoer.vacatures);

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      {/* Kop */}
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-3.5">
        <div className="min-w-0">
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">Recruitment</h1>
          <p className="mt-1 text-[13.5px] text-ink-500">
            Hoe alles ervoor staat. Alle cv&rsquo;s komen binnen bij Beoordelen — al gefilterd op EU — en gaan daarna
            één richting op: talentpool, match op een vacature, pipeline, geplaatst.
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Link href="/kandidaten" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <ClipboardCheck className="h-4 w-4" /> Beoordelen
          </Link>
          <Link href="/kandidaten/nieuw" className={buttonVariants({ size: "sm" })}>
            <Plus className="h-4 w-4" /> Kandidaat
          </Link>
        </div>
      </div>

      {/* 1. De trechter */}
      <div className="px-6 pb-5">
        <nav
          aria-label="De flow: van binnen tot geplaatst"
          className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-ink-200 bg-ink-200 sm:grid-cols-3 xl:grid-cols-6"
        >
          {tegels.map((t, i) => (
            <Link
              key={t.id}
              href={t.href}
              className="group flex min-w-0 flex-col gap-1 bg-white px-4 py-3 transition-colors hover:bg-ink-50"
            >
              <span className="flex items-center gap-2 text-[12.5px] font-semibold text-ink-500">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink-100 text-[11px] text-ink-700 group-hover:bg-white">
                  {i + 1}
                </span>
                <span className="truncate">{t.label}</span>
                {i < tegels.length - 1 && (
                  <ChevronRight aria-hidden className="ml-auto hidden h-3.5 w-3.5 shrink-0 text-ink-300 xl:block" />
                )}
              </span>
              <span className={cn("text-[22px] leading-none font-semibold tabular-nums", t.aantal > 0 ? "text-ink-900" : "text-ink-300")}>
                {t.aantal}
              </span>
              <span className="truncate text-[12px] text-ink-400" title={t.hint}>
                {t.hint}
              </span>
            </Link>
          ))}
        </nav>
      </div>

      <div className="grid gap-5 px-6 pb-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* 2. Nu doen — op xl precies even hoog als de rechterkolom (eigenaar): het
            blok hangt absoluut in zijn gridcel en de lijst scrolt erbinnen. */}
        <div className="relative min-w-0 xl:min-h-[420px]">
        <Blok titel="Nu doen" aantal={taken.length} rechts="urgentste bovenaan" className="flex flex-col xl:absolute xl:inset-0">
          {taken.length === 0 ? (
            <Leeg>Niets blijft liggen: geen cv dat te lang wacht, geen stille kaart, geen vacature zonder kandidaat.</Leeg>
          ) : (
            <>
              <ul className="min-h-0 flex-1 divide-y divide-ink-100 overflow-y-auto">
                {taken.slice(0, NU_DOEN_RIJEN).map((t) => (
                  <Taak key={t.id} t={t} />
                ))}
              </ul>
              {taken.length > NU_DOEN_RIJEN && (
                <p className="shrink-0 border-t border-ink-100 px-4 py-2.5 text-[12.5px] text-ink-500">
                  Nog {taken.length - NU_DOEN_RIJEN} regels verder in de lijst —{" "}
                  <Link href="/kandidaten" className="font-semibold text-ink-700 underline hover:text-ink-900">
                    begin bij Beoordelen
                  </Link>
                  .
                </p>
              )}
            </>
          )}
        </Blok>
        </div>

        <div className="min-w-0 space-y-5">
          {/* 3. Pipeline per fase + doorlooptijd */}
          <Blok titel="Pipeline per fase" link={{ href: "/crm", label: "Naar het bord" }}>
            {balken.length === 0 ? (
              <Leeg>Er zijn nog geen fases ingericht.</Leeg>
            ) : (
              <ul className="space-y-2.5 px-4 py-3.5">
                {balken.map((b) => (
                  <li key={b.id}>
                    <Link href="/crm" className="block rounded-md px-1 py-0.5 -mx-1 hover:bg-ink-50">
                      <span className="flex items-baseline gap-2 text-[12.5px]">
                        <span className="truncate text-ink-700">{b.naam}</span>
                        <span className={cn("ml-auto font-semibold tabular-nums", b.aantal > 0 ? "text-ink-900" : "text-ink-300")}>
                          {b.aantal}
                        </span>
                      </span>
                      <span className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-ink-100">
                        <span
                          className={cn("block h-full rounded-full", BALK[b.kleur] ?? BALK.slate)}
                          style={{ width: `${Math.round(b.deel * 100)}%` }}
                        />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="flex items-center gap-2 border-t border-ink-100 px-4 py-2.5 text-[12.5px] text-ink-500">
              <Timer className="h-3.5 w-3.5 shrink-0 text-ink-400" />
              {loop.dagen === null ? (
                "Doorlooptijd binnen → geplaatst: nog niets om te meten."
              ) : (
                <>
                  Binnen → geplaatst:{" "}
                  <span className="font-semibold text-ink-900 tabular-nums">{loop.dagen} dagen</span> gemiddeld, over{" "}
                  {loop.aantal} {loop.aantal === 1 ? "plaatsing" : "plaatsingen"}.
                </>
              )}
            </p>
          </Blok>

          {/* 4. Vacatures die kandidaten nodig hebben */}
          <Blok
            titel="Vacatures die kandidaten nodig hebben"
            link={{ href: "/online/vacatures", label: "Alle vacatures" }}
          >
            {zoekt.length === 0 ? (
              <Leeg>Er staat geen vacature online.</Leeg>
            ) : (
              <ul className="divide-y divide-ink-100">
                {zoekt.slice(0, VACATURE_RIJEN).map((v) => (
                  <li key={v.id} className="flex items-center gap-3 px-4 py-2.5">
                    <Initiaal naam={v.titel} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold text-ink-900">{v.titel}</span>
                      <span className="block truncate text-[12.5px] text-ink-500">
                        {[v.bedrijf, v.discipline ? labelFor(DISCIPLINES, v.discipline) : null].filter(Boolean).join(" · ") ||
                          "geen opdrachtgever bekend"}
                      </span>
                    </span>
                    <span
                      className={cn("shrink-0 text-[12.5px] tabular-nums", v.matches > 0 ? "text-ink-700" : "text-red-600")}
                      title="Kandidaten uit de pool die aan deze vacature zijn gematcht"
                    >
                      {v.matches} {v.matches === 1 ? "match" : "matches"}
                    </span>
                    <Link href={`/vacatures/${v.id}`} title="Vacature openen" aria-label="Vacature openen" className={ICOON}>
                      <ArrowRight />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Blok>
        </div>
      </div>
    </div>
  );
}

/** Eén regel in Nu doen: stip, wat er is, waarom het nu moet, en één knop. */
function Taak({ t }: { t: NuDoenRij }) {
  const soort = SOORT[t.soort];
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <span aria-hidden className={cn("h-1.5 w-1.5 shrink-0 rounded-full", STIP[t.toon])} />
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-ink-100 text-ink-500 [&_svg]:h-3.5 [&_svg]:w-3.5">
        {soort.icoon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-semibold text-ink-900">{t.wat}</span>
        <span className="block truncate text-[12.5px] text-ink-500">
          {soort.label} · {t.waarom}
        </span>
      </span>
      <Link href={t.href} className={buttonVariants({ variant: "outline", size: "sm", className: "shrink-0" })}>
        {t.knop} <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </li>
  );
}
