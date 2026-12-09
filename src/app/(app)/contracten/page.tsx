import { FileText } from "lucide-react";
import { db } from "@/lib/db";
import { formatCurrency } from "@/lib/utils";
import { isAdminSession } from "@/lib/session";
import { labelFor, DOCUMENT_CATEGORIES } from "@/lib/domain";
import { EmptyState } from "@/components/ui/empty-state";
import { isMap, isWeergave, vrijeDatum, type ContractRij } from "@/lib/contracten-lijst";
import { ContractenTable } from "./ContractenTable";

export const metadata = { title: "Contracten" };
export const dynamic = "force-dynamic";

// Welke geüploade documenten per opdrachtnemer meetellen in het dossiersignaal.
const DOC_SOORTEN = ["CONTRACT", "KVK", "ID"];

// De soorten die `DocConcept` kent (zie prisma/schema.prisma): offertes voor
// klanten en arbeidsovereenkomsten voor loondienst. Meer soorten zijn er niet,
// dus de lijst heeft ook geen map "Overig" nodig.
const DOC_CONCEPTEN = ["offerte", "arbeidsovereenkomst"];

/** De ingevulde velden van een opgeslagen document; kapotte JSON → leeg. */
function leesWaarden(data: string): Record<string, string> {
  try {
    const w: unknown = JSON.parse(data);
    return w && typeof w === "object" ? (w as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** Lege tekst wordt `null`, zodat de lijst er een streepje van maakt. */
const tekst = (v: string | undefined) => v?.trim() || null;

/**
 * Contracten: één regel per opgesteld stuk, plus een regel voor iedereen die er
 * nog géén heeft. Drie bronnen, drie mappen: overeenkomsten van opdracht
 * (`Contract`, ZZP/gedetacheerd of een los contract voor een nog niet gekoppeld
 * persoon), offertes en arbeidsovereenkomsten (`DocConcept`) en eigen personeel
 * met hun getekende contract als dossierstuk. De lijst zelf staat in
 * `ContractenTable`.
 */
export default async function ContractenPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; map?: string; weergave?: string }>;
}) {
  const { q, map, weergave } = await searchParams;
  const nu = new Date();

  const [mensen, los, personeel, documenten, magSalaris] = await Promise.all([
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
    // Opgeslagen offertes en arbeidsovereenkomsten (ingevuld via Nieuw contract).
    db.docConcept.findMany({
      where: { soort: { in: DOC_CONCEPTEN } },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true, soort: true, label: true, data: true, status: true, updatedAt: true,
        signedAt: true, signedHref: true,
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
    ...documenten.map((d): ContractRij => {
      const w = leesWaarden(d.data);
      const offerte = d.soort === "offerte";
      // De einddatum van een arbeidsovereenkomst is een vrij tekstveld
      // ("31-10-2027"); een offerte heeft er geen, die krijgt dus geen verval.
      const eind = offerte ? null : vrijeDatum(w.einddatum);
      const getekend = Boolean(d.signedHref);
      return {
        sleutel: `doc:${d.id}`,
        contractId: null,
        href: `/contracten/nieuw/${d.soort}?doc=${d.id}`,
        soort: offerte ? "offerte" : "arbeid",
        naam: (offerte ? tekst(w.subject) ?? tekst(w.project) : tekst(w.naam)) ?? tekst(d.label) ?? "Naamloos",
        sub: offerte ? tekst(w.attn) ?? tekst(w.project) : tekst(w.functie),
        kvk: null,
        nummer: offerte ? tekst(w.ref) : null,
        // READY heet op het contract FINAL ("klaar om te versturen").
        status: d.status === "READY" ? "FINAL" : d.status,
        // Het salaris van een arbeidsovereenkomst blijft bij de server als je geen beheerder bent.
        tarief: offerte
          ? tekst(w.hourlyRate)
          : magSalaris
            ? tekst([w.salaris, w.salarisPer].filter(Boolean).join(" "))
            : null,
        start: vrijeDatum(offerte ? w.issueDate : w.startdatum),
        eind,
        duur: offerte ? tekst(w.duration) : w.soort === "onbepaalde tijd" ? "onbepaalde tijd" : tekst(w.duur),
        klant: offerte ? tekst(w.to) ?? tekst(d.label) : null,
        dossier: { contract: getekend, kvk: false, id: false },
        bestanden: getekend
          ? [
              {
                id: d.id,
                titel: "Getekend pakket",
                soort: offerte ? "Offerte" : "Arbeidsovereenkomst",
                href: d.signedHref!,
                wanneer: (d.signedAt ?? d.updatedAt).toISOString(),
              },
            ]
          : [],
        nieuwHref: null,
        // Verstuurd en nog niet terug? Daar hoort het uploadvak van Nieuw contract.
        uploadHref: d.status === "SENT" ? "/contracten/nieuw?map=wacht" : null,
        laatsteWijziging: d.updatedAt.toISOString(),
      };
    }),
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
          beginMap={isMap(map) ? map : null}
          beginWeergave={isWeergave(weergave) ? weergave : "alle"}
        />
      )}
    </div>
  );
}
