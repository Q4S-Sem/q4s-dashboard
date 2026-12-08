import { FileText } from "lucide-react";
import { db } from "@/lib/db";
import { formatCurrency } from "@/lib/utils";
import { isAdminSession } from "@/lib/session";
import { labelFor, DOCUMENT_CATEGORIES } from "@/lib/domain";
import { EmptyState } from "@/components/ui/empty-state";
import type { ContractRij } from "@/lib/contracten-lijst";
import { ContractenTable } from "./ContractenTable";

export const metadata = { title: "Contracten" };
export const dynamic = "force-dynamic";

// Welke geüploade documenten per opdrachtnemer meetellen in het dossiersignaal.
const DOC_SOORTEN = ["CONTRACT", "KVK", "ID"];

/**
 * Contracten: één regel per contract, plus een regel voor iedereen die er nog
 * géén heeft — opdrachtnemers (ZZP/gedetacheerd), losse contracten voor een nog
 * niet gekoppeld persoon, en eigen personeel met hun getekende contract als
 * dossierstuk. De lijst zelf staat in `ContractenTable`.
 */
export default async function ContractenPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const nu = new Date();

  const [mensen, los, personeel, magSalaris] = await Promise.all([
    db.consultant.findMany({
      where: { OR: [{ active: true }, { contracts: { some: {} } }] },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      select: {
        id: true, firstName: true, lastName: true, companyName: true, kvkNumber: true, createdAt: true,
        contracts: {
          orderBy: { updatedAt: "desc" },
          select: {
            id: true, number: true, status: true, updatedAt: true, rateDay: true, startDate: true,
            endDate: true, projectDuration: true, thirdParty: true,
          },
        },
        documents: {
          where: { category: { in: DOC_SOORTEN } },
          orderBy: { createdAt: "desc" },
          select: { id: true, title: true, category: true, createdAt: true },
        },
        placements: {
          orderBy: { startDate: "desc" },
          take: 1,
          select: { id: true, title: true, client: { select: { companyName: true } } },
        },
      },
    }),
    // Contracten voor nieuwe personen (nog niet als werknemer in het dashboard).
    db.contract.findMany({
      where: { consultantId: null },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true, number: true, status: true, updatedAt: true, contractorName: true, contractorKvk: true,
        rateDay: true, startDate: true, endDate: true, projectDuration: true, thirdParty: true,
      },
    }),
    // Eigen personeel (loondienst): hun getekende contract staat als dossierstuk bij de medewerker.
    db.employee.findMany({
      where: { active: true },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      select: {
        id: true, firstName: true, lastName: true, jobTitle: true, startDate: true, monthlySalary: true,
        hoursPerWeek: true, createdAt: true,
        documents: {
          where: { category: "CONTRACT" },
          orderBy: { createdAt: "desc" },
          select: { id: true, title: true, createdAt: true },
        },
      },
    }),
    isAdminSession(),
  ]);

  const rijen: ContractRij[] = [
    ...mensen.flatMap((m): ContractRij[] => {
      const naam = `${m.firstName} ${m.lastName}`.trim();
      const p = m.placements[0];
      const heeft = (soort: string) => m.documents.some((d) => d.category === soort);
      const dossier = { contract: heeft("CONTRACT"), kvk: heeft("KVK"), id: heeft("ID") };
      const bestanden = m.documents.map((d) => ({
        id: d.id,
        titel: d.title,
        soort: labelFor(DOCUMENT_CATEGORIES, d.category),
        href: `/api/documents/${d.id}`,
        wanneer: d.createdAt.toISOString(),
      }));
      // Nieuw contract voor-ingevuld uit deze persoon + zijn plaatsing.
      const nieuwHref = `/contracten/nieuw/overeenkomst?consultantId=${m.id}${p ? `&placementId=${p.id}` : ""}`;
      const uploadHref = p ? `/plaatsingen/${p.id}/documenten` : null;
      const werk = p ? [p.title, p.client?.companyName].filter(Boolean).join(" · ") : null;
      const basis = {
        soort: "zzp" as const,
        naam,
        sub: m.companyName,
        kvk: m.kvkNumber,
        dossier,
        bestanden,
        nieuwHref,
        uploadHref,
      };

      // Nog geen contract opgesteld? Dan één regel die dát laat zien.
      if (m.contracts.length === 0) {
        return [
          {
            ...basis,
            sleutel: `persoon:${m.id}`,
            contractId: null,
            href: `/werknemers/${m.id}`,
            nummer: null,
            status: null,
            tarief: null,
            start: null,
            eind: null,
            duur: null,
            klant: werk,
            laatsteWijziging: (m.documents[0]?.createdAt ?? m.createdAt).toISOString(),
          },
        ];
      }

      return m.contracts.map((c) => ({
        ...basis,
        sleutel: c.id,
        contractId: c.id,
        href: `/contracten/${c.id}`,
        nummer: c.number,
        status: c.status,
        tarief: c.rateDay.trim() || null,
        start: c.startDate?.toISOString() ?? null,
        eind: c.endDate?.toISOString() ?? null,
        duur: c.projectDuration,
        klant: c.thirdParty.trim() || werk,
        laatsteWijziging: c.updatedAt.toISOString(),
      }));
    }),
    ...los.map((c) => ({
      sleutel: c.id,
      contractId: c.id,
      href: `/contracten/${c.id}`,
      soort: "los" as const,
      naam: c.contractorName,
      sub: null,
      kvk: c.contractorKvk.trim() || null,
      nummer: c.number,
      status: c.status,
      tarief: c.rateDay.trim() || null,
      start: c.startDate?.toISOString() ?? null,
      eind: c.endDate?.toISOString() ?? null,
      duur: c.projectDuration,
      klant: c.thirdParty.trim() || null,
      dossier: { contract: false, kvk: false, id: false },
      bestanden: [],
      nieuwHref: null,
      uploadHref: null,
      laatsteWijziging: c.updatedAt.toISOString(),
    })),
    ...personeel.map((e) => ({
      sleutel: `medewerker:${e.id}`,
      contractId: null,
      href: `/medewerkers/${e.id}/documenten`,
      soort: "personeel" as const,
      naam: `${e.firstName} ${e.lastName}`.trim(),
      sub: [e.jobTitle, `${e.hoursPerWeek} u/week`].filter(Boolean).join(" · ") || null,
      kvk: null,
      nummer: null,
      status: null,
      // Het maandsalaris blijft bij de server als je geen beheerder bent.
      tarief: magSalaris && e.monthlySalary > 0 ? formatCurrency(e.monthlySalary) : null,
      start: e.startDate?.toISOString() ?? null,
      eind: null,
      duur: null,
      klant: null,
      dossier: { contract: e.documents.length > 0, kvk: false, id: false },
      bestanden: e.documents.map((d) => ({
        id: d.id,
        titel: d.title,
        soort: "Contract",
        href: `/api/medewerkers/document/${d.id}`,
        wanneer: d.createdAt.toISOString(),
      })),
      nieuwHref: null,
      uploadHref: `/medewerkers/${e.id}/documenten`,
      laatsteWijziging: (e.documents[0]?.createdAt ?? e.startDate ?? e.createdAt).toISOString(),
    })),
  ];

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      {rijen.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="Nog geen contracten"
            description="Zodra er opdrachtnemers of personeel in dienst zijn, staan hier hun contracten."
          />
        </div>
      ) : (
        <ContractenTable
          rijen={rijen}
          nu={nu.toISOString()}
          salarisVerborgen={!magSalaris}
          beginZoek={q?.trim() ?? ""}
        />
      )}
    </div>
  );
}
