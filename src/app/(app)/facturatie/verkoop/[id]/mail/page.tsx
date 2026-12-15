import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, Paperclip } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { db } from "@/lib/db";
import { getCompanySettings } from "@/lib/settings";
import { salesSendData } from "@/lib/verzenden";
import { herinneringAanDeBeurt } from "@/lib/cashflow";
import { reminderSendData } from "@/lib/reminders";
import { KopieerKnop } from "@/components/ui/kopieer-knop";
import { invoicePdfHref } from "@/lib/factuur-bulk";
import { KLANTMAIL_UIT, timesheetBijlagen } from "@/lib/send-invoice";

export const metadata = { title: "Conceptmail verkoopfactuur" };

/** Precies de mail die de klant krijgt — bekijken vóór het versturen. Verstuurt niets. */
export default async function ConceptMailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ herinnering?: string }> }) {
  const { id } = await params;
  const [inv, settings] = await Promise.all([
    db.invoice.findUnique({ where: { id }, include: { client: true, lines: true } }),
    getCompanySettings(),
  ]);
  if (!inv) notFound();
  const factuur = salesSendData(inv, settings);
  const herinnering = (await searchParams).herinnering === "1";
  const nu = new Date();
  if (herinnering && (inv.status !== "SENT" || !herinneringAanDeBeurt(inv, nu))) {
    return <BackLink href={`/facturatie/verkoop/${id}`}>Nog geen herinnering nodig · terug naar de factuur</BackLink>;
  }
  const data = herinnering ? reminderSendData(inv, settings, inv.reminderCount + 1, Math.floor((nu.getTime() - inv.dueDate.getTime()) / 86_400_000)) : factuur;
  const urenstaten = herinnering ? [] : await timesheetBijlagen(id);

  return (
    <div className="space-y-6">
      <BackLink href={`/facturatie/verkoop/${id}`}>Terug naar de factuur</BackLink>
      <PageHeader
        title={herinnering ? "Concept betalingsherinnering" : "Conceptmail"}
        description={KLANTMAIL_UIT ? "Zo ziet de mail eruit. Mailen naar klanten staat nog uit — er wordt niets verstuurd." : "Zo gaat de mail naar de klant. Hier wordt niets verstuurd."}
      />
      <div className="flex flex-wrap gap-2">
        {data.to && <KopieerKnop text={data.to} label="Kopieer adres" variant="outline" />}
        <KopieerKnop text={data.subject} label="Kopieer onderwerp" variant="outline" />
        <KopieerKnop text={data.text} label="Kopieer mailtekst" />
      </div>
      <p className="text-sm text-ink-600">Voeg de bijlagen zelf toe. Versturen buiten Q4S wijzigt de status of herinneringsteller niet.</p>
      <Card className="divide-y divide-ink-100 text-[13px]">
        <div className="grid grid-cols-[6rem_1fr] gap-2 px-4 py-2.5">
          <span className="text-ink-400">Aan</span>
          <span className="font-medium text-ink-900">{data.to ?? <span className="text-red-600">geen factuur-e-mail bij de klant</span>}</span>
        </div>
        <div className="grid grid-cols-[6rem_1fr] gap-2 px-4 py-2.5">
          <span className="text-ink-400">Onderwerp</span>
          <span className="font-medium text-ink-900">{data.subject}</span>
        </div>
        <div className="grid grid-cols-[6rem_1fr] gap-2 px-4 py-2.5">
          <span className="text-ink-400">Bijlagen</span>
          <span className="flex flex-wrap gap-2">
            <a href={invoicePdfHref(id)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-md border border-ink-200 px-2 py-1 hover:bg-ink-50">
              <FileText className="h-3.5 w-3.5 text-brand-600" /> {factuur.pdfName}
            </a>
            {urenstaten.map((s) => (
              <a key={s.id} href={`/api/inbox/${s.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-md border border-ink-200 px-2 py-1 hover:bg-ink-50">
                <Paperclip className="h-3.5 w-3.5 text-ink-400" /> timesheet-{s.originalName}
              </a>
            ))}
            {!herinnering && urenstaten.length === 0 && <span className="text-amber-700">geen ingescande timesheet gevonden voor deze weken</span>}
          </span>
        </div>
      </Card>
      <Card className="overflow-hidden">
        <iframe title="Conceptmail" srcDoc={data.html} sandbox="" className="h-[720px] w-full border-0 bg-white" />
      </Card>
      <p className="text-xs text-ink-400">
        Klopt er iets niet? <Link href={`/facturatie/verkoop/${id}`} className="underline">Pas de factuur aan</Link> — de mail volgt vanzelf.
      </p>
    </div>
  );
}
