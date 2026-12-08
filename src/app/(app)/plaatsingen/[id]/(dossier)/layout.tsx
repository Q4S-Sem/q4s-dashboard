import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft, Archive, Building2, CalendarRange, Clock, Coins, CreditCard, FileText, Hash, HardHat,
  IdCard, LayoutGrid, Mail, MapPin, MoreHorizontal, Pencil, Percent, Phone, RotateCcw, StickyNote,
  Briefcase, Receipt, Trash2,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { DossierTabs } from "@/components/dossier-tabs";
import { Initiaal, Pil, Eigenschap } from "@/components/ui/lijst";
import { DISCIPLINES, EMPLOYMENT_TYPES, PLACEMENT_STATUSES, labelFor } from "@/lib/domain";
import { formatCurrency, formatDate, round2 } from "@/lib/utils";
import { aantalToeslagen } from "@/lib/plaatsingen-lijst";
import { isDagtarief, tariefSuffix } from "@/lib/toeslag";
import { archivePlacement, deletePlacement, restorePlacement } from "../../actions";
import { getPlacement, getDossierCounts } from "./data";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const placement = await getPlacement(id);
  return { title: placement?.title ?? "Plaatsing" };
}

const RAILKOP = "mb-1.5 flex items-center text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase";

const STATUS_TOON = { ACTIVE: "groen", INCOMPLETE: "amber", ENDED: "grijs", ARCHIVED: "grijs" } as const;

/**
 * Het plaatsing-dossier (v2): kop met acties, de mapjes, en rechts een vaste
 * rail met de tarieven, de periode, de klant en de werknemer. Alleen de inhoud
 * links wisselt per mapje. `bewerken/` valt bewust buiten deze route-groep.
 */
