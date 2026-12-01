import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownToLine,
  Banknote,
  CheckCircle2,
  Inbox,
  Send,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { PageHeader } from "@/components/ui/page-header";
import { PersoonVierkant } from "@/components/ui/persoon-vierkant";
import { SEGMENT_GROEP, buttonVariants, segmentVariants } from "@/components/ui/button";
import { db } from "@/lib/db";
import { type BadgeColor } from "@/lib/domain";
import { geldTegels, verdeelWeek } from "@/lib/facturatie-flow";
import {
  TEST_MARGE_REGELS,
  TEST_OPEN_VERKOOP,
  TEST_WEEK_ROWS,
  testPayables,
} from "@/lib/facturatie-testdata";
import { getWeekOverview, resolveWeek, verwerkDag, type WeekRow } from "@/lib/facturatie-week";
import { watMist } from "@/lib/facturatie-volgende";
import { payableReceivedInvoices, type PayableRow } from "@/lib/betalingen";
import { cn, formatCurrency, formatDate, formatHours } from "@/lib/utils";
import { ymd } from "@/lib/week-nav";
import { WeekStrip } from "../WeekStrip";

// ---------------------------------------------------------------------------
// "DEZE WEEK" — één scherm voor de hele week: Binnen → Controleren → Versturen
// → Betalen, met de drie geldtegels erboven.
//
// Dit scherm KIJKT alleen. Het heeft geen eigen server-actions: elke knop is
// een link naar het bestaande scherm waar die stap al bestaat (het dossier, de
// verkoopfactuur, de inkooplijst met de SEPA-export). Er wordt hier niets
// opgeslagen, verstuurd of betaald.
//
// Standaard staat de pagina in TESTMODUS: dan komen de regels uit
// src/lib/facturatie-testdata.ts en zijn alle knoppen dood. `?bron=echt` laat
// de echte week zien — nog steeds alleen lezen, alleen met werkende links.
//
// De verdeling over de kolommen en de bedragen komen uit de pure functies in
// src/lib/facturatie-flow.ts; hier wordt niets zelf uitgerekend.
// ---------------------------------------------------------------------------

export const metadata = { title: "Deze week" };
export const dynamic = "force-dynamic";

/** De twee dingen die nog uit de mailbox moeten komen. De latere stappen die
 *  `watMist` ook noemt (akkoord, versturen, betalen) horen in de kolommen
 *  ernaast — in "Binnen" gaat het alleen over wat de freelancer moet sturen. */
const INTAKE_STAPPEN = ["Urenstaat", "Factuur freelancer"];

/** Wat ontbreekt er nog bij deze persoon, als los lijstje woorden. */
function nogNodig(row: WeekRow): string[] {
  return watMist({
    timesheetOntvangen: row.timesheetOntvangen,
    factuurOntvangen: row.factuurOntvangen,
    factuurNvt: row.factuurNvt,
    vastgelegd: row.vastgelegd,
    inkoopStatus: null,
    verkoopStatus: null,
  }).filter((stap) => INTAKE_STAPPEN.includes(stap));
}

/**
 * Eén kolom: kop met icoon + teller, daaronder de regels. Leeg = één rustige
 * regel tekst, geen groot lege-staat-blok (vier kolommen naast elkaar moeten
 * compact blijven).
 */
function Kolom({
  nummer,
  titel,
  aantal,
  icon,
  toon,
  leeg,
  voet,
  children,
}: {
  nummer: number;
  titel: string;
  aantal: number;
  icon: React.ReactNode;
  toon: { bol: string; badge: BadgeColor };
  leeg: string;
  voet?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <Card className="flex min-w-0 flex-col overflow-hidden">
      <div className="flex items-center gap-2.5 border-b border-ink-100 px-4 py-3">
        <span
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full [&_svg]:h-3.5 [&_svg]:w-3.5",
            toon.bol,
          )}
        >
          {icon}
        </span>
        <h2 className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink-900">
          {nummer}. {titel}
        </h2>
        <Badge color={aantal === 0 ? "slate" : toon.badge}>{aantal}</Badge>
      </div>
      {aantal === 0 ? (
        <p className="px-4 py-6 text-[13px] text-ink-400">{leeg}</p>
      ) : (
        <ul className="min-w-0 divide-y divide-ink-100">{children}</ul>
      )}
      {voet && aantal > 0 && (
        <div className="mt-auto border-t border-ink-100 px-4 py-3">{voet}</div>
      )}
    </Card>
  );
}

/**
 * De knop van een regel. `href` is null in Testmodus (en bij een regel zonder
 * dossier): dan dezelfde knop, maar dood — zo blijft de lay-out gelijk en kan
 * er in Testmodus niets gebeuren.
 */
function Actie({ href, children }: { href: string | null; children: React.ReactNode }) {
  const stijl = buttonVariants({ variant: "outline", size: "sm" });
  if (!href) {
    return (
      <span aria-disabled="true" className={cn(stijl, "pointer-events-none opacity-40")}>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} className={stijl}>
      {children}
    </Link>
  );
}

