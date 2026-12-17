import { FileText } from "lucide-react";
import { db } from "@/lib/db";
import { formatCurrency } from "@/lib/utils";
import { isAdminSession } from "@/lib/session";
import { labelFor, DOCUMENT_CATEGORIES } from "@/lib/domain";
import { EmptyState } from "@/components/ui/empty-state";
import {
  docWaarden, isWeergave, mapUitUrl, vrijeDatum, dekkingVanContracten, isKlantOvereenkomst,
  vervangenIds, vervalStand, type ContractRij, type PlaatsingDekking,
} from "@/lib/contracten-lijst";
import { ContractenTable } from "./ContractenTable";

export const metadata = { title: "Contracten" };
export const dynamic = "force-dynamic";

// Welke geüploade documenten per opdrachtnemer meetellen in het dossiersignaal.
const DOC_SOORTEN = ["CONTRACT", "KVK", "ID"];

// De soorten die `DocConcept` kent (zie prisma/schema.prisma): offertes voor
// klanten en arbeidsovereenkomsten voor loondienst. Meer soorten zijn er niet,
// dus de lijst heeft ook geen map "Overig" nodig.
const DOC_CONCEPTEN = ["offerte", "arbeidsovereenkomst"];

/** Lege tekst wordt `null`, zodat de lijst er een streepje van maakt. */
const tekst = (v: string | undefined) => v?.trim() || null;

/**
 * Contracten: één regel per opgesteld stuk, plus een regel voor iedereen die er
 * nog géén heeft. Vier mappen: Personen (ZZP, gedetacheerd, loondienst),
 * Bedrijven (de klantdossiers met hun overeenkomsten), Offertes en Archief
 * (verlopen of vervangen). Per lopende plaatsing staat erbij of BEIDE stukken er
 * zijn: de overeenkomst met de persoon én die met de klant. De lijst zelf staat
 * in `ContractenTable`.
 */
