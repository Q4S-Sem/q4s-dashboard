import { notFound } from "next/navigation";
import { Check, ExternalLink, Sparkles } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { buttonVariants } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Initiaal, Pil } from "@/components/ui/lijst";
import { SubmitButton } from "@/components/ui/submit-button";
import { isAIConfigured } from "@/lib/ai";
import { db } from "@/lib/db";
import { EXPENSE_CATEGORIES } from "@/lib/domain";
import { bonStatus } from "@/lib/facturatie-lijsten";
import { formatCurrency, formatDate } from "@/lib/utils";
import { deleteExpense, extractExpense, updateExpense } from "../../inkoop/declaraties-actions";
import { Melding } from "../../TestBron";

// ---------------------------------------------------------------------------
// Eén bonnetje nakijken: links de bon, rechts wat ervan is uitgelezen. De AI vult
// voor, de mens keurt goed. Er wordt hier niets uitbetaald; "Uitbetaald" legt
// alleen vast dat het geld eruit is.
// ---------------------------------------------------------------------------

export const metadata = { title: "Bonnetje" };
export const dynamic = "force-dynamic";

const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const VINK = "mt-0.5 h-4 w-4 shrink-0 rounded border-ink-300 accent-brand-600";

export default async function BonPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ fout?: string }>;
}) {
  const { id } = await params;
  const { fout } = await searchParams;

  const [bon, personen] = await Promise.all([
    db.expense.findUnique({
      where: { id },
      include: { consultant: { select: { firstName: true, lastName: true } }, invoiceLine: { select: { invoice: { select: { number: true } } } } },
    }),
    db.consultant.findMany({
      where: { active: true },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      select: { id: true, firstName: true, lastName: true },
    }),
  ]);
  if (!bon) notFound();

  const src = bon.fileName ? `/api/declaraties/${bon.id}` : null;
  const naam = bon.vendor?.trim() || "Onbekende leverancier";
  const st = bonStatus({
    status: bon.status,
    doorbelast: bon.invoiceLineId !== null,
    voorQ4S: bon.forQ4S,
    naam: bon.consultant ? `${bon.consultant.firstName} ${bon.consultant.lastName}` : null,
  });

  return (
    <div className="space-y-4">
      <BackLink href="/facturatie/bonnetjes">Terug naar bonnetjes</BackLink>

      <div className="flex flex-wrap items-center gap-3.5">
        <Initiaal naam={naam} groot />
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2.5 text-[22px] font-bold tracking-[-0.025em] text-ink-900">
            {naam} <Pil toon={st.toon}>{st.label}</Pil>
          </h1>
          <p className="text-[13px] text-ink-500">{[formatCurrency(bon.amount), bon.date ? formatDate(bon.date) : "geen datum"].join(" · ")}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {isAIConfigured() && src && (
            <form action={extractExpense}>
              <input type="hidden" name="id" value={bon.id} />
              <SubmitButton size="sm" variant="outline" pendingLabel="Bezig met lezen…"><Sparkles /> Opnieuw uitlezen</SubmitButton>
            </form>
          )}
          <ConfirmSubmit action={deleteExpense} id={bon.id} message="Dit bonnetje verwijderen?" description="De bon verdwijnt uit de administratie. Dit kun je niet terugdraaien.">
            Verwijderen
          </ConfirmSubmit>
        </div>
      </div>

      {fout === "ai" && <Melding toon="rood">Uitlezen is mislukt. Vul de velden zelf in.</Melding>}
      {fout === "onvolledig" && <Melding toon="rood">Opgeslagen, maar nog niet goedgekeurd: kies eerst van wie de bon is en vul het bedrag in.</Melding>}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="overflow-hidden rounded-lg border border-ink-200 bg-white lg:sticky lg:top-16">
          <div className="flex h-12 items-center justify-between border-b border-ink-100 px-4">
            <h2 className="text-[15px] font-semibold text-ink-900">De bon</h2>
            {src && <a href={src} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "ghost", size: "sm" })}><ExternalLink /> Groot openen</a>}
          </div>
          {!src ? (
            <p className="px-4 py-12 text-center text-[13px] text-ink-500">Met de hand ingevoerd, er hoort geen bon bij.</p>
          ) : /^image\//.test(bon.mimeType ?? "") ? (
            // eslint-disable-next-line @next/next/no-img-element -- route achter inlog, niet via de Next-image-optimalisatie
            <img src={src} alt={`Bonnetje van ${naam}`} className="max-h-[calc(100vh-190px)] w-full bg-ink-50 object-contain" />
          ) : (
            <iframe src={src} title={bon.originalName ?? "Bonnetje"} className="h-[calc(100vh-190px)] min-h-[420px] w-full bg-ink-50" />
          )}
        </section>

        <form action={updateExpense} data-no-persist className="rounded-lg border border-ink-200 bg-white">
          <input type="hidden" name="id" value={bon.id} />
          <div className="flex h-12 items-center border-b border-ink-100 px-4">
            <h2 className="text-[15px] font-semibold text-ink-900">Klopt dit met de bon?</h2>
          </div>
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Field label="Van wie is de bon?" htmlFor="consultantId" className="sm:col-span-2">
              <Select id="consultantId" name="consultantId" defaultValue={bon.forQ4S ? "Q4S" : (bon.consultantId ?? "")}>
                <option value="">Kies een persoon</option>
                <option value="Q4S">Q4S zelf (eigen kosten)</option>
                {personen.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}
              </Select>
            </Field>
            <Field label="Winkel of leverancier" htmlFor="vendor">
              <Input id="vendor" name="vendor" defaultValue={bon.vendor ?? ""} />
            </Field>
            <Field label="Datum" htmlFor="date">
              <Input id="date" name="date" type="date" defaultValue={bon.date ? isoDate(bon.date) : ""} />
            </Field>
            <Field label="Bedrag met btw" htmlFor="amount">
              <Input id="amount" name="amount" type="number" step="0.01" defaultValue={bon.amount || ""} placeholder="0,00" />
            </Field>
            <Field label="Soort" htmlFor="category">
              <Select id="category" name="category" defaultValue={bon.category}>
                {EXPENSE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </Select>
            </Field>
            <Field label="Btw" htmlFor="vatRate" hint="Hiermee rekenen we het btw-bedrag uit.">
              <Select id="vatRate" name="vatRate" defaultValue={bon.vatRate != null ? String(bon.vatRate) : ""}>
                <option value="">Weet ik niet</option>
                <option value="21">21%</option>
                <option value="9">9%</option>
                <option value="0">Geen btw</option>
              </Select>
            </Field>
            <Field label="Btw-bedrag" htmlFor="vatAmount" hint="Alleen invullen als het op de bon staat.">
              <Input id="vatAmount" name="vatAmount" type="number" step="0.01" defaultValue={bon.vatAmount ?? ""} placeholder="0,00" />
            </Field>
            <Field label="Omschrijving" htmlFor="description" className="sm:col-span-2">
              <Textarea id="description" name="description" rows={2} defaultValue={bon.description ?? ""} />
            </Field>
            <label className="flex cursor-pointer items-start gap-2.5 text-[13px]">
              <input type="checkbox" name="rebill" defaultChecked={bon.rebill} className={VINK} />
              <span>
                <span className="block font-medium text-ink-900">Klant betaalt deze bon</span>
                <span className="block text-ink-500">
                  {bon.invoiceLine ? `Staat al op factuur ${bon.invoiceLine.invoice.number}. Die verandert niet mee.` : "Je kunt hem na goedkeuren op de factuur van deze persoon zetten."}
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5 text-[13px]">
              <input type="checkbox" name="vatDeductible" defaultChecked={bon.vatDeductible} className={VINK} />
              <span>
                <span className="block font-medium text-ink-900">Btw terugvragen</span>
                <span className="block text-ink-500">Uitzetten bij eten en drinken.</span>
              </span>
            </label>
            {bon.aiNotes && <p className="rounded-md bg-ink-50 px-3 py-2 text-[12.5px] text-ink-600 sm:col-span-2">Bij het uitlezen: {bon.aiNotes}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 px-4 py-3">
            {bon.status === "NEW" && <SubmitButton name="status" value="REJECTED" variant="ghost">Afkeuren</SubmitButton>}
            {bon.status !== "NEW" && <SubmitButton name="status" value="NEW" variant="ghost">Terug naar beoordelen</SubmitButton>}
            <span className="ml-auto" />
            <SubmitButton variant="outline">Alleen opslaan</SubmitButton>
            {bon.status === "NEW" && <SubmitButton name="status" value="APPROVED"><Check /> Goedkeuren</SubmitButton>}
            {bon.status === "APPROVED" && <SubmitButton name="status" value="PAID"><Check /> Uitbetaald</SubmitButton>}
          </div>
        </form>
      </div>
    </div>
  );
}
