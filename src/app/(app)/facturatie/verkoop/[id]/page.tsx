import { bonExBtw } from "@/lib/declaraties-doorbelasten";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, BellRing, BookUp, CheckCircle2, Mail, Paperclip, Printer, Send } from "lucide-react";
import { timesheetBijlagen } from "@/lib/send-invoice";
import { BackLink } from "@/components/back-link";
import { db } from "@/lib/db";
import { Button, buttonVariants } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { INVOICE_STATUSES } from "@/lib/domain";
import { KLANTMAIL_UIT } from "@/lib/send-invoice";
import { herinneringAanDeBeurt } from "@/lib/cashflow";
import { invoicePdfHref } from "@/lib/factuur-bulk";
import { verkoopWeergaveStatus } from "@/lib/facturatie-lijsten";
import { isSnelStartConnected, snelStartMessage } from "@/lib/snelstart";
import { cn, formatCurrency, formatDate, round2 } from "@/lib/utils";
import { InvoiceEditForm } from "../InvoiceEditForm";
import {
  declaratiesToevoegen,
  deleteInvoice,
  pushInvoiceToSnelStart,
  sendInvoiceReminder,
  setInvoiceStatus,
  updateInvoice,
} from "../actions";

// ---------------------------------------------------------------------------
// ÉÉN verkoopfactuur: links het bewerkbare formulier, rechts de ECHTE PDF die
// live meeloopt terwijl je typt (dezelfde renderer als de verzending). Bovenaan
// de stappen van de trechter als knoppen — elk een bewuste klik.
// ---------------------------------------------------------------------------

export const metadata = { title: "Verkoopfactuur" };
export const dynamic = "force-dynamic";