export default async function ContractenPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; map?: string; weergave?: string }>;
}) {
  const { q, map, weergave } = await searchParams;
  const nu = new Date();

  const [mensen, los, personeel, documenten, klanten, beheerder] = await Promise.all([
    db.consultant.findMany({
      where: { OR: [{ active: true }, { contracts: { some: {} } }] },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      select: {
        id: true, firstName: true, lastName: true, companyName: true, kvkNumber: true, createdAt: true,
        contracts: {
          orderBy: { updatedAt: "desc" },
          select: {
            id: true, number: true, status: true, updatedAt: true, createdAt: true, rateDay: true,
            startDate: true, endDate: true, projectDuration: true, thirdParty: true,
            placementId: true, signedDocumentId: true,
          },
        },
        documents: {
          where: { category: { in: DOC_SOORTEN } },
          orderBy: { createdAt: "desc" },
          select: { id: true, title: true, category: true, createdAt: true },
        },
        // ALLE lopende plaatsingen: wie bij twee klanten zit heeft twee keer een
        // overeenkomst nodig, en met alleen de eerste bleef de tweede onzichtbaar.
        placements: {
          where: { status: "ACTIVE" },
          orderBy: { startDate: "desc" },
          select: { id: true, title: true, clientId: true, client: { select: { companyName: true } } },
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
    // De klantdossiers: alleen bedrijven waar werk zit of waar al iets ligt.
    db.client.findMany({
      where: { OR: [{ placements: { some: {} } }, { documents: { some: {} } }] },
      orderBy: { companyName: "asc" },
      select: {
        id: true, companyName: true, city: true, createdAt: true,
        documents: { orderBy: { createdAt: "desc" }, select: { id: true, title: true, createdAt: true } },
        placements: { where: { status: "ACTIVE" }, select: { id: true } },
      },
    }),
    isAdminSession(),
  ]);

  // Welke klantdossiers hebben een overeenkomst liggen? Alleen stukken uit het
  // dossier van DAT bedrijf tellen — nooit iets uit een ander dossier.
  const klantDekking = new Map(
    klanten.map((k) => [k.id, k.documents.some((d) => isKlantOvereenkomst(d.title))]),
  );

  // Opgevolgde stukken: een nieuwer contract voor dezelfde persoon én dezelfde
  // plaatsing zet het oude in het archief.
  const vervangen = vervangenIds(
    mensen.flatMap((m) =>
      m.contracts.filter((c) => c.placementId && (!c.startDate || c.startDate <= nu)).map((c) => ({
        id: c.id,
        reeks: `${m.id}|${c.placementId ?? ""}`,
        status: c.status,
        vanaf: (c.startDate ?? c.createdAt).toISOString(),
      })),
    ),
  );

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
      // Per lopende plaatsing beide kanten: het stuk met de persoon telt alleen
      // als het ook echt AAN deze plaatsing hangt.
      const plaatsingen: PlaatsingDekking[] = m.placements.map((pl) => ({
        id: pl.id,
        titel: pl.title,
        klant: pl.client?.companyName ?? null,
        persoon: dossier.contract && !m.contracts.some((c) => c.placementId === pl.id) ? "nakijken" : dekkingVanContracten(
          m.contracts
            .filter((c) => c.placementId === pl.id && !vervangen.has(c.id) &&
              vervalStand({ eind: c.endDate?.toISOString() ?? null }, nu) !== "verlopen" && (!c.startDate || c.startDate <= nu))
            .map((c) => ({ status: c.status, getekend: c.signedDocumentId !== null })),
        ),
        klantstuk: pl.clientId && klantDekking.get(pl.clientId) ? "nakijken" : "ontbreekt",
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
        plaatsingen,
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
            vervangen: false,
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
        vervangen: vervangen.has(c.id),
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
      vervangen: false,
      plaatsingen: [],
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
      tarief: beheerder && e.monthlySalary > 0 ? formatCurrency(e.monthlySalary) : null,
      start: e.startDate?.toISOString() ?? null,
      eind: null,
      duur: null,
      klant: null,
      dossier: { contract: e.documents.length > 0, kvk: false, id: false },
      vervangen: false,
      plaatsingen: [],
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
    ...klanten.map((k): ContractRij => {
      const lopend = k.placements.length;
      return {
        sleutel: `klant:${k.id}`,
        contractId: null,
        href: `/klanten/${k.id}`,
        soort: "klant",
        naam: k.companyName,
        sub: [lopend > 0 ? `${lopend} lopende ${lopend === 1 ? "plaatsing" : "plaatsingen"}` : null, k.city]
          .filter(Boolean)
          .join(" · ") || null,
        kvk: null,
        nummer: null,
        status: null,
        tarief: null,
        start: null,
        eind: null,
        duur: null,
        klant: null,
        dossier: { contract: klantDekking.get(k.id) ?? false, kvk: false, id: false },
        vervangen: false,
        plaatsingen: [],
        bestanden: k.documents.filter((d) => isKlantOvereenkomst(d.title)).map((d) => ({
          id: d.id,
          titel: d.title,
          soort: isKlantOvereenkomst(d.title) ? "Overeenkomst" : "Overig",
          href: `/api/klanten/document/${d.id}`,
          wanneer: d.createdAt.toISOString(),
        })),
        nieuwHref: null,
        uploadHref: null,
        laatsteWijziging: (k.documents[0]?.createdAt ?? k.createdAt).toISOString(),
      };
    }),
    ...documenten.map((d): ContractRij => {
      const w = docWaarden(d.data);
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
          : beheerder
            ? tekst([w.salaris, w.salarisPer].filter(Boolean).join(" "))
            : null,
        start: vrijeDatum(offerte ? w.issueDate : w.startdatum),
        eind,
        duur: offerte ? tekst(w.duration) : w.soort === "onbepaalde tijd" ? "onbepaalde tijd" : tekst(w.duur),
        klant: offerte ? tekst(w.to) ?? tekst(d.label) : null,
        dossier: { contract: getekend, kvk: false, id: false },
        vervangen: false,
        plaatsingen: [],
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
          salarisVerborgen={!beheerder}
          magImporteren={beheerder}
          beginZoek={q?.trim() ?? ""}
          beginMap={mapUitUrl(map)}
          beginWeergave={isWeergave(weergave) ? weergave : "alle"}
        />
      )}
    </div>
  );
}
