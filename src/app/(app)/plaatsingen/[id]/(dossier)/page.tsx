import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CalendarClock, Clock, Pencil, Receipt, StickyNote } from "lucide-react";
import { db } from "@/lib/db";
import { cn, formatCurrency, formatDate, formatHours, round2 } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import {
  Kpi, KpiStrook, Pil, Sectie, Tijdlijn, SECTIE_TABEL, SECTIE_TH, SECTIE_TD, type TijdlijnItem,
} from "@/components/ui/lijst";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { zetHandmatigActief } from "../../actions";
import { TIMESHEET_STATUSES, labelFor } from "@/lib/domain";
import { tariefSuffix } from "@/lib/toeslag";
import { eindeStatus, eindeTekst } from "@/lib/plaatsing-einde";
import { getPlacement, getTimesheets, totalHours } from "./data";

const STATUS_TOON = { INVOICED: "groen", APPROVED: "groen", SUBMITTED: "amber", DRAFT: "grijs" } as const;

const ACTIVITEIT_ICOON: Record<string, React.ReactNode> = {
  NOTE: <StickyNote />,
  CALL: <Clock />,
};

export default async function PlaatsingOverzichtPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string; new?: string }>;
}) {
  const { id } = await params;
  const { error, saved, new: isNew } = await searchParams;

  const [p, timesheets, activiteit] = await Promise.all([
    getPlacement(id),
    getTimesheets(id),
    db.activity.findMany({
      where: { entityType: "placement", entityId: id },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, type: true, body: true, createdAt: true },
    }),
  ]);
  if (!p) notFound();

  const naam = `${p.consultant.firstName} ${p.consultant.lastName}`.trim();
  const eenheid = tariefSuffix(p);
  const marge = round2(p.chargeRate - p.costRate);
  const margePct = p.chargeRate > 0 ? (marge / p.chargeRate) * 100 : 0;

  const urenOf = (ts: (typeof timesheets)[number]) => ts.entries.reduce((s, e) => s + e.hours, 0);
  const uren = totalHours(timesheets);
  const gefactureerd = round2(timesheets.filter((ts) => ts.status === "INVOICED").reduce((s, ts) => s + urenOf(ts), 0));
  const openUren = round2(uren - gefactureerd);
  const verdiend = round2(uren * marge);

  const einde = p.status === "ENDED" || p.status === "ARCHIVED" ? null : eindeStatus(p.endDate);

  const tijdlijn: TijdlijnItem[] = [
    ...activiteit.map((a) => ({ id: a.id, icoon: ACTIVITEIT_ICOON[a.type] ?? <StickyNote />, tekst: a.body, wanneer: a.createdAt })),
    ...timesheets.slice(0, 5).map((ts) => ({
      id: ts.id,
      icoon: <Clock />,
      tekst: `Week ${formatDate(ts.weekStart)} · ${formatHours(urenOf(ts))} · ${labelFor(TIMESHEET_STATUSES, ts.status)}`,
      wanneer: ts.weekStart,
    })),
  ]
    .sort((a, b) => b.wanneer.getTime() - a.wanneer.getTime())
    .slice(0, 8);

  return (
    <div className="space-y-6">
      {einde && (
        <p
          className={cn(
            "flex flex-wrap items-center gap-2 rounded-[10px] border px-4 py-3 text-[13px]",
            einde.status === "verlopen" ? "border-red-200 bg-red-50 text-red-800" : "border-violet-200 bg-violet-50 text-violet-900",
          )}
        >
          <CalendarClock className="h-4 w-4 shrink-0" />
          <strong className="font-semibold">{eindeTekst(einde)}</strong>
          <span>
            — de plaatsing van {naam} loopt tot {formatDate(p.endDate!)}. Verlengen? Pas de einddatum aan via Bewerken
            (of neem hem over uit het nieuwe contract).
          </span>
        </p>
      )}
      {error === "in-use" && (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          Deze plaatsing kan niet verwijderd worden zolang er urenstaten aan gekoppeld zijn.
        </p>
      )}
      {saved === "billing" && (
        <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Factuurgegevens van de werknemer opgeslagen.
        </p>
      )}
      {isNew && (
        <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Plaatsing en werknemer aangemaakt. Vul de factuurgegevens in de rail rechts nog aan, of zet in
          het mapje <strong>Documenten</strong> het contract en de diploma&apos;s erbij.
        </p>
      )}

      {p.ontbreekt.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[10px] border border-amber-200 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span className="font-semibold">
            {p.forceActive
              ? "Handmatig op actief — nog aanvullen:"
              : p.status !== "ENDED"
                ? "Nog niet actief — eerst invullen:"
                : "Nog niet ingevuld:"}
          </span>
          <span className="flex flex-wrap gap-1.5">
            {p.ontbreekt.map((k) => (
              <span key={k} className="rounded-sm bg-white px-1.5 py-0.5 text-[12px] font-medium ring-1 ring-amber-200">
                {k}
              </span>
            ))}
          </span>
          <span className="ml-auto flex items-center gap-1.5">
            <Link href={`/plaatsingen/${p.id}/bewerken`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Pencil className="h-4 w-4" /> Aanvullen
            </Link>
            {/* De status volgt normaal de ingevulde velden; dit zet hem met de hand
                op Actief (of geeft hem terug aan de automaat). */}
            {p.status !== "ENDED" && (
              <ConfirmSubmit
                action={zetHandmatigActief}
                id={p.id}
                hidden={{ aan: p.forceActive ? "0" : "1" }}
                trigger="button"
                variant="outline"
                size="sm"
                confirmVariant="primary"
                confirmLabel={p.forceActive ? "Weer automatisch" : "Op actief zetten"}
                message={
                  p.forceActive
                    ? "De status weer automatisch laten bepalen?"
                    : "Deze plaatsing toch op Actief zetten?"
                }
                description={
                  p.forceActive
                    ? "De status volgt dan weer de ingevulde velden, dus hij kan meteen terugvallen zolang er nog iets ontbreekt."
                    : `Hij telt dan mee als lopende plaatsing terwijl ${p.ontbreekt.join(", ")} nog ontbreekt. Vul dat alsnog aan.`
                }
              >
                {p.forceActive ? "Weer automatisch" : "Toch op actief zetten"}
              </ConfirmSubmit>
            )}
          </span>
        </div>
      )}

      <KpiStrook>
        <Kpi
          label="Verkooptarief"
          waarde={p.chargeRate > 0 ? `${formatCurrency(p.chargeRate)}${eenheid}` : "—"}
          sub="wat de klant betaalt"
          leeg={p.chargeRate <= 0}
        />
        <Kpi
          label="Marge"
          waarde={p.chargeRate > 0 ? `${formatCurrency(marge)}${eenheid}` : "—"}
          sub={p.chargeRate > 0 ? `${margePct.toFixed(1)}% van het tarief` : "nog geen tarief"}
          leeg={marge <= 0}
        />
        <Kpi
          label="Uren geregistreerd"
          waarde={formatHours(uren)}
          sub={`${timesheets.length} ${timesheets.length === 1 ? "urenstaat" : "urenstaten"}`}
          leeg={uren === 0}
        />
        <Kpi
          label="Verdiende marge"
          waarde={formatCurrency(verdiend)}
          sub={openUren > 0 ? `${formatHours(openUren)} nog te factureren` : "alles gefactureerd"}
          leeg={verdiend <= 0}
        />
      </KpiStrook>

      <Sectie titel="Urenstaten" aantal={timesheets.length} link={{ href: `/plaatsingen/${p.id}/uren`, label: "Alle weken" }}>
        {timesheets.length === 0 ? (
          <p className="rounded-[10px] border border-dashed border-ink-200 px-4 py-6 text-center text-[13px] text-ink-500">
            Nog geen urenstaten. Uren komen binnen via{" "}
            <Link href="/facturatie" className="font-semibold underline">Week verwerken</Link>.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-[10px] border border-ink-200">
            <table className={SECTIE_TABEL}>
              <thead>
                <tr>
                  <th className={SECTIE_TH}>Week</th>
                  <th className={cn(SECTIE_TH, "text-right")}>Uren</th>
                  <th className={SECTIE_TH}>Status</th>
                  <th className={cn(SECTIE_TH, "text-right")}>Marge</th>
                </tr>
              </thead>
              <tbody>
                {timesheets.slice(0, 6).map((ts) => (
                  <tr key={ts.id} className="hover:[&>td]:bg-ink-50">
                    <td className={cn(SECTIE_TD, "font-semibold text-ink-900 tabular-nums")}>{formatDate(ts.weekStart)}</td>
                    <td className={cn(SECTIE_TD, "text-right tabular-nums")}>{formatHours(urenOf(ts))}</td>
                    <td className={SECTIE_TD}>
                      <Pil toon={STATUS_TOON[ts.status as keyof typeof STATUS_TOON] ?? "grijs"}>
                        {labelFor(TIMESHEET_STATUSES, ts.status)}
                      </Pil>
                    </td>
                    <td className={cn(SECTIE_TD, "text-right tabular-nums")}>
                      {formatCurrency(round2(urenOf(ts) * marge))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Sectie>

      <Sectie titel="Activiteit" link={{ href: `/plaatsingen/${p.id}/notities`, label: "Notitie schrijven" }}>
        {p.notes && (
          <p className="mb-3 rounded-[10px] border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-[13px] whitespace-pre-wrap text-ink-700">
            {p.notes}
          </p>
        )}
        {tijdlijn.length === 0 ? (
          <p className="text-[13px] text-ink-500">Nog geen notities of urenstaten.</p>
        ) : (
          <Tijdlijn items={tijdlijn} />
        )}
      </Sectie>

      <Sectie
        titel="Facturatie"
        link={{ href: `/plaatsingen/${p.id}/tarieven`, label: "Tarieven & toeslagen" }}
      >
        <div className="grid gap-2 sm:grid-cols-2">
          <p className="flex items-start gap-2.5 rounded-[10px] border border-ink-200 px-3.5 py-3 text-[13px] text-ink-600">
            <Receipt className="mt-0.5 h-4 w-4 shrink-0 text-ink-400" />
            <span>
              Verkoop naar{" "}
              {p.client ? (
                <Link href={`/klanten/${p.clientId}`} className="font-semibold text-ink-900 hover:underline">
                  {p.client.companyName}
                </Link>
              ) : (
                <span className="text-ink-400">— nog geen klant gekoppeld</span>
              )}
              {gefactureerd > 0 ? ` · ${formatHours(gefactureerd)} gefactureerd` : " · nog niets gefactureerd"}
            </span>
          </p>
          <p className="flex items-start gap-2.5 rounded-[10px] border border-ink-200 px-3.5 py-3 text-[13px] text-ink-600">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-ink-400" />
            <span>
              {p.consultant.employmentType === "LOONDIENST"
                ? `${p.consultant.firstName} staat in loondienst: salaris, dus géén inkoopfactuur.`
                : `Inkoop via zelffacturatie op ${formatCurrency(p.costRate)}${eenheid}.`}
            </span>
          </p>
        </div>
      </Sectie>
    </div>
  );
}
