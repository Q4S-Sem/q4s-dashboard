import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Pencil, Mail, Phone, Globe, MapPin, Building2, Briefcase, StickyNote, Receipt, Plus, MoreHorizontal,
  Hash, Percent, Flag, Clock, Users, ArrowLeft,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { DossierTabs } from "@/components/dossier-tabs";
import { Initiaal, Pil, Eigenschap } from "@/components/ui/lijst";
import { domein } from "@/lib/lijst";
import { db } from "@/lib/db";
import { deleteClient } from "../../actions";
import { getClient, getDossierCounts } from "./data";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const client = await getClient(id);
  return { title: client?.companyName ?? "Klant" };
}

const RAILKOP = "mb-1.5 flex items-center text-[11.5px] font-bold tracking-[0.06em] text-ink-400 uppercase";

/**
 * Het klantdossier (v2): kop met acties, tabbladen, en rechts een vaste rail met
 * alle bedrijfs-, factuur- en contactgegevens. Alleen de inhoud links wisselt
 * per tabblad. `bewerken/` valt buiten deze route-groep.
 */
export default async function KlantDossierLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [client, counts, actief] = await Promise.all([
    getClient(id),
    getDossierCounts(id),
    db.placement.count({ where: { clientId: id, status: "ACTIVE" } }),
  ]);
  if (!client) notFound();

  const plaats = [client.postalCode, client.city].filter(Boolean).join(" ");
  const adres = [client.address, plaats].filter(Boolean).join(", ");
  const website = client.website ? (client.website.startsWith("http") ? client.website : `https://${client.website}`) : null;

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <div className="grid min-h-[calc(100vh-70px)] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {/* Kop */}
          <div className="border-b border-ink-100 px-6 pt-5 lg:px-7">
            <Link href="/klanten" className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-ink-900">
              <ArrowLeft className="h-3.5 w-3.5" /> Klanten
            </Link>
            <div className="flex flex-wrap items-center gap-3.5">
              <Initiaal naam={client.companyName} groot />
              <div className="min-w-0">
                <h1 className="truncate text-[22px] font-bold tracking-[-0.025em] text-ink-900">{client.companyName}</h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-ink-500 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-ink-400">
                  {client.city && <span className="flex items-center gap-1.5"><MapPin />{client.city}</span>}
                  {website && (
                    <a href={website} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-ink-900">
                      <Globe />{domein(client.website!)}
                    </a>
                  )}
                  <Pil toon={actief > 0 ? "groen" : "grijs"}>{actief > 0 ? `${actief} actief` : "Geen lopend werk"}</Pil>
                </div>
              </div>
              <div className="ml-auto flex items-center gap-2">
                {client.phone && (
                  <a href={`tel:${client.phone}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    <Phone className="h-4 w-4" /> Bellen
                  </a>
                )}
                {client.email && (
                  <a href={`mailto:${client.email}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    <Mail className="h-4 w-4" /> Mailen
                  </a>
                )}
                <Link href="/plaatsingen/nieuw" className={buttonVariants({ size: "sm" })}>
                  <Plus className="h-4 w-4" /> Plaatsing
                </Link>
                <details className="relative">
                  <summary
                    aria-label="Meer acties"
                    className={buttonVariants({ variant: "outline", size: "sm", className: "w-8 list-none px-0 [&::-webkit-details-marker]:hidden" })}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </summary>
                  <div className="absolute right-0 z-30 mt-1.5 w-48 rounded-xl border border-ink-200 bg-white p-1 shadow-[0_12px_32px_rgb(16_24_40/0.14)]">
                    <Link href={`/klanten/${client.id}/bewerken`} className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] font-medium text-ink-700 hover:bg-canvas">
                      <Pencil className="h-4 w-4 text-ink-400" /> Gegevens bewerken
                    </Link>
                    <ConfirmSubmit action={deleteClient} id={client.id} message={`Klant "${client.companyName}" verwijderen?`}>
                      Verwijderen
                    </ConfirmSubmit>
                  </div>
                </details>
              </div>
            </div>
            <div className="mt-4">
              <DossierTabs
                base={`/klanten/${client.id}`}
                label="Klantdossier"
                tabs={[
                  { seg: "", label: "Overzicht", icon: <Building2 className="h-4 w-4" /> },
                  { seg: "plaatsingen", label: "Plaatsingen", icon: <Briefcase className="h-4 w-4" />, count: counts.placements },
                  { seg: "facturen", label: "Facturen", icon: <Receipt className="h-4 w-4" />, count: counts.invoices },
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
              Bedrijf
              <Link href={`/klanten/${client.id}/bewerken`} title="Bewerken" className="ml-auto text-ink-400 hover:text-ink-900">
                <Pencil className="h-3.5 w-3.5" />
              </Link>
            </h2>
            <Eigenschap icoon={<Hash />} label="KvK">{client.kvkNumber}</Eigenschap>
            <Eigenschap icoon={<Percent />} label="BTW">{client.vatNumber}</Eigenschap>
            <Eigenschap icoon={<MapPin />} label="Adres">
              {adres ? <span title={adres}>{adres}</span> : null}
            </Eigenschap>
            <Eigenschap icoon={<Flag />} label="Land">{client.country}</Eigenschap>
            <Eigenschap icoon={<Phone />} label="Telefoon">
              {client.phone ? <a href={`tel:${client.phone}`} className="hover:underline">{client.phone}</a> : null}
            </Eigenschap>
          </section>
          <section>
            <h2 className={RAILKOP}>Facturatie</h2>
            <Eigenschap icoon={<Mail />} label="Factuurmail">
              {client.invoiceEmail ? (
                <a href={`mailto:${client.invoiceEmail}`} title={client.invoiceEmail} className="text-brand-700 hover:underline">{client.invoiceEmail}</a>
              ) : null}
            </Eigenschap>
            {client.invoiceEmail2 && <Eigenschap icoon={<Mail />} label="Tweede adres">{client.invoiceEmail2}</Eigenschap>}
            <Eigenschap icoon={<Clock />} label="Termijn">{`${client.paymentTermDays} dagen`}</Eigenschap>
            <Eigenschap icoon={<Receipt />} label="Verzamelen">
              {{ MONTH: "Per maand", FOUR_WEEKS: "Per 4 weken", WEEK: "Per week" }[client.billingCycle] ?? client.billingCycle}
            </Eigenschap>
          </section>
          <section>
            <h2 className={RAILKOP}>
              Contactpersonen <span className="ml-1.5 font-semibold text-ink-300">{client.crmContacts.length + (client.contactName ? 1 : 0)}</span>
            </h2>
            <ul className="space-y-1">
              {client.contactName && (
                <Persoon naam={client.contactName} sub={["Hoofdcontact", client.phone].filter(Boolean).join(" · ")} mail={client.email} />
              )}
              {client.crmContacts.map((c) => (
                <Persoon
                  key={c.id}
                  naam={`${c.firstName} ${c.lastName ?? ""}`.trim()}
                  sub={[c.role, c.phone].filter(Boolean).join(" · ") || "—"}
                  mail={c.email}
                />
              ))}
            </ul>
            <div className="mt-2">
              {/* Het contactformulier staat in CRM; met ?clientId staat deze klant
                  er al in, zodat het contact meteen in deze rail terugkomt. */}
              <Link
                href={`/crm/contacten/nieuw?clientId=${client.id}`}
                title="Een contactpersoon bij deze klant aanmaken"
                className={buttonVariants({ variant: "ghost", size: "sm", className: "w-full sm:w-auto" })}
              >
                <Users className="h-4 w-4" /> HR, planner of administratie toevoegen
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Persoon({ naam, sub, mail }: { naam: string; sub: string; mail: string | null }) {
  return (
    <li className="flex items-center gap-2.5 py-1.5">
      <span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-ink-200 text-[10.5px] font-bold text-ink-700">
        {naam.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold text-ink-900">{naam}</p>
        <p className="truncate text-[12px] text-ink-400">{sub}</p>
      </div>
      {mail && (
        <a href={`mailto:${mail}`} title={mail} className="grid h-7 w-7 place-items-center rounded-md text-ink-400 hover:bg-ink-100 hover:text-ink-900">
          <Mail className="h-3.5 w-3.5" />
        </a>
      )}
    </li>
  );
}
