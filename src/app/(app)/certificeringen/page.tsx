import { Award } from "lucide-react";
import { db } from "@/lib/db";
import { EmptyState } from "@/components/ui/empty-state";
import { DISCIPLINES, labelFor } from "@/lib/domain";
import type { CertMapRij } from "@/lib/certificeringen-lijst";
import { CertificeringenTable } from "./CertificeringenTable";

export const metadata = { title: "Certificeringen" };
export const dynamic = "force-dynamic";

const max = (...d: (Date | null | undefined)[]) =>
  d.reduce<Date | null>((m, x) => (x && (!m || x > m) ? x : m), null);

export default async function CertificeringenPage() {
  const nu = new Date();
  // Alle actieve gedetacheerden (ook zonder certificaten, zodat de weergave
  // "Zonder certificaten" klopt) én eigen medewerkers met een geüpload diploma.
  // Zo staat álle certificering — extern personeel én eigen loondienst — op één plek.
  const [consultants, employees] = await Promise.all([
    db.consultant.findMany({
      where: { active: true },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      select: {
        id: true, firstName: true, lastName: true, discipline: true, email: true, phone: true,
        employeeId: true,
        // Het adres van de gekoppelde medewerker is de terugval, net als in `consultantEmail`.
        employee: { select: { email: true, phone: true } },
        certificates: {
          select: {
            id: true, name: true, number: true, issuer: true, issuedDate: true, expiryDate: true,
            reminderSentAt: true, fileName: true, createdAt: true,
          },
        },
      },
    }),
    db.employee.findMany({
      where: { active: true, documents: { some: { category: "DIPLOMA" } } },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      select: {
        id: true, firstName: true, lastName: true, jobTitle: true, email: true, phone: true,
        documents: {
          where: { category: "DIPLOMA" },
          select: {
            id: true, title: true, certNumber: true, issuer: true, issuedDate: true, expiryDate: true,
            createdAt: true,
          },
        },
      },
    }),
  ]);

  // Eigen loondienst-medewerkers die we detacheren hebben óók een (brug-)consultant
  // (Consultant.employeeId). Zou die zonder eigen certificaten verschijnen, dan stond
  // dezelfde persoon dubbel in de lijst — één lege map naast het personeelsdossier.
  // Die lege duplicaten laten we weg; het personeelsdossier is leidend.
  const eigenIds = new Set(employees.map((e) => e.id));
  const zichtbareConsultants = consultants.filter(
    (c) => !(c.employeeId && eigenIds.has(c.employeeId) && c.certificates.length === 0),
  );

  const mappen: CertMapRij[] = [
    ...zichtbareConsultants.map((c) => ({
      id: c.id,
      naam: `${c.firstName} ${c.lastName}`.trim(),
      functie: labelFor(DISCIPLINES, c.discipline),
      href: `/certificeringen/${c.id}`,
      eigen: false,
      email: c.email?.trim() || c.employee?.email?.trim() || null,
      telefoon: c.phone?.trim() || c.employee?.phone?.trim() || null,
      certificaten: c.certificates.map((ct) => ({
        id: ct.id,
        naam: ct.name,
        nummer: ct.number,
        uitgever: ct.issuer,
        vervalt: ct.expiryDate?.toISOString() ?? null,
        afgegeven: ct.issuedDate?.toISOString() ?? null,
        herinnerd: ct.reminderSentAt?.toISOString() ?? null,
        bestand: Boolean(ct.fileName),
        toegevoegd: ct.createdAt.toISOString(),
      })),
      laatsteWijziging:
        max(...c.certificates.flatMap((ct) => [ct.createdAt, ct.reminderSentAt]))?.toISOString() ?? null,
    })),
    ...employees.map((e) => ({
      id: e.id,
      naam: `${e.firstName} ${e.lastName}`.trim(),
      functie: e.jobTitle,
      href: `/medewerkers/${e.id}/documenten`,
      eigen: true,
      email: e.email?.trim() || null,
      telefoon: e.phone?.trim() || null,
      certificaten: e.documents.map((d) => ({
        id: d.id,
        naam: d.title,
        nummer: d.certNumber,
        uitgever: d.issuer,
        vervalt: d.expiryDate?.toISOString() ?? null,
        afgegeven: d.issuedDate?.toISOString() ?? null,
        herinnerd: null,
        bestand: true,
        toegevoegd: d.createdAt.toISOString(),
      })),
      laatsteWijziging: max(...e.documents.map((d) => d.createdAt))?.toISOString() ?? null,
    })),
  ].sort((a, b) => a.naam.localeCompare(b.naam, "nl"));

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      {mappen.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<Award className="h-6 w-6" />}
            title="Nog geen certificeringen"
            description="Zodra er gedetacheerd personeel in dienst is, staat hier per persoon de certificatenmap."
          />
        </div>
      ) : (
        <CertificeringenTable mappen={mappen} nu={nu.toISOString()} />
      )}
    </div>
  );
}
