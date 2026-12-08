import Link from "next/link";
import { notFound } from "next/navigation";
import { Briefcase, FileText, Gift, Phone, Plane, StickyNote, Wallet, ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { cn, formatCurrency, formatDate, formatHours, round2 } from "@/lib/utils";
import { certStatus, CERT_STATUS_META } from "@/lib/evaluaties";
import { EMPLOYEE_DOC_CATEGORIES, LEAVE_TYPES, PLACEMENT_STATUSES, labelFor } from "@/lib/domain";
import {
  Kpi, KpiStrook, Pil, Sectie, Tijdlijn, SECTIE_TABEL, SECTIE_TH, SECTIE_TD, type TijdlijnItem,
} from "@/components/ui/lijst";
import { docSignaal } from "@/lib/medewerkers-lijst";
import { getEmployee, yearStats } from "./data";

const ACTIVITEIT_ICOON: Record<string, React.ReactNode> = {
  CALL: <Phone />,
  NOTE: <StickyNote />,
};

/** Pil-toon van een certificaat: verlopen rood, bijna amber, geldig groen. */
const CERT_TOON = { expired: "rood", expiring: "amber", valid: "groen", none: "grijs" } as const;

export default async function MedewerkerOverzichtPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;

  const [m, activiteit] = await Promise.all([
    getEmployee(id),
    db.activity.findMany({
      where: { entityType: "employee", entityId: id },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, type: true, body: true, createdAt: true },
    }),
  ]);
  if (!m) notFound();

  const nu = new Date();
  const jaar = nu.getFullYear();
  const s = yearStats(m, jaar);
  const detacheringen = m.detachering?.placements ?? [];
  const lopend = detacheringen.filter((p) => p.status === "ACTIVE");

  // Certificaten/documenten: hetzelfde signaal als in de lijst.
  const certs = m.documents.filter((d) => d.category === "DIPLOMA");
  const certStatussen = certs.map((d) => certStatus(d.expiryDate, nu));
  const doc = docSignaal({
    totaal: m.documents.length,
    geldig: certStatussen.filter((x) => x === "valid").length,
    bijna: certStatussen.filter((x) => x === "expiring").length,
    verlopen: certStatussen.filter((x) => x === "expired").length,
  });

  // Eén tijdlijn: notities/gesprekken + bonussen + verlof + loonstroken, nieuwste eerst.
  const tijdlijn: TijdlijnItem[] = [
    ...activiteit.map((a) => ({ id: a.id, icoon: ACTIVITEIT_ICOON[a.type] ?? <StickyNote />, tekst: a.body, wanneer: a.createdAt })),
    ...m.bonuses.slice(0, 4).map((b) => ({
      id: b.id,
      icoon: <Gift />,
      tekst: `Bonus ${formatCurrency(b.amount)}${b.description ? ` · ${b.description}` : ""}`,
      wanneer: b.date,
    })),
    ...m.leaves.slice(0, 4).map((l) => ({
      id: l.id,
      icoon: <Plane />,
      tekst: `${labelFor(LEAVE_TYPES, l.type)} · ${round2(l.days)} ${l.days === 1 ? "dag" : "dagen"} vanaf ${formatDate(l.startDate)}`,
      wanneer: l.startDate,
    })),
    ...m.payslips.slice(0, 3).map((p) => ({
      id: p.id,
      icoon: <Wallet />,
      tekst: `Loonstrook ${String(p.month).padStart(2, "0")}-${p.year} · ${formatCurrency(p.grossAmount)} bruto`,
      wanneer: new Date(p.year, p.month - 1, 1),
    })),
  ]
    .sort((a, b) => b.wanneer.getTime() - a.wanneer.getTime())
    .slice(0, 8);

  return (
    <div className="space-y-6">
      {error === "in-use" && (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          Deze medewerker kan niet verwijderd worden zolang er gegevens aan gekoppeld zijn.
        </p>
      )}

      <KpiStrook>
        <Kpi
          label={`Gewerkte uren ${jaar}`}
          waarde={formatHours(s.workedHoursYear)}
          sub={`${round2(m.hoursPerWeek)} u/week contract`}
          leeg={s.workedHoursYear === 0}
        />
        <Kpi
          label={`Vakantie ${jaar}`}
          waarde={`${s.vakantieTaken} / ${round2(m.vacationDaysPerYear)}`}
          sub={`${s.vakantieRest} dagen resterend`}
          leeg={s.vakantieTaken === 0}
        />
        <Kpi
          label={`Bonussen ${jaar}`}
          waarde={formatCurrency(s.bonusTotal)}
          sub={s.bonusTotal > 0 ? `${m.bonuses.length} uitbetaald` : "niets uitbetaald"}
          leeg={s.bonusTotal <= 0}
        />
        <Kpi
          label="Eindejaarsbeoordeling"
          waarde={s.review ? `${Math.round(s.review.scorePct)}%` : "—"}
          sub={String(jaar)}
          leeg={!s.review}
        />
      </KpiStrook>

      {/* Verlofsaldo: wat er van het recht over is. */}
      <section className="rounded-[10px] border border-ink-200 px-4 py-3.5">
        <div className="mb-2 flex flex-wrap items-center gap-x-2 text-[13px]">
          <span className="font-semibold text-ink-900">Vakantiesaldo {jaar}</span>
          <span className="ml-auto text-ink-500 tabular-nums">
            {s.vakantieTaken} van {round2(m.vacationDaysPerYear)} dagen opgenomen ·{" "}
            <span className="font-semibold text-ink-900">{s.vakantieRest} resterend</span>
          </span>
        </div>
        <span className="block h-2.5 w-full overflow-hidden rounded-full bg-ink-100">
          <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${s.vacPct}%` }} />
        </span>
      </section>

      <Sectie
        titel="Lopende detachering"
        aantal={lopend.length}
        link={{ href: `/medewerkers/${m.id}/detachering`, label: "Alle detacheringen" }}
      >
        {lopend.length === 0 ? (
          <p className="rounded-[10px] border border-dashed border-ink-200 px-4 py-6 text-center text-[13px] text-ink-500">
            {m.active
              ? `${m.firstName} werkt nu intern — niet gedetacheerd bij een klant.`
              : `${m.firstName} is niet meer in dienst.`}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-[10px] border border-ink-200">
            <table className={SECTIE_TABEL}>
              <thead>
                <tr>
                  <th className={SECTIE_TH}>Klant</th>
                  <th className={SECTIE_TH}>Functie / locatie</th>
                  <th className={SECTIE_TH}>Status</th>
                  <th className={cn(SECTIE_TH, "text-right")}>Tarief</th>
                  <th className={cn(SECTIE_TH, "text-right")}>Sinds</th>
                </tr>
              </thead>
              <tbody>
                {lopend.map((p) => (
                  <tr key={p.id} className="hover:[&>td]:bg-ink-50">
                    <td className={SECTIE_TD}>
                      <Link href={`/plaatsingen/${p.id}`} className="font-semibold text-ink-900 hover:underline">
                        {p.client?.companyName ?? "Geen klant"}
                      </Link>
                    </td>
                    <td className={cn(SECTIE_TD, "text-ink-600")}>
                      {p.title}
                      {p.workLocation ? ` · ${p.workLocation}` : ""}
                    </td>
                    <td className={SECTIE_TD}>
                      <Pil toon={p.status === "ACTIVE" ? "groen" : "grijs"}>{labelFor(PLACEMENT_STATUSES, p.status)}</Pil>
                    </td>
                    <td className={cn(SECTIE_TD, "text-right tabular-nums")}>
                      {formatCurrency(round2(p.chargeRate))}
                      <span className="text-ink-400"> / uur</span>
                    </td>
                    <td className={cn(SECTIE_TD, "text-right text-ink-500 tabular-nums")}>{formatDate(p.startDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Sectie>

      <Sectie titel="Activiteit" link={{ href: `/medewerkers/${m.id}/notities`, label: "Notitie schrijven" }}>
        {m.notes && (
          <p className="mb-3 rounded-[10px] border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-[13px] whitespace-pre-wrap text-ink-700">
            {m.notes}
          </p>
        )}
        {tijdlijn.length === 0 ? (
          <p className="text-[13px] text-ink-500">Nog geen notities, bonussen of verlof vastgelegd.</p>
        ) : (
          <Tijdlijn items={tijdlijn} />
        )}
      </Sectie>

      <Sectie
        titel="Documenten & certificaten"
        aantal={m.documents.length}
        link={{ href: `/medewerkers/${m.id}/documenten`, label: "Dossier openen" }}
      >
        <div className="mb-2.5 flex items-center gap-2.5 text-[12.5px] text-ink-500">
          <Pil toon={doc.toon}>{doc.label}</Pil>
          {certs.length > 0 && <span>{certs.length} met een geldigheidsdatum</span>}
        </div>
        {m.documents.length === 0 ? (
          <p className="rounded-[10px] border border-dashed border-ink-200 px-4 py-6 text-center text-[13px] text-ink-500">
            Nog niets in het dossier — contract, ID en diploma&apos;s staan onder Documenten.
          </p>
        ) : (
          <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200">
            {m.documents.slice(0, 6).map((d) => {
              const st = d.category === "DIPLOMA" ? certStatus(d.expiryDate, nu) : null;
              return (
                <li key={d.id}>
                  <a
                    href={`/api/medewerkers/document/${d.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-[42px] items-center gap-3 px-3 text-[13px] hover:bg-ink-50"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-ink-400" />
                    <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">{d.title}</span>
                    <span className="hidden text-ink-500 sm:inline">{labelFor(EMPLOYEE_DOC_CATEGORIES, d.category)}</span>
                    {st && st !== "none" ? (
                      <Pil toon={CERT_TOON[st]}>{CERT_STATUS_META[st].label}</Pil>
                    ) : (
                      <span className="text-ink-300">—</span>
                    )}
                    <span className="text-ink-400 tabular-nums">{formatDate(d.expiryDate ?? d.createdAt)}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </Sectie>

      {detacheringen.length > lopend.length && (
        <Sectie titel="Eerdere detacheringen" aantal={detacheringen.length - lopend.length}>
          <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200">
            {detacheringen
              .filter((p) => p.status !== "ACTIVE")
              .slice(0, 5)
              .map((p) => (
                <li key={p.id}>
                  <Link href={`/plaatsingen/${p.id}`} className="flex h-[42px] items-center gap-3 px-3 text-[13px] hover:bg-ink-50">
                    <Briefcase className="h-4 w-4 shrink-0 text-ink-400" />
                    <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">{p.client?.companyName ?? "Geen klant"}</span>
                    <span className="truncate text-ink-500">{p.title}</span>
                    <span className="text-ink-400">{labelFor(PLACEMENT_STATUSES, p.status)}</span>
                    <ExternalLink className="h-3.5 w-3.5 text-ink-400" />
                  </Link>
                </li>
              ))}
          </ul>
        </Sectie>
      )}
    </div>
  );
}
