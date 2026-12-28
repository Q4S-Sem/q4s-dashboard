import Link from "next/link";
import { notFound } from "next/navigation";
import { BookUp, Check, ExternalLink, Mail, RotateCcw, Wallet } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { StatusBadge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Initiaal, Kpi, KpiStrook, SECTIE_TABEL, SECTIE_TD, SECTIE_TH } from "@/components/ui/lijst";
import { SubmitButton } from "@/components/ui/submit-button";
import { RECEIVED_INVOICE_STATUSES } from "@/lib/domain";
import { getReceivedDetail } from "@/lib/received-invoices";
import { isSnelStartConnected, snelStartMessage } from "@/lib/snelstart";
import { tariefSuffix } from "@/lib/toeslag";
import { formatCurrency, formatDate, formatHours, round2 } from "@/lib/utils";
import { Melding } from "../../TestBron";
import { DiscrepancyMailButton } from "../DiscrepancyMailButton";
import { deleteReceivedInvoice, pushReceivedInvoiceToSnelStart, resetWeekVanuitFactuur, setReceivedStatus, setReceivedVatFlag } from "../actions";

// ---------------------------------------------------------------------------
// ÉÉN factuur van een freelancer. Bovenaan of het klopt en wat je kunt doen, links
// onze uren, rechts zijn document. Q4S maakt hier nooit zelf een inkoopfactuur en er
// wordt niets betaald zonder een klik.
// ---------------------------------------------------------------------------

export const metadata = { title: "Inkoopfactuur" };
export const dynamic = "force-dynamic";

function Blok({ titel, actie, children }: { titel: string; actie?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-lg border border-ink-200 bg-white">
      <div className="flex h-12 items-center justify-between gap-3 border-b border-ink-100 px-4">
        <h2 className="text-[15px] font-semibold text-ink-900">{titel}</h2>
        {actie}
      </div>
      {children}
    </section>
  );
}

