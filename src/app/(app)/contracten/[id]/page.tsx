import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft, MoreHorizontal, AlertTriangle, CheckCircle2, Hash, Building2, Landmark, CreditCard,
  CalendarDays, Wallet, Briefcase, Clock, Mail, Percent, PenLine, FileText, User,
} from "lucide-react";
import { db } from "@/lib/db";
import { cn, formatDate } from "@/lib/utils";
import { ICOON_GROEP, buttonVariants } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { WordKnop } from "@/components/contract/WordKnop";
import { TaalSchakelaar } from "@/components/contract/TaalSchakelaar";
import { Initiaal, Pil, Eigenschap } from "@/components/ui/lijst";
import { getCompanySettings } from "@/lib/settings";
import { loadContractSheet } from "@/lib/contract-render";
import { ontbrekendeContractVelden } from "@/lib/contract-check";
import { statusPil, periodePil, type ContractRij } from "@/lib/contracten-lijst";
import { ContractForm } from "../ContractForm";
import { updateContract, deleteContract } from "../actions";
import { PrintMetControle } from "./PrintMetControle";

export const metadata = { title: "Contract nakijken" };
export const dynamic = "force-dynamic";

const RAILKOP = "mb-1.5 flex items-center text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase";

/**
 * Eén contract in dossier-opzet: kop met de opdrachtnemer, de status en de
 * downloads, links het invulformulier met het live voorbeeld, rechts een rail
 * met de afspraken op één rij (partijen, duur, vergoeding, ondertekening).
 */
