import { echteFacturatie } from "@/lib/livegang";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  AlertTriangle,
  Calculator,
  CalendarCheck,
  CheckSquare,
  Clock,
  Coins,
  FileSignature,
  FileText,
  Handshake,
  PencilLine,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Initiaal, Pil, Eigenschap } from "@/components/ui/lijst";
import { RAILKOP } from "@/components/ui/lijst-shell";
import {
  afsprakenSecties,
  compleetheid,
  ontbrekendeAfspraken,
  SOORT_LABEL,
  type AfspraakSectie,
  type AfspraakVeld,
} from "@/lib/afspraken-overzicht";
import { afspraakVinkjes } from "@/lib/facturatie-flow";
import { TEST_AFSPRAKEN, testAfspraakBron } from "@/lib/facturatie-testdata";
import { computeTimesheetMoney } from "@/lib/toeslag";
import { cn, formatCurrency, formatHours } from "@/lib/utils";
import { Actie, BronSchakelaar, TestmodusBalk } from "../../TestBron";
import { echtDossier, type AfspraakDossier } from "../data";

// ---------------------------------------------------------------------------
// AFSPRAKEN · ÉÉN PERSOON (/facturatie/afspraken/[placementId]) — ALLES wat er
// met deze persoon is afgesproken, gegroepeerd: wie & wat, tarieven, overuren,
// toeslagen, onkosten, factureren, betalen en de papieren.
//
// Elk veld staat er ALTIJD, ook als het leeg is: "nog niet vastgelegd" is hier
// de belangrijkste informatie. Velden waarvoor nog geen kolom in de database
// bestaat (G-rekening, inlenersbeloning, …) zeggen dat er expliciet bij.
//
// Alleen-lezen: aanpassen gaat naar de bestaande tarieven-/contractpagina van
// de plaatsing. De secties komen uit de pure `afsprakenSecties()`.
// ---------------------------------------------------------------------------

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ placementId: string }> }) {
  const { placementId } = await params;
  const test = TEST_AFSPRAKEN.find((k) => k.placementId === placementId);
  if (test) return { title: `Afspraken · ${test.naam}` };
  const dossier = await echtDossier(placementId);
  return { title: dossier ? `Afspraken · ${dossier.naam}` : "Afspraken" };
}

/** De waarde van één veld uit de secties — zodat de rail niet op een index leunt. */
function veldWaarde(secties: readonly AfspraakSectie[], sectie: string, label: string): string | null {
  return secties.find((s) => s.id === sectie)?.velden.find((v) => v.label === label)?.waarde ?? null;
}

/** Eén afspraak: label links, waarde rechts — of "nog niet vastgelegd". */
function Veld({ v }: { v: AfspraakVeld }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 border-b border-ink-100 py-2 last:border-b-0">
      <dt className="min-w-0">
        <span className="block text-[13px] text-ink-700">{v.label}</span>
        {v.sub && <span className="block text-xs text-ink-400">{v.sub}</span>}
      </dt>
      <dd className="shrink-0 text-right">
        {v.waarde !== null ? (
          <span className="text-[13px] font-semibold tabular-nums text-ink-900">{v.waarde}</span>
        ) : (
          <span className="flex items-center justify-end gap-1.5">
            <span className="text-[13px] text-ink-400">nog niet vastgelegd</span>
            {v.geenVeld && (
              <span className="rounded-full bg-ink-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-ink-500" title="Hier is nog geen veld voor in de database">
                geen veld
              </span>
            )}
          </span>
        )}
      </dd>
    </div>
  );
}

function Sectie({ s }: { s: AfspraakSectie }) {
  const leeg = s.velden.filter((v) => v.waarde === null).length;
  return (
    <section className="overflow-hidden rounded-[10px] border border-ink-200 bg-white">
      <h2 className="flex items-center gap-2 border-b border-ink-100 px-4 py-2.5 text-[14px] font-bold text-ink-900">
        {s.titel}
        <span className="ml-auto text-[12px] font-semibold text-ink-400">
          {s.velden.length - leeg} van {s.velden.length} vastgelegd
        </span>
      </h2>
      <dl className="px-4 py-1">
        {s.velden.map((v) => (
          <Veld key={v.label} v={v} />
        ))}
      </dl>
    </section>
  );
}