function StatusKnop({ id, status, variant, children }: { id: string; status: string; variant: "primary" | "outline"; children: React.ReactNode }) {
  return (
    <form action={setReceivedStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <input type="hidden" name="terug" value="detail" />
      <SubmitButton variant={variant}>{children}</SubmitButton>
    </form>
  );
}

export default async function InkoopfactuurPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ snelstart?: string }>;
}) {
  const { id } = await params;
  const { snelstart } = await searchParams;
  const inv = await getReceivedDetail(id);
  if (!inv) notFound();

  const melding = snelStartMessage(snelstart);
  const betaald = inv.status === "PAID";
  const uren = inv.expected && inv.expected.weeks > 0 ? inv.expected : null;
  // Beide kanten in dezelfde soort euro's. Zonder btw, behalve als het btw-bedrag niet
  // gelezen is en het totaal alleen mét btw op onze uren uitkomt.
  const metBtw = inv.vatAmount == null && uren !== null && Math.abs(inv.amount - uren.total) < Math.abs(inv.amount - uren.subtotal);
  const btw = metBtw ? "met btw" : inv.vatAmount == null ? "btw niet gelezen" : "zonder btw";
  const zijn = metBtw ? inv.amount : round2(inv.amount - (inv.vatAmount ?? 0));
  const onze = uren && (metBtw ? uren.total : uren.subtotal);
  const verschil = onze === null ? null : round2(zijn - onze);
  const afwijking = uren !== null && inv.matched === false;
  const periode = [inv.periodStart, inv.periodEnd].filter((d): d is Date => d !== null).map((d) => formatDate(d)).join(" t/m ");

  return (
    <div className="space-y-4">
      <BackLink href="/facturatie/inkoop">Terug naar inkoop</BackLink>

      <div className="flex flex-wrap items-center gap-3.5">
        <Initiaal naam={inv.consultantName} groot />
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2.5 text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            {inv.consultantName} <StatusBadge options={RECEIVED_INVOICE_STATUSES} value={inv.status} />
          </h1>
          <p className="text-[13px] text-ink-500">
            {[`Factuur ${inv.number ?? "zonder nummer"}`, inv.issueDate ? formatDate(inv.issueDate) : "geen datum", periode && `periode ${periode}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        {!betaald && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {inv.status !== "APPROVED" && <StatusKnop id={inv.id} status="APPROVED" variant="primary"><Check /> Goedkeuren</StatusKnop>}
            <StatusKnop id={inv.id} status="PAID" variant={inv.status === "APPROVED" ? "primary" : "outline"}><Wallet /> Is betaald</StatusKnop>
          </div>
        )}
      </div>

      {melding && <Melding toon={melding.ok ? "groen" : "rood"}>{melding.text}</Melding>}

      {inv.matched && uren ? (
        <Melding toon="groen">De factuur klopt met onze timesheets.</Melding>
      ) : afwijking ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800">
          <p className="min-w-0 flex-1 basis-72">
            <strong className="font-semibold">Het bedrag klopt niet met onze timesheets.</strong>{" "}
            {betaald ? "De factuur is al betaald." : "Vergelijk de uren met zijn factuur. Is zijn factuur fout, vraag dan om een nieuwe."}
          </p>
          {!betaald && (
            <>
              <DiscrepancyMailButton id={inv.id} alreadyMailed={inv.mailed} variant="button" />
              {inv.email && (
                <a href={`mailto:${inv.email}?subject=${encodeURIComponent(`Factuur ${inv.number ?? ""}`)}`} className={buttonVariants({ variant: "outline", size: "sm" })}><Mail /> Zelf mailen</a>
              )}
              {inv.status !== "DISPUTED" && <StatusKnop id={inv.id} status="DISPUTED" variant="outline">Wacht op nieuwe factuur</StatusKnop>}
            </>
          )}
        </div>
      ) : (
        <Melding toon="oranje">
          {inv.expected ? "Er is nog geen timesheet van deze periode, dus het bedrag is niet te controleren." : "Er staat geen periode op deze factuur, dus het bedrag is niet te controleren."}
        </Melding>
      )}

      <KpiStrook>
        <Kpi label="Zijn factuur" waarde={formatCurrency(zijn)} sub={btw} />
        <Kpi label="Volgens onze timesheets" waarde={onze === null ? "–" : formatCurrency(onze)} sub={uren ? `${formatHours(uren.hours)} uur, ${metBtw ? "met" : "zonder"} btw` : "geen timesheet"} leeg={onze === null} />
        <Kpi label="Verschil" waarde={verschil === null ? "–" : formatCurrency(verschil)} sub={verschil === null ? "niet te berekenen" : Math.abs(verschil) <= 1 ? "klopt" : verschil > 0 ? "hij vraagt te veel" : "hij vraagt te weinig"} leeg={verschil === null} rood={afwijking} />
        <Kpi label={betaald ? "Betaald" : "Wij betalen"} waarde={formatCurrency(inv.amount)} sub={betaald && inv.paidDate ? `op ${formatDate(inv.paidDate)}` : "totaal met btw"} />
      </KpiStrook>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-4">
          <Blok titel="Onze timesheets">
            {inv.weeks.length === 0 ? (
              <p className="px-4 py-6 text-[13px] text-ink-500">Geen timesheets in deze periode.</p>
            ) : (
              <table className={SECTIE_TABEL}>
                <thead>
                  <tr>
                    <th className={SECTIE_TH}>Week</th>
                    <th className={SECTIE_TH}>Uren</th>
                    <th className={SECTIE_TH}>Zonder btw</th>
                    <th className={SECTIE_TH}><span className="sr-only">Openen</span></th>
                  </tr>
                </thead>
                <tbody>
                  {inv.weeks.map((x) => (
                    <tr key={x.timesheetId}>
                      <td className={SECTIE_TD}>
                        <span className="block font-medium text-ink-900">{x.weekLabel}</span>
                        <span className="block text-[12px] text-ink-500">{x.clientName}</span>
                      </td>
                      <td className={`${SECTIE_TD} tabular-nums`}>{formatHours(x.hours)}</td>
                      <td className={`${SECTIE_TD} tabular-nums`}>{formatCurrency(x.buyTotal)}</td>
                      <td className={SECTIE_TD}>
                        {x.weekKey && <Link href={`/facturatie/${x.placementId}/${x.weekKey}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Openen</Link>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Blok>

          {inv.activePlacements.length > 0 && (
            <Blok titel="Afgesproken tarief">
              {inv.activePlacements.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]">
                  <span className="min-w-0">
                    <span className="block font-medium text-ink-900">{formatCurrency(p.costRate)}{tariefSuffix(p)}</span>
                    <span className="block truncate text-[12px] text-ink-500">{p.clientName}</span>
                  </span>
                  <Link href={`/facturatie/afspraken/${p.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Afspraken</Link>
                </div>
              ))}
            </Blok>
          )}

          <Blok titel="Boekhouding">
            <div className="space-y-3 p-4 text-[13px]">
              <p className="flex justify-between"><span className="text-ink-500">Btw op de factuur</span><span className="font-medium tabular-nums">{inv.vatAmount == null ? "niet gelezen" : formatCurrency(inv.vatAmount)}</span></p>
              {inv.kilometers != null && <p className="flex justify-between"><span className="text-ink-500">Kilometers</span><span className="font-medium tabular-nums">{formatHours(inv.kilometers)}</span></p>}
              {inv.notes && <p className="text-ink-700">{inv.notes}</p>}
              <form action={setReceivedVatFlag} className="flex items-center justify-between gap-3 border-t border-ink-100 pt-3">
                <input type="hidden" name="id" value={inv.id} />
                <label className="flex cursor-pointer items-center gap-2.5 font-medium text-ink-900">
                  <input type="checkbox" name="countForVat" defaultChecked={inv.countForVat} className="h-4 w-4 rounded border-ink-300 accent-brand-600" />
                  Btw terugvragen
                </label>
                <SubmitButton size="sm" variant="outline" pendingLabel="Opslaan…">Opslaan</SubmitButton>
              </form>
              {isSnelStartConnected() &&
                (inv.snelstartId ? (
                  <p className="flex items-center gap-1.5 border-t border-ink-100 pt-3 text-ink-600"><BookUp className="h-4 w-4" /> Staat in SnelStart</p>
                ) : (
                  <form action={pushReceivedInvoiceToSnelStart} className="border-t border-ink-100 pt-3">
                    <input type="hidden" name="id" value={inv.id} />
                    <SubmitButton size="sm" variant="outline" pendingLabel="Boeken…"><BookUp /> Naar SnelStart</SubmitButton>
                  </form>
                ))}
            </div>
          </Blok>

          <details className="rounded-lg border border-ink-200 bg-white">
            <summary className="cursor-pointer px-4 py-3 text-[13px] font-medium text-ink-600 hover:text-ink-900">Fout gemaakt? Verwijderen of opnieuw beginnen</summary>
            <div className="flex flex-wrap gap-2 border-t border-ink-100 p-4">
              <ConfirmSubmit
                action={deleteReceivedInvoice}
                id={inv.id}
                trigger="button"
                variant="outline"
                confirmVariant="danger"
                message="Deze factuur verwijderen?"
                description="Alleen deze factuur gaat weg. De timesheet en de week blijven staan."
                confirmLabel="Verwijderen"
              >
                Alleen de factuur verwijderen
              </ConfirmSubmit>
              {!betaald && (
                <ConfirmSubmit
                  action={resetWeekVanuitFactuur}
                  id={inv.id}
                  trigger="button"
                  variant="outline"
                  confirmVariant="danger"
                  message="Deze week helemaal opnieuw beginnen?"
                  description="Dit verwijdert deze factuur, de timesheet van deze week en een eventueel concept voor de klant. Verstuurde of betaalde facturen blijven staan."
                  confirmLabel="Verwijderen en opnieuw"
                >
                  <span className="inline-flex items-center gap-2"><RotateCcw /> Hele week opnieuw</span>
                </ConfirmSubmit>
              )}
            </div>
          </details>
        </div>

        <div className="lg:sticky lg:top-16">
          <Blok
            titel="Zijn factuur"
            actie={inv.hasFile && <a href={`/api/ontvangen-factuur/${inv.id}`} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "ghost", size: "sm" })}><ExternalLink /> Groot openen</a>}
          >
            {inv.hasFile ? (
              <iframe src={`/api/ontvangen-factuur/${inv.id}`} title={inv.originalName ?? "Factuur"} className="h-[calc(100vh-150px)] min-h-[560px] w-full bg-ink-50" />
            ) : (
              <p className="px-4 py-12 text-center text-[13px] text-ink-500">Er zit geen bestand bij deze factuur.</p>
            )}
          </Blok>
        </div>
      </div>
    </div>
  );
}