export default async function ContractDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ opgeslagen?: string; error?: string; taal?: string }>;
}) {
  const { id } = await params;
  const { opgeslagen, error, taal: t } = await searchParams;
  const taal = t === "en" ? "en" : "nl";

  const [sheet, contract, settings] = await Promise.all([
    loadContractSheet(id),
    db.contract.findUnique({ where: { id } }),
    getCompanySettings(),
  ]);
  if (!sheet || !contract) notFound();
  const ontbreekt = ontbrekendeContractVelden(contract);

  // De pillen van de lijst hergebruiken, zodat kop en lijst hetzelfde zeggen.
  const rij = {
    soort: contract.consultantId ? ("zzp" as const) : ("los" as const),
    status: contract.status,
    eind: contract.endDate?.toISOString() ?? null,
    duur: contract.projectDuration,
    dossier: { contract: false, kvk: false, id: false },
  } as ContractRij;
  const st = statusPil(rij);
  const per = periodePil(rij);

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <div className="grid min-h-[calc(100vh-70px)] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {/* Kop */}
          <div className="border-b border-ink-100 px-6 pt-5 lg:px-7">
            <Link href="/contracten" className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-ink-900">
              <ArrowLeft className="h-3.5 w-3.5" /> Contracten
            </Link>
            <div className="flex flex-wrap items-center gap-3.5">
              <Initiaal naam={contract.contractorName || "Contract"} groot />
              <div className="min-w-0">
                <h1 className="truncate text-[22px] font-bold tracking-[-0.025em] text-ink-900">
                  Overeenkomst van opdracht
                  {contract.number && <span className="ml-2 font-semibold text-ink-300">{contract.number}</span>}
                </h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-ink-500 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-ink-400">
                  {contract.consultantId ? (
                    <Link href={`/werknemers/${contract.consultantId}`} className="flex items-center gap-1.5 hover:text-ink-900">
                      <User />{contract.contractorName || "Opdrachtnemer"}
                    </Link>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <User />{contract.contractorName || "Opdrachtnemer"}
                      <span className="text-amber-700">· nieuw persoon, nog niet gekoppeld</span>
                    </span>
                  )}
                  {contract.thirdParty && (
                    <span className="flex items-center gap-1.5"><Briefcase />{contract.thirdParty}</span>
                  )}
                  <Pil toon={st.toon}>{st.label}</Pil>
                  <Pil toon={per.toon}>{per.label}</Pil>
                </div>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <div className={ICOON_GROEP}>
                  <WordKnop
                    icoon
                    bestandsnaam={`Overeenkomst van opdracht - ${contract.contractorName || contract.number || ""}`}
                  />
                  <PrintMetControle href={`/contracten/${id}/print${taal === "en" ? "?taal=en" : ""}`} ontbreekt={ontbreekt} />
                </div>
                <details className="relative">
                  <summary
                    aria-label="Meer acties"
                    className={buttonVariants({ variant: "outline", size: "sm", className: "w-8 list-none px-0 [&::-webkit-details-marker]:hidden" })}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </summary>
                  <div className="absolute right-0 z-30 mt-1.5 w-52 rounded-xl border border-ink-200 bg-white p-1 shadow-[0_12px_32px_rgb(16_24_40/0.14)]">
                    {contract.placementId && (
                      <Link href={`/plaatsingen/${contract.placementId}`} className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] font-medium text-ink-700 hover:bg-canvas">
                        <Briefcase className="h-4 w-4 text-ink-400" /> Plaatsing openen
                      </Link>
                    )}
                    <Link href="/contracten/timesheet" className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] font-medium text-ink-700 hover:bg-canvas">
                      <Clock className="h-4 w-4 text-ink-400" /> Urenstaat
                    </Link>
                    <ConfirmSubmit
                      action={deleteContract}
                      id={id}
                      message={`Contract van "${contract.contractorName}" verwijderen?`}
                    >
                      Verwijderen
                    </ConfirmSubmit>
                  </div>
                </details>
              </div>
            </div>
            <p className="mt-3 pb-4 text-[13px] text-ink-500">
              Bewerk de gegevens onder Invulformulier; onder Voorbeeld zie je direct hoe het contract eruit rolt. De
              blauwe waarden zijn wat jij invult; de rest is de vaste modelovereenkomst.
            </p>
          </div>

          <div className="space-y-5 px-6 py-6 lg:px-7">
            {opgeslagen !== undefined && (
              <p className="flex items-start gap-2 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Contract opgeslagen.
              </p>
            )}
            {ontbreekt.length > 0 && (
              <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <b>Nog niet compleet</b> — vul aan vóór je het verstuurt: {ontbreekt.join(" · ")}
                </span>
              </p>
            )}
            {error === "verwijderen" && (
              <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Verwijderen mislukt.</p>
            )}

            <ContractForm
              action={updateContract}
              contract={contract}
              cancelHref="/contracten"
              taalKeuze={<TaalSchakelaar taal={taal} href={(x) => `/contracten/${id}${x === "en" ? "?taal=en" : ""}`} />}
              voorbeeld={{
                settings,
                logoSrc: sheet.logoSrc,
                handtekening: sheet.handtekening,
                taal,
              }}
            />
          </div>
        </div>

        {/* Eigenschappen-rail */}
        <aside className="space-y-6 border-t border-ink-100 bg-ink-50/40 px-5 py-5 lg:border-t-0 lg:border-l">
          <section>
            <h2 className={RAILKOP}>Opdrachtnemer</h2>
            <Eigenschap icoon={<User />} label="Naam">{contract.contractorName}</Eigenschap>
            <Eigenschap icoon={<Building2 />} label="Adres">
              {contract.contractorAddress.trim() ? (
                <span title={contract.contractorAddress}>{contract.contractorAddress}</span>
              ) : null}
            </Eigenschap>
            <Eigenschap icoon={<Landmark />} label="KvK">{contract.contractorKvk.trim() || null}</Eigenschap>
            <Eigenschap icoon={<Percent />} label="Btw">{contract.contractorVat.trim() || null}</Eigenschap>
            <Eigenschap icoon={<CreditCard />} label="IBAN">{contract.contractorIban.trim() || null}</Eigenschap>
          </section>
          <section>
            <h2 className={RAILKOP}>Opdracht</h2>
            <Eigenschap icoon={<Briefcase />} label="De Derde">{contract.thirdParty.trim() || null}</Eigenschap>
            <Eigenschap icoon={<Hash />} label="Nummer">{contract.number}</Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="Start">
              {contract.startDate ? formatDate(contract.startDate) : null}
            </Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="Einde">
              {contract.endDate ? formatDate(contract.endDate) : contract.projectDuration.trim() || null}
            </Eigenschap>
            <Eigenschap icoon={<Clock />} label="Opzegtermijn">{contract.noticePeriod.trim() || null}</Eigenschap>
          </section>
          <section>
            <h2 className={RAILKOP}>Vergoeding</h2>
            <Eigenschap icoon={<Wallet />} label="Uurtarief dag">{contract.rateDay.trim() || null}</Eigenschap>
            <Eigenschap icoon={<Wallet />} label="Dagtarief">{contract.rateDayFixed.trim() || null}</Eigenschap>
            <Eigenschap icoon={<Wallet />} label="Overuren">{contract.rateOvertime.trim() || null}</Eigenschap>
            <Eigenschap icoon={<Wallet />} label="Km-vergoeding">{contract.kmRate.trim() || null}</Eigenschap>
            <Eigenschap icoon={<Percent />} label="Btw verlegd">{contract.vatReverseCharge ? "Ja" : "Nee"}</Eigenschap>
            <Eigenschap icoon={<Mail />} label="Factuurmail">{contract.invoiceEmail.trim() || null}</Eigenschap>
            <Eigenschap icoon={<Clock />} label="Betaaltermijn">{`${contract.paymentTermDays} dagen`}</Eigenschap>
          </section>
          <section>
            <h2 className={RAILKOP}>Ondertekening</h2>
            <Eigenschap icoon={<PenLine />} label="Q4S">{contract.signerClient.trim() || null}</Eigenschap>
            <Eigenschap icoon={<PenLine />} label="Opdrachtnemer">{contract.signerContractor.trim() || null}</Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="Datum">
              {contract.signDate ? formatDate(contract.signDate) : null}
            </Eigenschap>
            <Eigenschap icoon={<CalendarDays />} label="Verstuurd">
              {contract.sentAt ? formatDate(contract.sentAt) : null}
            </Eigenschap>
            <Eigenschap icoon={<FileText />} label="Getekend stuk">
              {contract.signedDocumentId ? (
                <a
                  href={`/api/documents/${contract.signedDocumentId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand-700 hover:underline"
                >
                  Bekijken
                </a>
              ) : null}
            </Eigenschap>
          </section>
          {contract.notes && (
            <section>
              <h2 className={RAILKOP}>Notitie</h2>
              <p className={cn("rounded-[10px] border border-ink-200 bg-white px-3.5 py-2.5 text-[13px] whitespace-pre-wrap text-ink-700")}>
                {contract.notes}
              </p>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
