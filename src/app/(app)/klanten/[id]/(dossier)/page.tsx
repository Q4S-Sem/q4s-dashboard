import Link from "next/link";
import { notFound } from "next/navigation";
import { Receipt, StickyNote, Phone, FileText, ArrowRight } from "lucide-react";
import { db } from "@/lib/db";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { sinds } from "@/lib/klanten-lijst";
import { getClient } from "./data";

const TH = "h-9 border-b border-ink-200 px-3 text-left text-[11.5px] font-semibold whitespace-nowrap text-ink-500";
const TD = "h-[42px] border-b border-ink-100 px-3 whitespace-nowrap";

function Kpi({ label, waarde, sub, leeg }: { label: string; waarde: string; sub: string; leeg?: boolean }) {
  return (
    <div className="min-w-0 bg-white px-4 py-3.5">
      <div className="text-[12px] font-semibold text-ink-500">{label}</div>
      <div className={cn("mt-1 truncate text-[20px] font-bold tracking-[-0.02em] tabular-nums", leeg ? "text-ink-300" : "text-ink-900")}>{waarde}</div>
      <div className="mt-0.5 truncate text-[12px] text-ink-400">{sub}</div>
    </div>
  );
}

function Sectie({ titel, aantal, link, children }: { titel: string; aantal?: number; link?: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2.5 flex items-center gap-2 text-[14px] font-bold text-ink-900">
        {titel}
        {aantal !== undefined && <span className="font-semibold text-ink-400">{aantal}</span>}
        {link && (
          <Link href={link.href} className="ml-auto flex items-center gap-1 text-[12.5px] font-semibold text-ink-500 hover:text-ink-900">
            {link.label} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </h3>
      {children}
    </section>
  );
}

const ACTIVITEIT_ICOON: Record<string, React.ReactNode> = {
  CALL: <Phone />,
  NOTE: <StickyNote />,
};

export default async function KlantOverzichtPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const client = await getClient(id);
  if (!client) notFound();

  const [lopend, gefactureerd, open, betaald, activiteit, facturen, documenten] = await Promise.all([
    db.placement.findMany({
      where: { clientId: id, status: "ACTIVE" },
      orderBy: { startDate: "desc" },
      select: { id: true, title: true, startDate: true, chargeRate: true, rateUnit: true, consultant: { select: { firstName: true, lastName: true } } },
    }),
    db.invoice.aggregate({ _sum: { total: true }, _count: true, where: { clientId: id, status: { in: ["SENT", "PAID", "OVERDUE"] } } }),
    db.invoice.aggregate({ _sum: { total: true }, _count: true, where: { clientId: id, status: { in: ["SENT", "OVERDUE"] } } }),
    db.invoice.findMany({ where: { clientId: id, status: "PAID", paidDate: { not: null } }, select: { issueDate: true, paidDate: true }, take: 50, orderBy: { issueDate: "desc" } }),
    db.activity.findMany({ where: { entityType: "client", entityId: id }, orderBy: { createdAt: "desc" }, take: 6, select: { id: true, type: true, body: true, createdAt: true } }),
    db.invoice.findMany({ where: { clientId: id }, orderBy: { issueDate: "desc" }, take: 4, select: { id: true, number: true, status: true, total: true, issueDate: true } }),
    db.clientDocument.findMany({ where: { clientId: id }, orderBy: { createdAt: "desc" }, select: { id: true, title: true, createdAt: true } }),
  ]);

  const openBedrag = open._sum.total ?? 0;
  const betaaltijd = betaald.length
    ? Math.round(betaald.reduce((s, f) => s + (f.paidDate!.getTime() - f.issueDate.getTime()) / 86_400_000, 0) / betaald.length)
    : null;

  // Eén tijdlijn: notities/gesprekken + facturen, nieuwste eerst.
  const tijdlijn = [
    ...activiteit.map((a) => ({ id: a.id, icoon: ACTIVITEIT_ICOON[a.type] ?? <StickyNote />, tekst: a.body, wanneer: a.createdAt })),
    ...facturen.map((f) => ({
      id: f.id,
      icoon: <Receipt />,
      tekst: `Factuur ${f.number} · ${formatCurrency(f.total)} · ${{ DRAFT: "concept", SENT: "verstuurd", PAID: "betaald", OVERDUE: "te laat", CANCELLED: "geannuleerd" }[f.status] ?? f.status}`,
      wanneer: f.issueDate,
    })),
  ]
    .sort((a, b) => b.wanneer.getTime() - a.wanneer.getTime())
    .slice(0, 8);

  return (
    <div className="space-y-6">
      {error === "in-use" && (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          Deze klant kan niet verwijderd worden zolang er plaatsingen of facturen aan gekoppeld zijn.
        </p>
      )}

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-ink-200 bg-ink-200 lg:grid-cols-4">
        <Kpi label="Actieve plaatsingen" waarde={String(lopend.length)} sub="lopend werk" leeg={lopend.length === 0} />
        <Kpi label="Gefactureerd" waarde={formatCurrency(gefactureerd._sum.total ?? 0)} sub={`${gefactureerd._count} facturen, incl. btw`} leeg={!gefactureerd._sum.total} />
        <Kpi label="Openstaand" waarde={formatCurrency(openBedrag)} sub={openBedrag > 0 ? `${open._count} onbetaald` : "alles betaald"} leeg={openBedrag <= 0} />
        <Kpi label="Gem. betaaltijd" waarde={betaaltijd === null ? "—" : `${betaaltijd} d`} sub={`termijn ${client.paymentTermDays} dagen`} leeg={betaaltijd === null} />
      </div>

      <Sectie titel="Lopend werk" aantal={lopend.length} link={{ href: `/klanten/${id}/plaatsingen`, label: "Alle plaatsingen" }}>
        {lopend.length === 0 ? (
          <p className="rounded-[10px] border border-dashed border-ink-200 px-4 py-6 text-center text-[13px] text-ink-500">Nu niemand aan het werk bij deze klant.</p>
        ) : (
          <div className="overflow-x-auto rounded-[10px] border border-ink-200">
            <table className="w-full border-separate border-spacing-0 text-[13.5px] [&_tr:last-child>td]:border-b-0">
              <thead>
                <tr>
                  <th className={TH}>Medewerker</th>
                  <th className={TH}>Functie</th>
                  <th className={cn(TH, "text-right")}>Tarief</th>
                  <th className={cn(TH, "text-right")}>Sinds</th>
                </tr>
              </thead>
              <tbody>
                {lopend.map((p) => (
                  <tr key={p.id} className="hover:[&>td]:bg-ink-50">
                    <td className={TD}>
                      <Link href={`/plaatsingen/${p.id}`} className="font-semibold text-ink-900 hover:underline">
                        {`${p.consultant.firstName} ${p.consultant.lastName}`.trim()}
                      </Link>
                    </td>
                    <td className={cn(TD, "text-ink-600")}>{p.title}</td>
                    <td className={cn(TD, "text-right tabular-nums")}>
                      {formatCurrency(p.chargeRate)}
                      <span className="text-ink-400"> / {p.rateUnit === "DAY" ? "dag" : "uur"}</span>
                    </td>
                    <td className={cn(TD, "text-right text-ink-500 tabular-nums")}>{formatDate(p.startDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Sectie>

      <Sectie titel="Activiteit" link={{ href: `/klanten/${id}/notities`, label: "Notitie schrijven" }}>
        {client.notes && (
          <p className="mb-3 rounded-[10px] border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-[13px] whitespace-pre-wrap text-ink-700">{client.notes}</p>
        )}
        {tijdlijn.length === 0 ? (
          <p className="text-[13px] text-ink-500">Nog geen notities of facturen.</p>
        ) : (
          <ol>
            {tijdlijn.map((t, i) => (
              <li key={t.id} className="relative grid grid-cols-[28px_minmax(0,1fr)_auto] gap-2.5 py-2.5">
                {i < tijdlijn.length - 1 && <span aria-hidden className="absolute top-9 -bottom-1 left-[13px] w-px bg-ink-200" />}
                <span className="grid h-7 w-7 place-items-center rounded-full bg-ink-100 text-ink-500 [&_svg]:h-3.5 [&_svg]:w-3.5">{t.icoon}</span>
                <p className="pt-1 text-[13px] text-ink-700 [overflow-wrap:anywhere]">{t.tekst}</p>
                <span className="pt-1 text-[12px] whitespace-nowrap text-ink-400" title={formatDate(t.wanneer)}>{sinds(t.wanneer.toISOString())}</span>
              </li>
            ))}
          </ol>
        )}
      </Sectie>

      {documenten.length > 0 && (
        <Sectie titel="Getekende documenten" aantal={documenten.length}>
          <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200">
            {documenten.map((d) => (
              <li key={d.id}>
                <a
                  href={`/api/klanten/document/${d.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-[42px] items-center gap-3 px-3 text-[13px] hover:bg-ink-50"
                >
                  <FileText className="h-4 w-4 text-ink-400" />
                  <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">{d.title}</span>
                  <span className="text-ink-400 tabular-nums">{formatDate(d.createdAt)}</span>
                </a>
              </li>
            ))}
          </ul>
        </Sectie>
      )}
    </div>
  );
}
