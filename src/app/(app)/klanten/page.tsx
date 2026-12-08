import Link from "next/link";
import { Building2, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import type { KlantLijstRij } from "@/lib/klanten-lijst";
import { KlantenTable } from "./KlantenTable";

export const metadata = { title: "Klanten" };

const max = (...d: (Date | null | undefined)[]) =>
  d.reduce<Date | null>((m, x) => (x && (!m || x > m) ? x : m), null);

export default async function KlantenPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const jaarStart = new Date(new Date().getFullYear(), 0, 1);
  const [clients, actief, omzet, open, laatsteFactuur, laatsteNotitie] = await Promise.all([
    db.client.findMany({
      orderBy: { companyName: "asc" },
      select: {
        id: true, companyName: true, city: true, website: true, contactName: true, phone: true,
        email: true, invoiceEmail: true, paymentTermDays: true, _count: { select: { placements: true } },
      },
    }),
    db.placement.findMany({
      where: { status: "ACTIVE", clientId: { not: null } },
      orderBy: { startDate: "desc" },
      select: { id: true, clientId: true, title: true, startDate: true, consultant: { select: { firstName: true, lastName: true } } },
    }),
    db.invoice.groupBy({
      by: ["clientId"],
      _sum: { total: true },
      where: { status: { in: ["SENT", "PAID", "OVERDUE"] }, issueDate: { gte: jaarStart } },
    }),
    db.invoice.groupBy({ by: ["clientId"], _sum: { total: true }, where: { status: { in: ["SENT", "OVERDUE"] } } }),
    db.invoice.groupBy({ by: ["clientId"], _max: { issueDate: true } }),
    db.activity.groupBy({ by: ["entityId"], _max: { createdAt: true }, where: { entityType: "client" } }),
  ]);

  const som = (rows: { clientId: string; _sum: { total: number | null } }[]) =>
    new Map(rows.map((r) => [r.clientId, r._sum.total ?? 0]));
  const omzetMap = som(omzet);
  const openMap = som(open);
  const factuurMap = new Map(laatsteFactuur.map((r) => [r.clientId, r._max.issueDate]));
  const notitieMap = new Map(laatsteNotitie.map((r) => [r.entityId, r._max.createdAt]));

  const rijen: KlantLijstRij[] = clients.map((c) => {
    const lopend = actief.filter((p) => p.clientId === c.id);
    return {
      id: c.id,
      companyName: c.companyName,
      city: c.city,
      website: c.website,
      contactName: c.contactName,
      phone: c.phone,
      email: c.email,
      invoiceEmail: c.invoiceEmail,
      paymentTermDays: c.paymentTermDays,
      placements: c._count.placements,
      lopend: lopend.map((p) => ({
        id: p.id,
        naam: `${p.consultant.firstName} ${p.consultant.lastName}`.trim(),
        functie: p.title,
        sinds: p.startDate.toISOString(),
      })),
      omzetJaar: omzetMap.get(c.id) ?? 0,
      openstaand: openMap.get(c.id) ?? 0,
      laatsteContact: max(factuurMap.get(c.id), notitieMap.get(c.id), lopend[0]?.startDate)?.toISOString() ?? null,
    };
  });

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      {error === "in-use" && (
        <p className="mx-6 mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          Deze klant kan niet verwijderd worden zolang er plaatsingen of facturen aan gekoppeld zijn.
        </p>
      )}
      {rijen.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<Building2 className="h-6 w-6" />}
            title="Nog geen klanten"
            description="Voeg je eerste klant toe om plaatsingen en facturen te kunnen aanmaken."
            action={
              <Link href="/klanten/nieuw" className={buttonVariants()}>
                <Plus className="h-4 w-4" /> Nieuwe klant
              </Link>
            }
          />
        </div>
      ) : (
        <KlantenTable klanten={rijen} jaar={jaarStart.getFullYear()} />
      )}
    </div>
  );
}
