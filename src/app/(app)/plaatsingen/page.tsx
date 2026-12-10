import Link from "next/link";
import { Briefcase, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { isDagtarief } from "@/lib/toeslag";
import { isAdminSession } from "@/lib/session";
import { getoondeStatus, ontbrekendVoorActief } from "@/lib/ontbrekende-gegevens";
import { aantalToeslagen, weergaveVan, type ConceptRij, type PlaatsingLijstRij } from "@/lib/plaatsingen-lijst";
import { PlaatsingenTable } from "./PlaatsingenTable";

export const metadata = { title: "Plaatsingen" };

export default async function PlaatsingenPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; client?: string; concept?: string; gearchiveerd?: string; weergave?: string }>;
}) {
  const { error, client: clientId, concept, gearchiveerd, weergave } = await searchParams;

  const filterClient = clientId
    ? await db.client.findUnique({ where: { id: clientId }, select: { id: true, companyName: true } })
    : null;

  const [placements, gearchiveerdAantal, drafts, uren, klanten, admin] = await Promise.all([
    db.placement.findMany({
      // Gearchiveerde plaatsingen staan in het archief, niet in deze lijst.
      where: { status: { not: "ARCHIVED" }, ...(filterClient ? { clientId: filterClient.id } : {}) },
      orderBy: { startDate: "desc" },
      include: { consultant: true, client: { select: { id: true, companyName: true } } },
    }),
    db.placement.count({ where: { status: "ARCHIVED" } }),
    // Concepten (half ingevulde plaatsingen) — eigen weergave, om af te maken.
    filterClient ? [] : db.placementDraft.findMany({ orderBy: { updatedAt: "desc" } }),
    db.timesheet.groupBy({ by: ["placementId"], _count: { _all: true }, _max: { weekStart: true } }),
    db.client.findMany({ select: { id: true, companyName: true } }),
    isAdminSession(),
  ]);

  const urenMap = new Map(uren.map((u) => [u.placementId, u]));

  const rijen: PlaatsingLijstRij[] = placements.map((p) => {
    const ontbreekt = ontbrekendVoorActief({ heeftKlant: Boolean(p.clientId), ...p }, p.consultant);
    const u = urenMap.get(p.id);
    return {
      id: p.id,
      naam: `${p.consultant.firstName} ${p.consultant.lastName}`.trim(),
      consultantId: p.consultantId,
      telefoon: p.consultant.phone,
      email: p.consultant.email,
      dienstverband: p.consultant.employmentType,
      discipline: p.consultant.discipline,
      klant: p.client?.companyName ?? null,
      klantId: p.clientId,
      functie: p.title,
      werklocatie: p.workLocation,
      inkoop: p.costRate,
      verkoop: p.chargeRate,
      dagtarief: isDagtarief(p),
      overurenInkoop: p.overtimeCostRate,
      overurenVerkoop: p.overtimeChargeRate,
      status: p.status,
      getoondeStatus: getoondeStatus(p, ontbreekt),
      handmatigActief: p.forceActive,
      start: p.startDate.toISOString(),
      eind: p.endDate?.toISOString() ?? null,
      ontbreekt,
      urenstaten: u?._count._all ?? 0,
      laatsteWeek: u?._max.weekStart?.toISOString() ?? null,
      toeslagen: aantalToeslagen(p),
    };
  });

  const klantNaam = new Map(klanten.map((c) => [c.id, c.companyName]));
  const concepten: ConceptRij[] = drafts.map((d) => {
    // Het concept bewaart de formuliervelden als JSON.
    let v: Record<string, string> = {};
    try {
      v = JSON.parse(d.data) as Record<string, string>;
    } catch {}
    const [kop, functie] = (d.label ?? "").split(" — ");
    const getal = (s: string | undefined) => Number(String(s ?? "").replace(",", ".")) || 0;
    return {
      id: d.id,
      naam: kop?.split(" · ")[0] || "Nieuwe werknemer",
      klant: klantNaam.get(v.clientId ?? "") ?? kop?.split(" · ")[1] ?? "",
      functie: v.title || functie || "",
      inkoop: getal(v.costRate),
      verkoop: getal(v.chargeRate),
      bijgewerkt: d.updatedAt.toISOString(),
    };
  });

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <div className="space-y-3 px-6 pt-4 empty:hidden">
        {error === "in-use" && (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            Deze plaatsing kan niet verwijderd worden zolang er urenstaten aan gekoppeld zijn.
          </p>
        )}
        {gearchiveerd && (
          <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            Plaatsing gearchiveerd. Je vindt hem onder{" "}
            <Link href="/archief?type=uit-dienst" className="font-semibold underline">Archief</Link> — met één klik terug te zetten.
          </p>
        )}
        {concept && (
          <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            Concept opgeslagen — je vindt hem onder de weergave Concepten om later af te maken.
          </p>
        )}
        {filterClient && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand-100 bg-brand-50 px-4 py-2.5 text-sm">
            <span className="text-brand-900">
              Plaatsingen bij <strong>{filterClient.companyName}</strong>
            </span>
            <Link href="/plaatsingen" className="font-medium text-brand-700 underline-offset-2 hover:text-brand-800 hover:underline">
              Alle plaatsingen ✕
            </Link>
          </div>
        )}
      </div>

      {rijen.length === 0 && concepten.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<Briefcase className="h-6 w-6" />}
            title={filterClient ? "Geen plaatsingen bij deze klant" : "Nog geen plaatsingen"}
            description="Koppel een werknemer aan een klant om de marge vast te leggen en uren te kunnen registreren."
            action={
              <Link href="/plaatsingen/nieuw" className={buttonVariants()}>
                <Plus className="h-4 w-4" /> Nieuwe plaatsing
              </Link>
            }
          />
        </div>
      ) : (
        <PlaatsingenTable
          plaatsingen={rijen}
          concepten={concepten}
          gearchiveerd={gearchiveerdAantal}
          admin={admin}
          beginWeergave={weergaveVan(weergave)}
        />
      )}
    </div>
  );
}
