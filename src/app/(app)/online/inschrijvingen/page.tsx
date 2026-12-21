import Link from "next/link";
import { BellRing, Mail, UserMinus, Users } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Input } from "@/components/ui/field";
import { Button, segmentVariants } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { formatDate } from "@/lib/utils";
import { inschrijvingenCsv } from "@/lib/nieuwsbrief";
import { CsvKnop } from "./CsvKnop";
import { schrijfUit, verwijderInschrijving } from "./actions";

// ONLINE → INSCHRIJVINGEN: iedereen die zich via de footer van q4s.nl aanmeldt
// voor vacature-alerts en/of de nieuwsbrief. Komt binnen via
// /api/public/nieuwsbrief (de website stuurt het door).

export const metadata = { title: "Inschrijvingen" };
export const dynamic = "force-dynamic";

const FILTERS = [
  { key: "", label: "Actief" },
  { key: "alerts", label: "Vacature-alerts" },
  { key: "nieuwsbrief", label: "Nieuwsbrief" },
  { key: "uit", label: "Uitgeschreven" },
] as const;

export default async function InschrijvingenPage({ searchParams }: { searchParams: Promise<{ f?: string; q?: string }> }) {
  const sp = await searchParams;
  const f = sp.f ?? "";
  const q = (sp.q ?? "").trim().toLowerCase();
  const alle = await db.newsletterSubscriber.findMany({ orderBy: { createdAt: "desc" } });
  const actief = alle.filter((r) => !r.unsubscribedAt);
  const maandStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const rijen = (f === "uit" ? alle.filter((r) => r.unsubscribedAt) : actief)
    .filter((r) => (f === "alerts" ? r.alerts : f === "nieuwsbrief" ? r.newsletter : true))
    .filter((r) => !q || r.email.includes(q));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inschrijvingen"
        description="Vacature-alerts en nieuwsbrief: iedereen die zich via de footer van q4s.nl heeft aangemeld."
        actions={<CsvKnop csv={inschrijvingenCsv(rijen)} />}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Actieve inschrijvingen" value={actief.length} icon={<Users />} />
        <StatCard label="Vacature-alerts" value={actief.filter((r) => r.alerts).length} icon={<BellRing />} />
        <StatCard label="Nieuwsbrief" value={actief.filter((r) => r.newsletter).length} icon={<Mail />} />
        <StatCard label="Nieuw deze maand" value={actief.filter((r) => r.createdAt >= maandStart).length} icon={<UserMinus />} />
      </div>

      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1">
              {FILTERS.map((x) => (
                <Link
                  key={x.key}
                  href={`/online/inschrijvingen${x.key ? `?f=${x.key}` : ""}`}
                  className={segmentVariants(f === x.key)}
                >
                  {x.label}
                </Link>
              ))}
            </div>
            <form method="GET" className="flex gap-2">
              {f && <input type="hidden" name="f" value={f} />}
              <Input name="q" defaultValue={sp.q ?? ""} placeholder="Zoek op e-mail" className="w-56" />
              <Button size="sm" variant="secondary" type="submit">Zoek</Button>
            </form>
          </div>

          {rijen.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-ink-500">
              {alle.length === 0 ? "Nog geen inschrijvingen. Ze verschijnen hier zodra iemand zich op q4s.nl aanmeldt." : "Geen inschrijvingen in deze selectie."}
            </p>
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>E-mail</TH>
                  <TH>Aangemeld voor</TH>
                  <TH>Aangemeld op</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Acties</TH>
                </TR>
              </THead>
              <TBody>
                {rijen.map((r) => (
                  <TR key={r.id}>
                    <TD><a href={`mailto:${r.email}`} className="font-medium hover:underline">{r.email}</a></TD>
                    <TD className="space-x-1">
                      {r.alerts && <Badge color="blue">Vacature-alerts</Badge>}
                      {r.newsletter && <Badge color="violet">Nieuwsbrief</Badge>}
                    </TD>
                    <TD>{formatDate(r.createdAt)}</TD>
                    <TD>{r.unsubscribedAt ? <Badge color="slate">Uitgeschreven {formatDate(r.unsubscribedAt)}</Badge> : <Badge color="green">Actief</Badge>}</TD>
                    <TD className="space-x-2 text-right">
                      {!r.unsubscribedAt && (
                        <ConfirmSubmit action={schrijfUit} id={r.id} message={`${r.email} uitschrijven?`} variant="secondary" size="sm">
                          Uitschrijven
                        </ConfirmSubmit>
                      )}
                      <ConfirmSubmit action={verwijderInschrijving} id={r.id} message={`${r.email} definitief verwijderen?`} description="Gebruik dit bij een verwijderverzoek (AVG)." size="sm">
                        Verwijderen
                      </ConfirmSubmit>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
