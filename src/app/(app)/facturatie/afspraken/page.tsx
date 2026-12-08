import * as React from "react";
import { Calculator, CalendarCheck, CheckSquare, Clock, Coins, FileText, Handshake, MoonStar, PencilLine } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { AppIcon } from "@/components/ui/app-icon";
import { PersoonVierkant } from "@/components/ui/persoon-vierkant";
import { Table, TBody, TD, TH, THead, TR, RowLink } from "@/components/ui/table";
import { ActieCel, ActieKop } from "@/components/ui/acties";
import { ZZP_PAYMENT_TERM_DAYS } from "@/lib/betalingen";
import { db } from "@/lib/db";
import {
  afspraakRegels,
  afspraakVinkjes,
  afspraakVoorstellen,
  cadansVanKlant,
  type AfspraakGroep,
  type AfspraakPlaatsing,
  type AfspraakRegel,
} from "@/lib/facturatie-flow";
import { TEST_AFSPRAKEN, type TestUrenstaat } from "@/lib/facturatie-testdata";
import { cadansLabel, type Cadans } from "@/lib/inleverritme";
import { computeTimesheetMoney, tariefSuffix, type TimesheetMoney } from "@/lib/toeslag";
import { cn, formatCurrency, formatHours, formatWeekLabel } from "@/lib/utils";
import { Actie, BronSchakelaar, NogNiet, TestmodusBalk } from "../TestBron";

// ---------------------------------------------------------------------------
// AFSPRAKEN PER PERSOON (proces A1, mockup `mockups/a1-afspraken.html`).
//
// Alle afspraken uit het contract op één kaart, in gewone taal: tarief,
// overuren-trappen, toeslagen, kilometers, het inleverritme en de
// uitzonderingen. Daaronder een rekenvoorbeeld van de laatste week, zodat je
// ziet dát het systeem met deze kaart rekent.
//
// De regels komen uit de pure functie `afspraakRegels()` en de bedragen uit
// `computeTimesheetMoney()` — dezelfde motor die de factuur maakt. Alles is
// hier ALLEEN-LEZEN; aanpassen gebeurt op de tarieven van de plaatsing.
// ---------------------------------------------------------------------------

export const metadata = { title: "Afspraken per persoon" };
export const dynamic = "force-dynamic";

/** Eén persoon met zijn kaart — dezelfde vorm voor test- en echte gegevens. */
type Kaart = {
  placementId: string;
  naam: string;
  klantNaam: string;
  functie: string;
  isZZP: boolean;
  cadans: Cadans;
  plaatsing: AfspraakPlaatsing;
  laatsteWeek: TestUrenstaat | null;
  /** De plaatsing in het dossier; null = Testmodus. */
  href: string | null;
};

const GROEP_KOP: Record<AfspraakGroep, { titel: string; icon: React.ReactNode }> = {
  tarief: { titel: "Tarief", icon: <Coins className="h-3.5 w-3.5" /> },
  overuren: { titel: "Overuren", icon: <Clock className="h-3.5 w-3.5" /> },
  toeslagen: { titel: "Toeslagen", icon: <MoonStar className="h-3.5 w-3.5" /> },
  factuur: { titel: "Op de factuur", icon: <FileText className="h-3.5 w-3.5" /> },
};

const GROEPEN: AfspraakGroep[] = ["tarief", "overuren", "toeslagen", "factuur"];