export default async function PlaatsingDossierLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [p, counts] = await Promise.all([getPlacement(id), getDossierCounts(id)]);
  if (!p) notFound();

  const naam = `${p.consultant.firstName} ${p.consultant.lastName}`.trim();
  const eenheid = tariefSuffix(p);
  const marge = round2(p.chargeRate - p.costRate);
  const margePct = p.chargeRate > 0 ? (marge / p.chargeRate) * 100 : 0;
  const toeslagen = aantalToeslagen(p);
  // Eigen loondienst-personeel krijgt salaris, geen inkoopfactuur: dan zijn
  // KvK/BTW/IBAN niet nodig en heet de inkoop "loonkost".
  const eigenPersoneel = p.consultant.employmentType === "LOONDIENST";
  const c = p.consultant;
  const plaats = [c.postalCode, c.city].filter(Boolean).join(" ");
  const adres = [c.address, plaats].filter(Boolean).join(", ");

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <div className="grid min-h-[calc(100vh-70px)] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {/* Kop */}
          <div className="border-b border-ink-100 px-6 pt-5 lg:px-7">
            <Link href="/plaatsingen" className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-ink-900">
              <ArrowLeft className="h-3.5 w-3.5" /> Plaatsingen
            </Link>
            <div className="flex flex-wrap items-center gap-3.5">
              <Initiaal naam={naam} groot />
              <div className="min-w-0">
                <h1 className="truncate text-[22px] font-bold tracking-[-0.025em] text-ink-900">{naam}</h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-ink-500 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-ink-400">
                  <span className="flex items-center gap-1.5"><Briefcase />{p.title}</span>
                  {p.client ? (
                    <Link href={`/klanten/${p.clientId}`} className="flex items-center gap-1.5 hover:text-ink-900">
                      <Building2 />{p.client.companyName}
                    </Link>
                  ) : (
                    <span className="flex items-center gap-1.5 text-ink-400"><Building2 />geen klant</span>
                  )}
                  <span className="flex items-center gap-1.5">
                    <CalendarRange />
                    {formatDate(p.startDate)} – {p.endDate ? formatDate(p.endDate) : "heden"}
                  </span>
                  {p.workLocation && <span className="flex items-center gap-1.5"><MapPin />{p.workLocation}</span>}
                  <Pil toon={STATUS_TOON[p.getoondeStatus as keyof typeof STATUS_TOON] ?? "grijs"}>
                    {labelFor(PLACEMENT_STATUSES, p.getoondeStatus)}
                  </Pil>
                </div>
              </div>
              <div className="ml-auto flex items-center gap-2">
                {c.phone && (
                  <a href={`tel:${c.phone}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    <Phone className="h-4 w-4" /> Bellen
                  </a>
                )}
                {c.email && (
                  <a href={`mailto:${c.email}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    <Mail className="h-4 w-4" /> Mailen
                  </a>
                )}
                <Link href={`/plaatsingen/${p.id}/uren`} className={buttonVariants({ size: "sm" })}>
                  <Clock className="h-4 w-4" /> Uren
                </Link>
                <details className="relative">
                  <summary
                    aria-label="Meer acties"
                    className={buttonVariants({ variant: "outline", size: "sm", className: "w-8 list-none px-0 [&::-webkit-details-marker]:hidden" })}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </summary>
                  <div className="absolute right-0 z-30 mt-1.5 w-56 rounded-xl border border-ink-200 bg-white p-1 shadow-[0_12px_32px_rgb(16_24_40/0.14)]">
                    <Link href={`/plaatsingen/${p.id}/bewerken`} className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] font-medium text-ink-700 hover:bg-canvas">
                      <Pencil className="h-4 w-4 text-ink-400" /> Plaatsing bewerken
                    </Link>
                    {p.status === "ARCHIVED" ? (
                      <ConfirmSubmit
                        action={restorePlacement}
                        id={p.id}
                        variant="ghost"
                        message={`${naam} weer in dienst nemen?`}
                        description="De plaatsing gaat terug naar actief met alle tarieven en gegevens. Je past daarna de start- en einddatum aan."
                      >
                        <RotateCcw className="h-4 w-4" /> Terugzetten
                      </ConfirmSubmit>
                    ) : (
                      <ConfirmSubmit
                        action={archivePlacement}
                        id={p.id}
                        variant="ghost"
                        confirmVariant="primary"
                        confirmLabel="Archiveren"
                        message={`${naam} uit dienst — plaatsing archiveren?`}
                        description="De plaatsing verdwijnt uit de lijst en de facturatie en gaat naar het archief. Er wordt niets verwijderd: met één klik zet je hem terug."
                      >
                        <Archive className="h-4 w-4" /> Archiveren
                      </ConfirmSubmit>
                    )}
                    <ConfirmSubmit
                      action={deletePlacement}
                      id={p.id}
                      variant="ghost"
                      confirmVariant="danger"
                      confirmLabel="Toch verwijderen"
                      message={`Plaatsing "${p.title}" van ${naam} verwijderen?`}
                      description="De bijbehorende urenstaten en facturatie-historie worden ook verwijderd. Dit kan niet ongedaan gemaakt worden. Is het werk klaar? Archiveer de plaatsing dan liever."
                    >
                      <Trash2 className="h-4 w-4" /> Verwijderen
                    </ConfirmSubmit>
                  </div>
                </details>
              </div>
            </div>
            <div className="mt-4">
              <DossierTabs
                base={`/plaatsingen/${p.id}`}
                label="Plaatsingdossier"
                tabs={[
                  { seg: "", label: "Overzicht", icon: <LayoutGrid className="h-4 w-4" /> },
                  { seg: "tarieven", label: "Tarieven", icon: <Coins className="h-4 w-4" />, count: toeslagen },
                  {
                    seg: "documenten",
                    label: "Documenten",
                    icon: <FileText className="h-4 w-4" />,
                    count: p.consultant.documents.length + counts.contracts,
                  },
                  { seg: "uren", label: "Uren", icon: <Clock className="h-4 w-4" />, count: counts.timesheets },
                  { seg: "notities", label: "Notities", icon: <StickyNote className="h-4 w-4" />, count: counts.notes },
                ]}
              />
            </div>
          </div>
          <div className="px-6 py-6 lg:px-7">{children}</div>
        </div>

        {/* Eigenschappen-rail */}
        <aside className="space-y-6 border-t border-ink-100 bg-ink-50/40 px-5 py-5 lg:border-t-0 lg:border-l">
          <section>
            <h2 className={RAILKOP}>
              Tarieven
              <Link href={`/plaatsingen/${p.id}/tarieven`} title="Alle toeslagen" className="ml-auto text-ink-400 hover:text-ink-900">
                <Coins className="h-3.5 w-3.5" />
              </Link>
            </h2>
            <Eigenschap icoon={<CreditCard />} label={eigenPersoneel ? "Loonkost" : "Inkoop"}>
              {p.costRate > 0 ? `${formatCurrency(p.costRate)}${eenheid}` : null}
            </Eigenschap>
            <Eigenschap icoon={<Coins />} label="Verkoop">
              {p.chargeRate > 0 ? `${formatCurrency(p.chargeRate)}${eenheid}` : null}
            </Eigenschap>
            <Eigenschap icoon={<Percent />} label="Marge">
              {p.chargeRate > 0 ? `${formatCurrency(marge)}${eenheid} · ${margePct.toFixed(1)}%` : null}
            </Eigenschap>
            <Eigenschap icoon={<Clock />} label="Tarief per">{isDagtarief(p) ? "dag" : "uur"}</Eigenschap>
            <Eigenschap icoon={<Percent />} label="Toeslagen">
              {toeslagen > 0 ? `${toeslagen} ingesteld` : null}
            </Eigenschap>
            {p.allIn && <Eigenschap icoon={<Coins />} label="All-in">Ja — geen toeslagen</Eigenschap>}
            <Eigenschap icoon={<Hash />} label="PO-nummer">{p.poNumber}</Eigenschap>
          </section>

          <section>
            <h2 className={RAILKOP}>
              Plaatsing
              <Link href={`/plaatsingen/${p.id}/bewerken`} title="Bewerken" className="ml-auto text-ink-400 hover:text-ink-900">
                <Pencil className="h-3.5 w-3.5" />
              </Link>
            </h2>
            <Eigenschap icoon={<Briefcase />} label="Functie">{p.title}</Eigenschap>
            <Eigenschap icoon={<CalendarRange />} label="Start">{formatDate(p.startDate)}</Eigenschap>
            <Eigenschap icoon={<CalendarRange />} label="Eind">
              {p.endDate ? formatDate(p.endDate) : <span className="font-medium text-ink-400">heden</span>}
            </Eigenschap>
            <Eigenschap icoon={<MapPin />} label="Werklocatie">{p.workLocation}</Eigenschap>
            <Eigenschap icoon={<Building2 />} label="Klant">
              {p.client ? (
                <Link href={`/klanten/${p.clientId}`} className="text-brand-700 hover:underline">{p.client.companyName}</Link>
              ) : null}
            </Eigenschap>
            <Eigenschap icoon={<Receipt />} label="Factuur t.a.v.">{p.invoiceAttention}</Eigenschap>
            <Eigenschap icoon={<IdCard />} label="Projectleider">{p.projectManager}</Eigenschap>
          </section>

          <section>
            <h2 className={RAILKOP}>
              Werknemer
              <Link href={`/werknemers/${p.consultantId}/bewerken`} title="Bewerken" className="ml-auto text-ink-400 hover:text-ink-900">
                <Pencil className="h-3.5 w-3.5" />
              </Link>
            </h2>
            <Eigenschap icoon={<HardHat />} label="Dossier">
              <Link href={`/werknemers/${p.consultantId}`} className="text-brand-700 hover:underline">{naam}</Link>
            </Eigenschap>
            <Eigenschap icoon={<HardHat />} label="Discipline">{labelFor(DISCIPLINES, c.discipline)}</Eigenschap>
            <Eigenschap icoon={<IdCard />} label="Dienstverband">{labelFor(EMPLOYMENT_TYPES, c.employmentType)}</Eigenschap>
            <Eigenschap icoon={<Phone />} label="Telefoon">
              {c.phone ? <a href={`tel:${c.phone}`} className="hover:underline">{c.phone}</a> : null}
            </Eigenschap>
            <Eigenschap icoon={<Mail />} label="E-mail">
              {c.email ? <a href={`mailto:${c.email}`} title={c.email} className="text-brand-700 hover:underline">{c.email}</a> : null}
            </Eigenschap>
            <Eigenschap icoon={<MapPin />} label="Adres">
              {adres ? <span title={adres}>{adres}</span> : null}
            </Eigenschap>
          </section>

          {/* Factuurgegevens van de geplaatste persoon — voor de inkoopfactuur
              (zelffacturatie). Eigen loondienst-personeel krijgt salaris. */}
          <section>
            <h2 className={RAILKOP}>
              Factuurgegevens
              <Link href={`/werknemers/${p.consultantId}/bewerken`} title="Bewerken" className="ml-auto text-ink-400 hover:text-ink-900">
                <Pencil className="h-3.5 w-3.5" />
              </Link>
            </h2>
            {eigenPersoneel ? (
              <p className="rounded-md border border-ink-200 bg-white px-3 py-2.5 text-[12.5px] text-ink-500">
                Eigen loondienst-medewerker: salaris, dus géén inkoopfactuur. KvK, BTW en IBAN zijn hier
                niet nodig — naar de klant gaat wél gewoon de verkoopfactuur.
              </p>
            ) : (
              <>
                <Eigenschap icoon={<Building2 />} label="Bedrijfsnaam">{c.companyName}</Eigenschap>
                <Eigenschap icoon={<Hash />} label="KvK">{c.kvkNumber}</Eigenschap>
                <Eigenschap icoon={<Percent />} label="BTW">{c.vatNumber}</Eigenschap>
                <Eigenschap icoon={<CreditCard />} label="IBAN">{c.iban}</Eigenschap>
              </>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