/** Naam + onderregel, met het initialen-vierkantje ervoor. */
function Persoon({ naam, sub }: { naam: string; sub: React.ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <PersoonVierkant naam={naam} size="sm" />
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-medium text-ink-900">{naam}</span>
        <span className="block truncate text-xs text-ink-400">{sub}</span>
      </span>
    </span>
  );
}

/** De marge-regels van de echte week: de uren naast de tarieven van de plaatsing. */
async function margeVanPlaatsingen(rows: WeekRow[]) {
  const ids = rows.flatMap((r) => (r.placementId ? [r.placementId] : []));
  if (ids.length === 0) return [];
  const tarieven = await db.placement.findMany({
    where: { id: { in: ids } },
    select: { id: true, costRate: true, chargeRate: true },
  });
  const perPlaatsing = new Map(tarieven.map((t) => [t.id, t]));
  return rows.flatMap((r) => {
    const t = r.placementId ? perPlaatsing.get(r.placementId) : undefined;
    return t ? [{ uren: r.uren, costRate: t.costRate, chargeRate: t.chargeRate }] : [];
  });
}

export default async function DezeWeekPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; bron?: string }>;
}) {
  const sp = await searchParams;
  const echt = sp.bron === "echt";
  const now = new Date();

  // Zonder gekozen week: de verwerkweek = vorige week (net als "Week verwerken").
  const overzicht = echt ? await getWeekOverview(sp.week, now) : null;
  const week = overzicht?.week ?? resolveWeek(sp.week, sp.week ? now : verwerkDag(now));
  const rows: WeekRow[] = overzicht?.rows ?? TEST_WEEK_ROWS;

  const [openVerkoop, payables, margeRegels] = echt
    ? await Promise.all([
        db.invoice.findMany({
          where: { status: { in: ["SENT", "OVERDUE"] } },
          select: { total: true, status: true },
        }),
        payableReceivedInvoices(),
        margeVanPlaatsingen(rows),
      ])
    : [TEST_OPEN_VERKOOP, testPayables(now), TEST_MARGE_REGELS];

  const tegels = geldTegels({
    verkoop: openVerkoop,
    inkoop: payables.map((p) => ({ amount: p.total, status: p.status })),
    marge: margeRegels,
  });
  const { binnen, controleren, versturen } = verdeelWeek(rows);
  const klaarVoorVersturen = versturen.reduce((som, g) => som + g.rows.length, 0);
  // Het eerst te betalen bovenaan — dát is de volgorde waarin je ze oppakt.
  const teBetalen: PayableRow[] = [...payables].sort(
    (a, b) => a.executionDate.getTime() - b.executionDate.getTime(),
  );

  const bronHref = (naarEcht: boolean) => {
    const q = new URLSearchParams();
    if (sp.week) q.set("week", sp.week);
    if (naarEcht) q.set("bron", "echt");
    const qs = q.toString();
    return qs ? `/facturatie/deze-week?${qs}` : "/facturatie/deze-week";
  };

  /** Hoeveel dagen heeft deze betaling nog? Negatief = te laat. */
  const dagenTot = (d: Date) => Math.ceil((d.getTime() - now.getTime()) / 86_400_000);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Deze week"
        description={`Week ${week.isoWeek} · ${week.bereik} — wat is binnen, wat moet nagekeken worden, wat kan naar de klant en wat moet betaald worden.`}
        actions={
          <div className={SEGMENT_GROEP}>
            <Link href={bronHref(false)} scroll={false} className={segmentVariants(!echt)}>
              Testgegevens
            </Link>
            <Link href={bronHref(true)} scroll={false} className={segmentVariants(echt)}>
              Echte gegevens
            </Link>
          </div>
        }
      />

      {!echt && (
        <p className="flex items-start gap-2 rounded-sm border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Testmodus — voorbeeldgegevens. Er wordt niets opgeslagen of verstuurd.</span>
        </p>
      )}

      <WeekStrip
        huidig={week.key}
        vandaag={ymd(now)}
        basePath="/facturatie/deze-week"
        extra={{ bron: echt ? "echt" : undefined }}
      />

      {/* De drie bedragen waar het om gaat: eruit, erin, en wat we eraan houden. */}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Te ontvangen"
          value={formatCurrency(tegels.teOntvangen)}
          sub="open verkoopfacturen"
          icon={<ArrowDownToLine />}
          accent="green"
        />
        <StatCard
          label="Te betalen"
          value={formatCurrency(tegels.teBetalen)}
          sub="aan freelancers"
          icon={<Wallet />}
          accent="amber"
        />
        <StatCard
          label={`Marge week ${week.isoWeek}`}
          value={formatCurrency(tegels.marge)}
          sub="uren × (verkoop − inkoop)"
          icon={<TrendingUp />}
          accent="brand"
        />
      </div>

      {/* Vier kolommen op een breed scherm, onder elkaar op een telefoon. */}
      <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Kolom
          nummer={1}
          titel="Binnen"
          aantal={binnen.length}
          icon={<Inbox />}
          toon={{ bol: "bg-ink-100 text-ink-600", badge: "slate" }}
          leeg="Alles van deze week is binnen."
        >
          {binnen.map((row) => (
            <li key={row.key} className="px-4 py-3">
              <Persoon
                naam={row.naam}
                sub={row.klantNaam ?? "geen klant gekoppeld"}
              />
              <p className="mt-1.5 text-[13px] text-ink-600">
                Nog nodig: {nogNodig(row).join(" + ").toLowerCase() || "niets"}
              </p>
              <p className="text-xs text-ink-400">deadline {formatDate(week.deadline)}</p>
            </li>
          ))}
        </Kolom>

        <Kolom
          nummer={2}
          titel="Controleren"
          aantal={controleren.length}
          icon={<AlertTriangle />}
          toon={{ bol: "bg-red-100 text-red-600", badge: "red" }}
          leeg="Niets om na te kijken."
        >
          {controleren.map((row) => (
            <li key={row.key} className="px-4 py-3">
              <div className="flex items-start justify-between gap-2">
                <Persoon naam={row.naam} sub={row.klantNaam ?? "geen klant gekoppeld"} />
                <Actie href={echt ? row.href : null}>Bekijk</Actie>
              </div>
              <ul className="mt-1.5 space-y-0.5 text-[13px] text-ink-600">
                {row.problemen.map((p) => (
                  <li key={p} className="flex gap-1.5">
                    <span aria-hidden className="text-red-600">
                      •
                    </span>
                    <span className="min-w-0">{p}</span>
                  </li>
                ))}
                {row.aantalFouten > row.problemen.length && (
                  <li className="text-ink-400">
                    +{row.aantalFouten - row.problemen.length} meer
                  </li>
                )}
              </ul>
            </li>
          ))}
        </Kolom>

        <Kolom
          nummer={3}
          titel="Versturen"
          aantal={klaarVoorVersturen}
          icon={<Send />}
          toon={{ bol: "bg-emerald-100 text-emerald-600", badge: "green" }}
          leeg="Nog niets klaar om te factureren."
        >
          {versturen.map((groep) => (
            <li key={groep.klantNaam} className="px-4 py-3">
              <p className="truncate text-[13px] font-semibold text-ink-900">{groep.klantNaam}</p>
              <ul className="mt-2 space-y-2.5">
                {groep.rows.map((row) => (
                  <li key={row.key} className="flex items-center justify-between gap-2">
                    <Persoon
                      naam={row.naam}
                      sub={
                        row.verkoopFactuurNummer
                          ? `factuur ${row.verkoopFactuurNummer}`
                          : `${formatHours(row.uren)} uur`
                      }
                    />
                    <Actie
                      href={
                        !echt
                          ? null
                          : row.gefactureerd && row.verkoopFactuurId
                            ? `/facturatie/verkoop/${row.verkoopFactuurId}`
                            : `/facturatie/verkoop/personen/${row.consultantId}`
                      }
                    >
                      {row.gefactureerd ? "Bekijk" : "Factuur maken"}
                    </Actie>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </Kolom>

        <Kolom
          nummer={4}
          titel="Betalen"
          aantal={teBetalen.length}
          icon={<Banknote />}
          toon={{ bol: "bg-amber-100 text-amber-600", badge: "amber" }}
          leeg="Geen goedgekeurde freelancerfacturen open."
          voet={
            <Actie href={echt ? "/facturatie/inkoop" : null}>SEPA-batch maken</Actie>
          }
        >
          {teBetalen.map((p) => {
            const dagen = dagenTot(p.executionDate);
            return (
              <li key={p.id} className="flex items-center justify-between gap-2 px-4 py-3">
                <Persoon naam={p.consultantName} sub={`factuur ${p.number}`} />
                <span className="shrink-0 text-right">
                  <span className="block text-[13px] font-medium tabular-nums text-ink-900">
                    {formatCurrency(p.total)}
                  </span>
                  <span
                    className={cn(
                      "block text-xs tabular-nums",
                      dagen < 0
                        ? "font-medium text-red-700"
                        : dagen <= 2
                          ? "font-medium text-amber-700"
                          : "text-ink-400",
                    )}
                  >
                    {dagen < 0
                      ? `${-dagen} ${-dagen === 1 ? "dag" : "dagen"} te laat`
                      : dagen === 0
                        ? "vandaag"
                        : `over ${dagen} ${dagen === 1 ? "dag" : "dagen"}`}
                  </span>
                </span>
              </li>
            );
          })}
        </Kolom>
      </div>

      <p className="flex items-start gap-2 text-xs text-ink-400">
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          Dit scherm kijkt alleen mee. Een week gaat alleen vooruit via het dossier, en niets
          bereikt een klant of de bank zonder dat je daar zelf op <strong className="font-semibold text-ink-600">Verstuur</strong> of{" "}
          <strong className="font-semibold text-ink-600">SEPA-batch</strong> klikt.
        </span>
      </p>
    </div>
  );
}