/** Eén blok van de kaart: kopje in kapitalen met de regels eronder. */
function Blok({ groep, regels }: { groep: AfspraakGroep; regels: AfspraakRegel[] }) {
  if (regels.length === 0) return null;
  const kop = GROEP_KOP[groep];
  return (
    <div className="border-b border-ink-100 p-4 last:border-b-0">
      <h3 className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-ink-400">
        {kop.icon} {kop.titel}
      </h3>
      <dl className="mt-2 divide-y divide-ink-100">
        {regels.map((r) => (
          <div key={`${r.label}-${r.waarde}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2">
            <dt className="min-w-0 flex-1">
              <span className="block text-[13px] text-ink-700">{r.label}</span>
              {r.sub && <span className="block text-xs text-ink-400">{r.sub}</span>}
            </dt>
            <dd className="shrink-0 text-[13px] font-semibold tabular-nums text-ink-900">{r.waarde}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Het rekenvoorbeeld: precies de regels waaruit het weekbedrag bestaat. */
function voorbeeldRegels(geld: TimesheetMoney, p: AfspraakPlaatsing) {
  const regels: { label: string; bedrag: number }[] = [
    {
      label:
        geld.days != null
          ? `${formatHours(geld.days)} ${geld.days === 1 ? "dag" : "dagen"} × ${formatCurrency(p.chargeRate)}`
          : `${formatHours(geld.hours)} u × ${formatCurrency(p.chargeRate)}`,
      bedrag: geld.sell.base,
    },
    ...geld.sell.surcharges.map((r) => ({
      label: `${formatHours(r.hours)} u ${r.label.toLowerCase()}`,
      bedrag: r.amount,
    })),
  ];
  if (geld.sell.overtime > 0) {
    regels.push({ label: `${formatHours(geld.overtimeHours)} u apart opgegeven overuren`, bedrag: geld.sell.overtime });
  }
  if (geld.sell.km > 0) {
    regels.push({ label: `${formatHours(geld.kilometers)} km`, bedrag: geld.sell.km });
  }
  return regels;
}

/** Alle actieve plaatsingen als kaart — met hun laatste week als voorbeeld. */
async function echteKaarten(gekozenId: string | undefined): Promise<Kaart[]> {
  const plaatsingen = await db.placement.findMany({
    where: { status: "ACTIVE" },
    include: {
      consultant: { select: { firstName: true, lastName: true, employmentType: true } },
      client: { select: { companyName: true, billingCycle: true } },
    },
    orderBy: [{ consultant: { lastName: "asc" } }, { startDate: "desc" }],
  });
  // Alleen voor de geopende kaart een urenstaat ophalen: de lijst zelf heeft
  // hem niet nodig en dit scherm hoort niet alle weken van iedereen te lezen.
  const open = plaatsingen.find((p) => p.id === gekozenId) ?? plaatsingen[0];
  const laatste = open
    ? await db.timesheet.findFirst({
        where: { placementId: open.id, status: { not: "DRAFT" } },
        orderBy: { weekStart: "desc" },
        select: {
          weekStart: true,
          overtimeHours: true,
          kilometers: true,
          entries: { select: { date: true, hours: true } },
        },
      })
    : null;

  return plaatsingen.map((p) => {
    const isZZP = (p.consultant.employmentType ?? "").toUpperCase() === "ZZP";
    return {
      placementId: p.id,
      naam: `${p.consultant.firstName} ${p.consultant.lastName}`.trim(),
      klantNaam: p.client?.companyName ?? "geen klant gekoppeld",
      functie: p.title,
      isZZP,
      cadans: cadansVanKlant(p.client?.billingCycle, p.startDate),
      plaatsing: { ...p, isZZP },
      laatsteWeek:
        p.id === open?.id && laatste && laatste.entries.length > 0
          ? {
              weekLabel: formatWeekLabel(laatste.weekStart).toLowerCase(),
              entries: laatste.entries,
              overtimeHours: laatste.overtimeHours,
              kilometers: laatste.kilometers,
            }
          : null,
      href: `/plaatsingen/${p.id}/tarieven`,
    };
  });
}

/** Leesbare naam van een gecorrigeerd veld (TimesheetCorrection.changedJson). */
const VELD: Record<string, string> = { dagUren: "de uren per dag", overuren: "de overuren", kilometers: "de kilometers" };

/** Correcties per plaatsing (echt) → voorstellen; in Testmodus één voorbeeld. */
async function echteVoorstellen() {
  const rows = await db.timesheetCorrection.findMany({
    where: { createdAt: { gte: new Date(Date.now() - 90 * 86_400_000) } },
    select: { placementId: true, changedJson: true },
  });
  return afspraakVoorstellen(
    rows.map((r) => {
      let velden: string[] = [];
      try {
        const v = JSON.parse(r.changedJson ?? "[]");
        if (Array.isArray(v)) velden = v.map(String);
      } catch {
        // kapotte JSON = geen velden; nooit de pagina laten vallen
      }
      return { placementId: r.placementId, velden };
    }),
  );
}

export default async function AfsprakenPage({
  searchParams,
}: {
  searchParams: Promise<{ bron?: string; p?: string }>;
}) {
  const sp = await searchParams;
  const echt = sp.bron === "echt";

  const kaarten: Kaart[] = echt ? await echteKaarten(sp.p) : TEST_AFSPRAKEN;
  const gekozen = kaarten.find((k) => k.placementId === sp.p) ?? kaarten[0] ?? null;
  const voorstellen = echt
    ? await echteVoorstellen()
    : kaarten[0]
      ? [{ placementId: kaarten[0].placementId, veld: "overuren", aantal: 3 }]
      : [];
  const naamVan = new Map(kaarten.map((k) => [k.placementId, k.naam]));

  const regels = gekozen ? afspraakRegels(gekozen.plaatsing) : [];
  const vinkjes = gekozen
    ? afspraakVinkjes({
        isZZP: gekozen.isZZP,
        vatReverseCharge: Boolean(gekozen.plaatsing.vatReverseCharge),
      })
    : [];
  const geld =
    gekozen?.laatsteWeek && gekozen.laatsteWeek.entries.length > 0
      ? computeTimesheetMoney(
          {
            entries: gekozen.laatsteWeek.entries,
            overtimeHours: gekozen.laatsteWeek.overtimeHours,
            kilometers: gekozen.laatsteWeek.kilometers,
          },
          gekozen.plaatsing,
        )
      : null;

  const rijHref = (id: string) =>
    echt ? `/facturatie/afspraken?bron=echt&p=${id}` : `/facturatie/afspraken?p=${id}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Afspraken"
        description="Alle afspraken uit het contract op één kaart, in gewone taal. Het systeem rekent hiermee elke urenstaat na. Aanpassen doe je bij de tarieven van de plaatsing."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Actie href="/facturatie/instellingen" title="Facturatieregels en bedrijfsinstellingen">
              Regels &amp; instellingen
            </Actie>
            <BronSchakelaar basePath="/facturatie/afspraken" echt={echt} extra={{ p: sp.p }} />
          </div>
        }
      />

      {!echt && <TestmodusBalk />}

      {voorstellen.length > 0 && (
        <Card className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-ink-100 p-4">
            <AppIcon name="cert" size={20} />
            <h2 className="min-w-0 flex-1 text-[15px] font-semibold text-ink-900">Voorstellen</h2>
            <Badge color="amber">{voorstellen.length}</Badge>
          </div>
          <Table>
            <TBody>
              {voorstellen.map((v) => (
                <TR key={`${v.placementId}-${v.veld}`}>
                  <TD className="text-[13px] text-ink-700">
                    Bij <strong className="font-semibold text-ink-900">{naamVan.get(v.placementId) ?? "deze plaatsing"}</strong> is{" "}
                    {VELD[v.veld] ?? v.veld} {v.aantal}× met de hand aangepast. Afspraak bijwerken zodat dit niet meer fout gaat?
                  </TD>
                  <ActieCel>
                    <NogNiet title="Negeren wordt bewaard bij livegang.">Negeren</NogNiet>
                  </ActieCel>
                  <ActieCel>
                    <Actie href={echt ? `/plaatsingen/${v.placementId}/tarieven` : null} variant="primary" title="De afspraak aanpassen">
                      Afspraak maken
                    </Actie>
                  </ActieCel>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}

      {kaarten.length === 0 ? (
        <EmptyState
          icon={<AppIcon name="cert" size={28} />}
          title="Geen actieve plaatsingen"
          description="Zodra er een plaatsing op Actief staat, krijgt die persoon hier zijn afsprakenkaart."
        />
      ) : (
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] xl:items-start">
          {/* Links: alle actieve plaatsingen. */}
          <Card className="overflow-hidden">
            <div className="flex items-center gap-2 border-b border-ink-100 p-4">
              <Handshake className="h-4 w-4 shrink-0 text-brand-600" />
              <h2 className="min-w-0 flex-1 text-[15px] font-semibold text-ink-900">
                Actieve plaatsingen
              </h2>
              <Badge>{kaarten.length}</Badge>
            </div>
            <Table>
              <THead>
                <TR>
                  <TH>Persoon</TH>
                  <TH className="hidden sm:table-cell">Ritme</TH>
                  <TH className="hidden md:table-cell text-right">Inkoop / verkoop</TH>
                  <TH className="hidden lg:table-cell">Betalen</TH>
                  <TH className="text-right">Marge</TH>
                </TR>
              </THead>
              <TBody>
                {kaarten.map((k) => {
                  const marge = Math.round((k.plaatsing.chargeRate - k.plaatsing.costRate) * 100) / 100;
                  return (
                    <TR
                      key={k.placementId}
                      className={cn(
                        "cursor-pointer",
                        k.placementId === gekozen?.placementId && "bg-brand-50 hover:bg-brand-50",
                      )}
                    >
                      <TD>
                        <span className="flex items-center gap-2.5">
                          <PersoonVierkant naam={k.naam} size="sm" />
                          <span className="min-w-0">
                            <RowLink href={rijHref(k.placementId)}>{k.naam}</RowLink>
                            <span className="block truncate text-xs text-ink-400">{k.klantNaam}</span>
                          </span>
                        </span>
                      </TD>
                      <TD className="hidden sm:table-cell">{cadansLabel(k.cadans)}</TD>
                      <TD className="hidden md:table-cell text-right">
                        {formatCurrency(k.plaatsing.costRate)} / {formatCurrency(k.plaatsing.chargeRate)}
                      </TD>
                      <TD className="hidden lg:table-cell">{k.isZZP ? `${ZZP_PAYMENT_TERM_DAYS} dagen` : "—"}</TD>
                      <TD className="text-right">
                        <Badge color={marge > 0 ? "green" : "amber"}>
                          {formatCurrency(marge)}
                          {tariefSuffix(k.plaatsing)}
                        </Badge>
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </Card>

          {/* Rechts: de kaart van de gekozen persoon. */}
          {gekozen && (
            <div className="grid min-w-0 gap-4">
              <Card className="overflow-hidden">
                <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4">
                  <PersoonVierkant naam={gekozen.naam} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-ink-900">{gekozen.naam}</p>
                    <p className="truncate text-xs text-ink-400">
                      {gekozen.functie} · {gekozen.klantNaam}
                    </p>
                  </div>
                  <span className="flex flex-wrap items-center gap-2">
                    <Actie
                      href={echt ? `/plaatsingen/${gekozen.placementId}/contracten` : null}
                      title="Het contract waar deze afspraken uit komen"
                    >
                      <FileText className="h-3.5 w-3.5" /> Contract
                    </Actie>
                    <Actie href={echt ? gekozen.href : null} variant="primary" title="De afspraken aanpassen">
                      <PencilLine className="h-3.5 w-3.5" /> Aanpassen
                    </Actie>
                  </span>
                </div>
                {GROEPEN.map((groep) => (
                  <Blok key={groep} groep={groep} regels={regels.filter((r) => r.groep === groep)} />
                ))}
              </Card>

              <Card className="overflow-hidden">
                <div className="flex items-center gap-2 border-b border-ink-100 p-4">
                  <CalendarCheck className="h-4 w-4 shrink-0 text-brand-600" />
                  <h2 className="min-w-0 flex-1 text-[15px] font-semibold text-ink-900">Inleveren</h2>
                  <Badge>{cadansLabel(gekozen.cadans)}</Badge>
                </div>
                <div className="p-4">
                  <h3 className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-ink-400">
                    <CheckSquare className="h-3.5 w-3.5" /> Uitzonderingen
                  </h3>
                  <ul className="mt-2 divide-y divide-ink-100">
                    {vinkjes.map((v) => (
                      <li key={v.key} className="flex items-start gap-2.5 py-2">
                        <input
                          type="checkbox"
                          checked={v.aan}
                          disabled
                          aria-label={v.label}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] text-ink-700">{v.label}</span>
                          <span className="block text-xs text-ink-400">{v.sub}</span>
                        </span>
                        {!v.vastgelegd && <Badge color="slate">nog niet opgeslagen</Badge>}
                      </li>
                    ))}
                  </ul>
                </div>
              </Card>

              <Card className="overflow-hidden">
                <div className="flex items-center gap-2 border-b border-ink-100 p-4">
                  <Calculator className="h-4 w-4 shrink-0 text-brand-600" />
                  <h2 className="min-w-0 flex-1 text-[15px] font-semibold text-ink-900">
                    Zo rekent het systeem {gekozen.laatsteWeek?.weekLabel ?? "een week"}
                  </h2>
                  <span className="hidden text-xs text-ink-400 sm:block">verkoop</span>
                </div>
                {geld && gekozen.laatsteWeek ? (
                  <Table>
                    <TBody>
                      {voorbeeldRegels(geld, gekozen.plaatsing).map((r) => (
                        <TR key={r.label}>
                          <TD className="text-ink-700">{r.label}</TD>
                          <TD className="text-right font-medium text-ink-900">{formatCurrency(r.bedrag)}</TD>
                        </TR>
                      ))}
                      <TR className="bg-ink-50">
                        <TD className="font-semibold text-ink-900">
                          Verkoop {gekozen.laatsteWeek.weekLabel}
                        </TD>
                        <TD className="text-right font-semibold text-ink-900">
                          {formatCurrency(geld.sell.total)}
                        </TD>
                      </TR>
                      <TR>
                        <TD className="text-ink-500">Marge van deze week</TD>
                        <TD className="text-right font-medium text-ink-700">{formatCurrency(geld.margin)}</TD>
                      </TR>
                    </TBody>
                  </Table>
                ) : (
                  <p className="px-4 py-6 text-[13px] text-ink-400">
                    Nog geen urenstaat van deze persoon om mee te rekenen. Zodra er een week is
                    vastgelegd, staat het voorbeeld hier.
                  </p>
                )}
              </Card>
            </div>
          )}
        </div>
      )}

      <p className="flex items-start gap-2 text-xs text-ink-400">
        <AppIcon name="cert" size={18} />
        <span>
          De kaart is alleen-lezen. Het inleverritme volgt nu het facturatieritme van de klant en de
          uitzonderings-vinkjes krijgen hun eigen kolom bij de overstap — zie{" "}
          <code className="text-ink-500">docs/processen/A1-week-verwerken.md</code>.
        </span>
      </p>
    </div>
  );
}