/** Lokale-tijd-veilige "YYYY-MM-DD" voor een date-input. */
function toInput(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function StatusKnop({
  id,
  status,
  children,
  variant = "secondary",
}: {
  id: string;
  status: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "outline" | "success";
}) {
  return (
    <form action={setInvoiceStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" variant={variant}>
        {children}
      </Button>
    </form>
  );
}

export default async function VerkoopfactuurPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    fout?: string;
    snelstart?: string;
    opgeslagen?: string;
    declaraties?: string;
    herinnering?: string;
    nieuw?: string;
  }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const now = new Date();

  const invoice = await db.invoice.findUnique({
    where: { id },
    include: { client: { select: { companyName: true, email: true, invoiceEmail: true } }, lines: true },
  });
  if (!invoice) notFound();
  const gekoppeld = await timesheetBijlagen(invoice.id);
  const weekVan = new Map(invoice.lines.filter((l) => l.timesheetId).map((l) => [l.timesheetId!, l.weekNumber]));

  const weergave = verkoopWeergaveStatus(
    { status: invoice.status, dueDate: invoice.dueDate },
    now,
  );
  const teLaat = weergave === "OVERDUE";
  const heeftMail = Boolean(invoice.client.invoiceEmail?.trim() || invoice.client.email?.trim());
  const snelstartMelding = snelStartMessage(sp.snelstart);
  // Open declaraties (doorbelasten, goedgekeurd) van de personen op deze factuur.
  const personen = [
    ...new Set(
      (await db.placement.findMany({
        where: { id: { in: invoice.lines.map((l) => l.placementId).filter((x): x is string => !!x) } },
        select: { consultantId: true },
      })).map((p) => p.consultantId),
    ),
  ];
  const openBonnen =
    ["DRAFT", "READY"].includes(invoice.status) && personen.length
      ? await db.expense.findMany({
          where: { consultantId: { in: personen }, rebill: true, status: { in: ["APPROVED", "PAID"] }, invoiceLineId: null },
          select: { amount: true, vatAmount: true },
        })
      : [];
  const openBedrag = round2(openBonnen.reduce((s, b) => s + bonExBtw(b), 0));

  return (
    <div className="space-y-6">
      <BackLink href="/facturatie/verkoop">Terug naar verkoopfacturen</BackLink>

      {sp.declaraties === "1" && (
        <p className="flex items-start gap-2 rounded-sm border border-emerald-200 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> De declaraties staan nu als regels op de factuur (ex btw, onze btw erover).
        </p>
      )}
      {openBonnen.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-violet-200 bg-violet-50 px-4 py-2.5 text-[13px] text-violet-900">
          <span>
            <strong className="font-semibold">{openBonnen.length}</strong> goedgekeurde declaratie{openBonnen.length === 1 ? "" : "s"} om door te
            belasten ({formatCurrency(openBedrag)} ex btw) staan nog niet op een factuur.
          </span>
          <form action={declaratiesToevoegen}>
            <input type="hidden" name="id" value={invoice.id} />
            <SubmitButton size="sm" pendingLabel="Toevoegen…">
              Declaraties toevoegen
            </SubmitButton>
          </form>
        </div>
      )}
      {sp.opgeslagen === "1" && (
        <p className="flex items-start gap-2 rounded-sm border border-emerald-200 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> De factuur is opgeslagen.
        </p>
      )}
      {sp.nieuw === "1" && (
        <p className="flex items-start gap-2 rounded-sm border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Leeg concept met nummer{" "}
          <strong>{invoice.number}</strong>. Vul de regels, datums en btw hieronder in en sla op — er
          gaat niets naar de klant tot je hem verstuurt.
        </p>
      )}
      {sp.fout === "vergrendeld" && (
        <p className="flex items-start gap-2 rounded-sm border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Een verzonden of betaalde factuur kan
          niet verwijderd worden. Gebruik <strong>Annuleren</strong> — dan blijft de administratie
          staan en komen de urenstaten weer vrij.
        </p>
      )}
      {sp.herinnering && (
        <p
          className={cn(
            "flex items-start gap-2 rounded-sm border px-3 py-2 text-[13px]",
            sp.herinnering === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-200 bg-amber-50 text-amber-900",
          )}
        >
          <BellRing className="mt-0.5 h-4 w-4 shrink-0" />
          {sp.herinnering === "ok"
            ? "De betalingsherinnering is verstuurd, met de factuur als bijlage."
            : sp.herinnering === "geen-adres"
              ? "Geen herinnering verstuurd: deze klant heeft geen e-mailadres."
              : sp.herinnering === "niet-verzonden"
                ? "Alleen een verzonden, nog niet betaalde factuur kan herinnerd worden."
                : sp.herinnering === "te-vroeg"
                  ? "Geen herinnering verstuurd: de vorige is minder dan 7 dagen geleden verstuurd."
                  : "De herinnering kon niet verstuurd worden."}
        </p>
      )}
      {snelstartMelding && (
        <p
          className={cn(
            "rounded-sm border px-3 py-2 text-[13px]",
            snelstartMelding.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700",
          )}
        >
          {snelstartMelding.text}
        </p>
      )}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="q4s-display text-[22px]">
              {invoice.number}
            </h1>
            <StatusBadge options={INVOICE_STATUSES} value={weergave} />
          </div>
          <p className="mt-1 text-[13px] text-ink-500">
            {invoice.client.companyName} · {formatCurrency(invoice.total)} incl. btw · vervalt{" "}
            <span className={teLaat ? "font-semibold text-red-700" : undefined}>
              {formatDate(invoice.dueDate)}
            </span>
            {invoice.reminderCount > 0 && (
              <>
                {" "}
                · {invoice.reminderCount}× herinnerd
                {invoice.reminderSentAt ? ` (${formatDate(invoice.reminderSentAt)})` : ""}
              </>
            )}
          </p>
          {!heeftMail && (
            <p className="mt-1 text-xs text-amber-700">
              Deze klant heeft geen factuur-e-mailadres — vul dat eerst aan bij Klanten, anders kan
              de factuur niet verstuurd worden.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {invoice.status === "DRAFT" && (
            <>
              <StatusKnop id={invoice.id} status="READY" variant="primary">
                <Send className="h-4 w-4" /> Naar klaar
              </StatusKnop>
              <StatusKnop id={invoice.id} status="CANCELLED" variant="outline">
                Annuleren
              </StatusKnop>
            </>
          )}
          {invoice.status === "READY" && (
            <>
              <Link
                href={`/facturatie/verkoop/${invoice.id}/mail`}
                className={buttonVariants({ variant: "primary" })}
              >
                <Mail className="h-4 w-4" /> Mail voorbereiden
              </Link>
              <StatusKnop id={invoice.id} status="DRAFT" variant="outline">
                Terug naar concept
              </StatusKnop>
            </>
          )}
          {invoice.status === "SENT" && (
            <>
              <StatusKnop id={invoice.id} status="PAID" variant="success">
                Markeer als betaald
              </StatusKnop>
              {teLaat && KLANTMAIL_UIT && herinneringAanDeBeurt(invoice, new Date()) && (
                <Link href={`/facturatie/verkoop/${invoice.id}/mail?herinnering=1`} className={buttonVariants({ variant: "outline" })}>
                  <BellRing className="h-4 w-4" /> Herinnering voorbereiden
                </Link>
              )}
              {teLaat && !KLANTMAIL_UIT && (
                <ConfirmSubmit
                  action={sendInvoiceReminder}
                  id={invoice.id}
                  hidden={{ terug: "detail" }}
                  trigger="button"
                  variant="outline"
                  confirmVariant="primary"
                  confirmLabel="Herinnering sturen"
                  message={`Betalingsherinnering sturen voor ${invoice.number}?`}
                  description="Er gaat nu een e-mail naar de klant. De toon loopt op: 1e herinnering, 2e herinnering, daarna een aanmaning."
                >
                  <span className="inline-flex items-center gap-2">
                    <BellRing className="h-4 w-4" /> Betalingsherinnering
                  </span>
                </ConfirmSubmit>
              )}
              <StatusKnop id={invoice.id} status="CANCELLED" variant="outline">
                Crediteren / annuleren
              </StatusKnop>
            </>
          )}
          {invoice.status === "PAID" && (
            <StatusKnop id={invoice.id} status="SENT" variant="outline">
              Markeer als onbetaald
            </StatusKnop>
          )}
          {(invoice.status === "DRAFT" || invoice.status === "CANCELLED") && (
            <ConfirmSubmit
              action={deleteInvoice}
              id={invoice.id}
              message={`Factuur ${invoice.number} verwijderen?`}
              description="De urenstaten op deze factuur komen weer vrij om te factureren."
            >
              Verwijderen
            </ConfirmSubmit>
          )}

          {/* Handmatig naar de boekhouding; nooit automatisch, nooit twee keer. */}
          {isSnelStartConnected() &&
            (invoice.snelstartId ? (
              <span className="inline-flex items-center gap-1.5 rounded-sm bg-ink-100 px-3 py-1 text-[13px] font-medium text-ink-600">
                <BookUp className="h-4 w-4" /> In SnelStart geboekt
              </span>
            ) : (
              <form action={pushInvoiceToSnelStart}>
                <input type="hidden" name="id" value={invoice.id} />
                <SubmitButton variant="outline" pendingLabel="Boeken…">
                  <BookUp className="h-4 w-4" /> Naar SnelStart
                </SubmitButton>
              </form>
            ))}

          <a
            href={invoicePdfHref(invoice.id)}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline" })}
          >
            <Printer className="h-4 w-4" /> Printen / PDF
          </a>
          <Link href={`/facturatie/verkoop/${invoice.id}/mail`} className={buttonVariants({ variant: "outline" })}>
            <Mail className="h-4 w-4" /> Conceptmail bekijken
          </Link>
        </div>
      </div>

      {/* De ingescande timesheets die bij deze factuur horen (gaan mee als bijlage). */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-ink-200 bg-white px-4 py-2.5 text-[13px]">
        <span className="font-medium text-ink-700">Gekoppelde timesheets</span>
        {gekoppeld.map((s) => (
          <a
            key={s.id}
            href={`/api/inbox/${s.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-ink-200 px-2 py-1 hover:bg-ink-50"
          >
            <Paperclip className="h-3.5 w-3.5 text-ink-400" aria-hidden />
            {weekVan.get(s.timesheetId!) ? `Week ${weekVan.get(s.timesheetId!)} · ` : ""}
            {s.originalName}
          </a>
        ))}
        {gekoppeld.length === 0 && (
          <span className="text-amber-700">geen ingescande timesheet gevonden voor deze weken — de klant krijgt dan geen bijlage</span>
        )}
        {gekoppeld.length > 0 && <span className="text-ink-400">gaan als bijlage mee met de factuur-mail</span>}
      </div>

      <InvoiceEditForm
        action={updateInvoice}
        cancelHref="/facturatie/verkoop"
        previewUrl={`/facturatie/verkoop/${invoice.id}/voorbeeld`}
        invoice={{
          id: invoice.id,
          number: invoice.number,
          issueDate: toInput(invoice.issueDate),
          dueDate: toInput(invoice.dueDate),
          vatRate: invoice.vatRate,
          notes: invoice.notes,
          lines: invoice.lines.map((l) => ({
            id: l.id,
            description: l.description,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
          })),
        }}
      />
    </div>
  );
}
