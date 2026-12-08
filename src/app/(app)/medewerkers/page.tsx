import Link from "next/link";
import { IdCard, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { round2 } from "@/lib/utils";
import { certStatus } from "@/lib/evaluaties";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import type { MedewerkerLijstRij } from "@/lib/medewerkers-lijst";
import { MedewerkersTable } from "./MedewerkersTable";

export const metadata = { title: "Medewerkers" };
export const dynamic = "force-dynamic";

const max = (...d: (Date | null | undefined)[]) =>
  d.reduce<Date | null>((m, x) => (x && (!m || x > m) ? x : m), null);

export default async function MedewerkersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const nu = new Date();
  const jaar = nu.getFullYear();
  const jaarStart = new Date(jaar, 0, 1);
  const jaarEind = new Date(jaar + 1, 0, 1);

  const [employees, laatsteNotitie] = await Promise.all([
    db.employee.findMany({
      orderBy: [{ active: "desc" }, { firstName: "asc" }],
      select: {
        id: true, firstName: true, lastName: true, jobTitle: true, department: true,
        employmentType: true, email: true, phone: true, active: true, startDate: true,
        endDate: true, hoursPerWeek: true, vacationDaysPerYear: true,
        leaves: { where: { startDate: { gte: jaarStart, lt: jaarEind } }, select: { type: true, days: true } },
        bonuses: { where: { date: { gte: jaarStart, lt: jaarEind } }, select: { amount: true } },
        reviews: { where: { year: jaar }, select: { scorePct: true } },
        documents: { orderBy: { createdAt: "desc" }, select: { category: true, expiryDate: true, createdAt: true } },
        worklogs: { orderBy: { weekStart: "desc" }, take: 1, select: { weekStart: true } },
        detachering: {
          select: {
            placements: {
              orderBy: { startDate: "desc" },
              select: { id: true, title: true, status: true, startDate: true, client: { select: { companyName: true } } },
            },
          },
        },
      },
    }),
    db.activity.groupBy({ by: ["entityId"], _max: { createdAt: true }, where: { entityType: "employee" } }),
  ]);

  const notitieMap = new Map(laatsteNotitie.map((r) => [r.entityId, r._max.createdAt]));

  const rijen: MedewerkerLijstRij[] = employees.map((m) => {
    const plaatsingen = m.detachering?.placements ?? [];
    const lopend = plaatsingen.filter((p) => p.status === "ACTIVE");
    // Alleen diploma's/certificaten hebben een geldigheid; de rest telt mee in het totaal.
    const certs = m.documents.filter((d) => d.category === "DIPLOMA");
    const status = certs.map((d) => certStatus(d.expiryDate, nu));
    return {
      id: m.id,
      naam: `${m.firstName} ${m.lastName}`.trim(),
      jobTitle: m.jobTitle,
      department: m.department,
      employmentType: m.employmentType,
      email: m.email,
      phone: m.phone,
      actief: m.active,
      inDienst: m.startDate?.toISOString() ?? null,
      uitDienst: m.endDate?.toISOString() ?? null,
      urenPerWeek: round2(m.hoursPerWeek),
      lopend: lopend.map((p) => ({
        id: p.id,
        klant: p.client?.companyName ?? null,
        functie: p.title,
        sinds: p.startDate.toISOString(),
      })),
      detacheringen: plaatsingen.length,
      docs: {
        totaal: m.documents.length,
        geldig: status.filter((s) => s === "valid").length,
        bijna: status.filter((s) => s === "expiring").length,
        verlopen: status.filter((s) => s === "expired").length,
      },
      vakantieTaken: round2(m.leaves.filter((l) => l.type === "VAKANTIE").reduce((s, l) => s + l.days, 0)),
      vakantieRecht: round2(m.vacationDaysPerYear),
      bonusJaar: round2(m.bonuses.reduce((s, b) => s + b.amount, 0)),
      beoordeling: m.reviews[0]?.scorePct ?? null,
      laatsteActiviteit:
        max(
          notitieMap.get(m.id),
          m.worklogs[0]?.weekStart,
          m.documents[0]?.createdAt,
          lopend[0]?.startDate,
        )?.toISOString() ?? null,
    };
  });

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      {error === "in-use" && (
        <p className="mx-6 mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          Deze medewerker kan op dit moment niet verwijderd worden.
        </p>
      )}
      {rijen.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<IdCard className="h-6 w-6" />}
            title="Nog geen medewerkers"
            description="Voeg het eigen Q4S-team toe om verlof, bonussen en beoordelingen bij te houden."
            action={
              <Link href="/medewerkers/nieuw" className={buttonVariants()}>
                <Plus className="h-4 w-4" /> Nieuwe medewerker
              </Link>
            }
          />
        </div>
      ) : (
        <MedewerkersTable medewerkers={rijen} jaar={jaar} />
      )}
    </div>
  );
}