export default async function AfspraakDossierPage({
  params,
  searchParams,
}: {
  params: Promise<{ placementId: string }>;
  searchParams: Promise<{ bron?: string }>;
}) {
  const { placementId } = await params;
  const sp = await searchParams;
  const echt = echteFacturatie(sp.bron);

  const test = TEST_AFSPRAKEN.find((k) => k.placementId === placementId);
  const dossier: AfspraakDossier | null = echt
    ? await echtDossier(placementId)
    : test
      ? {
          naam: test.naam,
          functie: test.functie,
          klantNaam: test.klantNaam,
          bron: testAfspraakBron(test),
          laatsteWeek: test.laatsteWeek,
          tarievenHref: `/plaatsingen/${test.placementId}/tarieven`,
          contractenHref: `/plaatsingen/${test.placementId}/contracten`,
        }
      : null;
  if (!dossier) notFound();

  const { bron } = dossier;
  const secties = afsprakenSecties(bron);
  const stand = compleetheid(secties);
  const ontbreekt = ontbrekendeAfspraken({
    soort: bron.soort,
    costRate: bron.plaatsing.costRate,
    chargeRate: bron.plaatsing.chargeRate,
    hasClient: bron.klantNaam !== null,
    iban: bron.iban,
    kvkNumber: bron.kvkNumber,
    heeftContract: bron.contract !== null,
  });
  const vinkjes = afspraakVinkjes({
    isZZP: bron.soort === "zzp",
    vatReverseCharge: Boolean(bron.plaatsing.vatReverseCharge),
  });
  const geld =
    dossier.laatsteWeek && dossier.laatsteWeek.entries.length > 0
      ? computeTimesheetMoney(
          {
            entries: dossier.laatsteWeek.entries,
            overtimeHours: dossier.laatsteWeek.overtimeHours,
            kilometers: dossier.laatsteWeek.kilometers,
          },
          bron.plaatsing,
        )
      : null;
  const terug = echt ? "/facturatie/afspraken?bron=echt" : "/facturatie/afspraken";

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <div className="grid min-h-[calc(100vh-70px)] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {/* Kop */}
          <div className="border-b border-ink-100 px-6 pt-5 lg:px-7">
            <Link href={terug} className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-ink-900">
              <ArrowLeft className="h-3.5 w-3.5" /> Afspraken
            </Link>
            <div className="flex flex-wrap items-center gap-3.5">
              <Initiaal naam={dossier.naam} groot />
              <div className="min-w-0">
                <h1 className="truncate text-[22px] font-bold tracking-[-0.025em] text-ink-900">{dossier.naam}</h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-ink-500">
                  <span className="truncate">{[dossier.functie, dossier.klantNaam].filter(Boolean).join(" · ")}</span>
                  <Pil toon="grijs">{SOORT_LABEL[bron.soort]}</Pil>
                  <Pil toon={ontbreekt.length === 0 ? "groen" : "rood"}>
                    {ontbreekt.length === 0 ? "Afspraak compleet" : `${ontbreekt.length} ${ontbreekt.length === 1 ? "ding" : "dingen"} missen`}
                  </Pil>
                </div>
              </div>
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <Actie href={echt ? dossier.contractenHref : null} title="Het contract waar deze afspraken uit komen">
                  <FileText className="h-4 w-4" /> Contract
                </Actie>
                <Actie href={echt ? dossier.tarievenHref : null} variant="primary" title="De afspraken aanpassen bij de tarieven van de plaatsing">
                  <PencilLine className="h-4 w-4" /> Aanpassen
                </Actie>
                <BronSchakelaar basePath={`/facturatie/afspraken/${placementId}`} echt={echt} />
              </div>
            </div>
            <p className="mt-3 mb-4 text-[13px] text-ink-500">
              Alles wat er met deze persoon is afgesproken.{" "}
              <strong className="font-semibold text-ink-700">
                {stand.vastgelegd} van {stand.totaal} vastgelegd
              </strong>
              {stand.geenVeld > 0 && <> · {stand.geenVeld} velden bestaan nog niet in de database</>}.
            </p>
          </div>

          <div className="space-y-4 px-6 py-6 lg:px-7">
            {!echt && <TestmodusBalk />}
            {ontbreekt.length > 0 && (
              <p className="flex items-start gap-2 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Deze afspraak is nog niet rond: <strong className="font-semibold">{ontbreekt.join(", ")}</strong> ontbreekt nog. Zolang dat zo
                  is kan er niet correct gefactureerd of betaald worden.
                </span>
              </p>
            )}

            {secties.map((s) => (
              <Sectie key={s.id} s={s} />
            ))}

            {/* Zo rekent het systeem — met exact dezelfde motor als de factuur. */}
            <section className="overflow-hidden rounded-[10px] border border-ink-200 bg-white">
              <h2 className="flex items-center gap-2 border-b border-ink-100 px-4 py-2.5 text-[14px] font-bold text-ink-900">
                <Calculator className="h-4 w-4 text-ink-400" /> Zo rekent het systeem {dossier.laatsteWeek?.weekLabel ?? "een week"}
                <span className="ml-auto text-[12px] font-semibold text-ink-400">verkoop</span>
              </h2>
              {geld && dossier.laatsteWeek ? (
                <table className="w-full text-[13px]">
                  <tbody>
                    {voorbeeldRegels(geld, bron.plaatsing).map((r) => (
                      <tr key={r.label} className="border-b border-ink-100">
                        <td className="px-4 py-2 text-ink-700">{r.label}</td>
                        <td className="px-4 py-2 text-right font-medium tabular-nums text-ink-900">{formatCurrency(r.bedrag)}</td>
                      </tr>
                    ))}
                    <tr className="border-b border-ink-100 bg-ink-50">
                      <td className="px-4 py-2 font-semibold text-ink-900">Verkoop {dossier.laatsteWeek.weekLabel}</td>
                      <td className="px-4 py-2 text-right font-bold tabular-nums text-ink-900">{formatCurrency(geld.sell.total)}</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2 text-ink-500">Marge van deze week</td>
                      <td className={cn("px-4 py-2 text-right font-semibold tabular-nums", geld.margin > 0 ? "text-emerald-700" : "text-red-700")}>
                        {formatCurrency(geld.margin)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              ) : (
                <p className="px-4 py-5 text-[13px] text-ink-400">
                  Nog geen urenstaat van deze persoon om mee te rekenen. Zodra er een week is vastgelegd, staat het voorbeeld hier.
                </p>
              )}
            </section>
          </div>
        </div>

        {/* Rail: de kern van de afspraak en de uitzonderingen. */}
        <aside className="space-y-6 border-t border-ink-100 bg-ink-50/40 px-5 py-5 xl:border-t-0 xl:border-l">
          <section>
            <h2 className={RAILKOP}>Kern</h2>
            <Eigenschap icoon={<Handshake />} label="Soort">{SOORT_LABEL[bron.soort]}</Eigenschap>
            <Eigenschap icoon={<Coins />} label="Inkoop">
              {bron.plaatsing.costRate > 0 ? formatCurrency(bron.plaatsing.costRate) : null}
            </Eigenschap>
            <Eigenschap icoon={<Coins />} label="Verkoop">
              {bron.plaatsing.chargeRate > 0 ? formatCurrency(bron.plaatsing.chargeRate) : null}
            </Eigenschap>
            <Eigenschap icoon={<Clock />} label="Betaaltermijn">
              {bron.contract?.paymentTermDays ? `${bron.contract.paymentTermDays} dagen` : null}
            </Eigenschap>
            <Eigenschap icoon={<CalendarCheck />} label="Inleveren">{veldWaarde(secties, "factureren", "Inleverritme")}</Eigenschap>
            <Eigenschap icoon={<FileSignature />} label="Contract">{bron.contract ? bron.contract.status : null}</Eigenschap>
          </section>

          <section>
            <h2 className={RAILKOP}>Compleetheid</h2>
            <div className="overflow-hidden rounded-[10px] border border-ink-200 bg-white">
              {[
                ["Vastgelegd", stand.vastgelegd, "text-emerald-700"],
                ["Nog in te vullen", stand.leeg, "text-amber-700"],
                ["Geen veld in de database", stand.geenVeld, "text-ink-500"],
              ].map(([label, aantal, kleur]) => (
                <div key={String(label)} className="flex items-center justify-between border-b border-ink-100 px-3 py-2 last:border-b-0">
                  <span className="text-[12.5px] text-ink-700">{label}</span>
                  <span className={cn("text-[14px] font-bold tabular-nums", kleur as string)}>{aantal}</span>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h2 className={RAILKOP}>
              <CheckSquare className="mr-1 inline h-3.5 w-3.5 align-[-2px]" /> Uitzonderingen
            </h2>
            <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200 bg-white">
              {vinkjes.map((v) => (
                <li key={v.key} className="flex items-start gap-2.5 px-3 py-2.5">
                  <input type="checkbox" checked={v.aan} disabled aria-label={v.label} className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] text-ink-700">{v.label}</span>
                    <span className="block text-[11.5px] text-ink-400">{v.sub}</span>
                  </span>
                  {!v.vastgelegd && <Badge color="slate">nog niet opgeslagen</Badge>}
                </li>
              ))}
            </ul>
          </section>

          <p className="text-[11.5px] leading-snug text-ink-400">
            Aanpassen gebeurt bij de tarieven van de plaatsing; dit scherm is alleen-lezen. Wat hier &ldquo;geen veld&rdquo; heet, moet bij de
            livegang aan het datamodel — zie <code className="text-ink-500">docs/processen/A1-week-verwerken.md</code>.
          </p>
        </aside>
      </div>
    </div>
  );
}

/** Het rekenvoorbeeld: precies de regels waaruit het weekbedrag bestaat. */
function voorbeeldRegels(
  geld: ReturnType<typeof computeTimesheetMoney>,
  p: { chargeRate: number },
): { label: string; bedrag: number }[] {
  const regels: { label: string; bedrag: number }[] = [
    {
      label:
        geld.days != null
          ? `${formatHours(geld.days)} ${geld.days === 1 ? "dag" : "dagen"} × ${formatCurrency(p.chargeRate)}`
          : `${formatHours(geld.hours)} u × ${formatCurrency(p.chargeRate)}`,
      bedrag: geld.sell.base,
    },
    ...geld.sell.surcharges.map((r) => ({ label: `${formatHours(r.hours)} u ${r.label.toLowerCase()}`, bedrag: r.amount })),
  ];
  if (geld.sell.overtime > 0) {
    regels.push({ label: `${formatHours(geld.overtimeHours)} u apart opgegeven overuren`, bedrag: geld.sell.overtime });
  }
  if (geld.sell.km > 0) {
    regels.push({ label: `${formatHours(geld.kilometers)} km`, bedrag: geld.sell.km });
  }
  return regels;
}
