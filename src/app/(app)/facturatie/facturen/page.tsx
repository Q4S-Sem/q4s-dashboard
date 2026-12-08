import { FileSpreadsheet, Plus } from "lucide-react";
import { Select } from "@/components/ui/field";
import { TabelZoek } from "@/components/ui/tabel-zoek";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { AppIcon } from "@/components/ui/app-icon";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR, RowLink } from "@/components/ui/table";
import { db } from "@/lib/db";
import { colorFor, EXPENSE_STATUSES, INVOICE_STATUSES, labelFor, RECEIVED_INVOICE_STATUSES } from "@/lib/domain";
import { filterFacturen, type FactuurRij } from "@/lib/facturatie-lijsten";
import { testFacturen } from "@/lib/facturatie-testdata";
import { formatCurrency, formatDate } from "@/lib/utils";
import { BronSchakelaar, NogNiet, TestmodusBalk } from "../TestBron";

// ---------------------------------------------------------------------------
// FACTURATIE · FACTUREN (/facturatie/facturen) — verkoop, inkoop (ZZP) en
// bonnetjes in één lijst. Zoeken en filteren via de URL (GET-formulier), het
// filteren zelf is de pure `filterFacturen`. Klik = de bestaande detailpagina.
// ---------------------------------------------------------------------------

export const metadata = { title: "Facturen" };
export const dynamic = "force-dynamic";

const SOORT_LABEL = { verkoop: "Verkoop", inkoop: "Inkoop", bonnetje: "Bonnetje" } as const;
const naam = (p: { firstName: string; lastName: string } | null | undefined) => (p ? `${p.firstName} ${p.lastName}` : "");

// ponytail: laatste 500 per soort, filteren in JS; bij grotere aantallen paginering + filter in de query.
async function echteFacturen(): Promise<FactuurRij[]> {
  const [verkoop, inkoop, bonnen] = await Promise.all([
    db.invoice.findMany({
      orderBy: { issueDate: "desc" },
      take: 500,
      select: {
        id: true, number: true, status: true, total: true, issueDate: true,
        client: { select: { companyName: true } },
        lines: { take: 1, select: { weekNumber: true, placement: { select: { consultant: { select: { firstName: true, lastName: true } } } } } },
      },
    }),
    db.receivedInvoice.findMany({
      orderBy: { createdAt: "desc" },
      take: 500,
      select: { id: true, number: true, status: true, amount: true, issueDate: true, createdAt: true, weekKey: true, consultant: { select: { firstName: true, lastName: true } } },
    }),
    db.expense.findMany({
      orderBy: { createdAt: "desc" },
      take: 500,
      select: { id: true, vendor: true, description: true, amount: true, date: true, createdAt: true, status: true },
    }),
  ]);
  return [
    ...verkoop.map((f): FactuurRij => ({
      id: f.id, nummer: f.number, soort: "verkoop",
      partij: [f.client.companyName, naam(f.lines[0]?.placement?.consultant)].filter(Boolean).join(" · "),
      periode: f.lines[0]?.weekNumber ? `week ${f.lines[0].weekNumber}` : "",
      bedrag: f.total, datum: f.issueDate, status: labelFor(INVOICE_STATUSES, f.status), kleur: colorFor(INVOICE_STATUSES, f.status),
      href: `/facturatie/verkoop/${f.id}`,
    })),
    ...inkoop.map((f): FactuurRij => ({
      id: f.id, nummer: f.number ?? "—", soort: "inkoop", partij: naam(f.consultant), periode: f.weekKey ?? "",
      bedrag: f.amount, datum: f.issueDate ?? f.createdAt, status: labelFor(RECEIVED_INVOICE_STATUSES, f.status), kleur: colorFor(RECEIVED_INVOICE_STATUSES, f.status),
      href: `/facturatie/inkoop/${f.id}`,
    })),
    ...bonnen.map((b): FactuurRij => ({
      id: b.id, nummer: `BON-${b.id.slice(-4).toUpperCase()}`, soort: "bonnetje",
      partij: [b.vendor, b.description].filter(Boolean).join(" · ") || "Bonnetje", periode: "",
      bedrag: b.amount, datum: b.date ?? b.createdAt, status: labelFor(EXPENSE_STATUSES, b.status), kleur: colorFor(EXPENSE_STATUSES, b.status),
      href: `/facturatie/inkoop/declaraties/${b.id}`,
    })),
  ];
}

export default async function FacturenPage({
  searchParams,
}: {
  searchParams: Promise<{ bron?: string; q?: string; soort?: string; status?: string }>;
}) {
  const sp = await searchParams;
  const echt = sp.bron === "echt";
  const alle = echt ? await echteFacturen() : testFacturen(new Date());
  const rijen = filterFacturen(alle, sp);
  const statussen = [...new Set(alle.map((r) => r.status))].sort();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Facturen"
        description="Alles op één plek: verkoop, inkoop van ZZP'ers en bonnetjes. Elk document staat ook in OneDrive › Dashboard."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <NogNiet title="Excel-export naar OneDrive komt bij livegang (v2 schrijft niets weg).">
              <FileSpreadsheet className="h-3.5 w-3.5" /> Excel naar OneDrive
            </NogNiet>
            <NogNiet variant="primary" title="Een factuur maken kan bij livegang (v2 is alleen lezen).">
              <Plus className="h-3.5 w-3.5" /> Handmatige factuur
            </NogNiet>
            <BronSchakelaar basePath="/facturatie/facturen" echt={echt} extra={{ q: sp.q, soort: sp.soort, status: sp.status }} />
          </div>
        }
      />
      {!echt && <TestmodusBalk />}

      <TabelZoek
        basePath="/facturatie/facturen"
        q={sp.q}
        placeholder="Zoek nummer, klant of persoon…"
        behoud={{ bron: echt ? "echt" : undefined }}
      >
        <Select name="soort" defaultValue={sp.soort ?? ""} aria-label="Soort" className="w-44">
          <option value="">Alle soorten</option>
          <option value="verkoop">Verkoop</option>
          <option value="inkoop">Inkoop</option>
          <option value="bonnetje">Bonnetjes</option>
        </Select>
        <Select name="status" defaultValue={sp.status ?? ""} aria-label="Status" className="w-48">
          <option value="">Alle statussen</option>
          {statussen.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
      </TabelZoek>

      {rijen.length === 0 ? (
        <EmptyState icon={<AppIcon name="receipt" size={28} />} title="Geen facturen gevonden" description="Pas de zoekterm of de filters aan." />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <THead>
              <TR>
                <TH>Nummer</TH>
                <TH>Soort</TH>
                <TH>Klant · persoon</TH>
                <TH className="hidden md:table-cell">Periode</TH>
                <TH className="hidden md:table-cell">Datum</TH>
                <TH className="text-right">Bedrag</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              {rijen.map((r) => (
                <TR key={`${r.soort}-${r.id}`}>
                  <TD>{echt ? <RowLink href={r.href}>{r.nummer}</RowLink> : <span className="font-medium text-ink-900">{r.nummer}</span>}</TD>
                  <TD>{SOORT_LABEL[r.soort]}</TD>
                  <TD className="max-w-[22rem] truncate">{r.partij}</TD>
                  <TD className="hidden md:table-cell">{r.periode || "—"}</TD>
                  <TD className="hidden md:table-cell">{formatDate(r.datum)}</TD>
                  <TD className="text-right font-medium text-ink-900">{formatCurrency(r.bedrag)}</TD>
                  <TD>
                    <Badge color={r.kleur ?? "slate"}>{r.status}</Badge>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
