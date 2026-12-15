import { beheerder } from "../toegang";
import { BarChart3, Coins } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { formatCurrency } from "@/lib/utils";
import { aiUsageOverview } from "@/lib/ai-keys";
import { USD_TO_EUR } from "@/lib/ai-pricing";

export const metadata = { title: "AI-verbruik" };
export const dynamic = "force-dynamic";

const eur = (usd: number) => formatCurrency(usd * USD_TO_EUR);
const fmtTokens = (n: number) => new Intl.NumberFormat("nl-NL").format(n);

export default async function TokenverbruikPage() {
  await beheerder();
  const month = new Date();
  const o = await aiUsageOverview(month);
  const maxDay = Math.max(1, ...o.perDay.map((d) => d.tokens));

  return (
    <div className="space-y-6">
      <PageHeader title={`AI-verbruik · ${month.toLocaleDateString("nl-NL", { month: "long", year: "numeric" })}`} />
      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Totaal tokens" value={fmtTokens(o.totalTokens)} accent="brand" icon={<BarChart3 />} />
        <StatCard label="Geschatte kosten" value={eur(o.totalCostUsd)} accent="violet" icon={<Coins />} />
      </div>
      <Card>
        <CardContent className="space-y-2">
          <div className="text-sm font-semibold text-ink-800">Verbruik per dag</div>
          {!o.perDay.length && <p className="text-sm text-ink-600">Deze maand is er nog geen AI-verbruik geregistreerd.</p>}
          <div className="space-y-1.5">
            {o.perDay.map((d) => (
              <div key={d.date} className="flex items-center gap-1.5 text-xs sm:gap-3">
                <span className="w-20 shrink-0 tabular-nums text-ink-500">{d.date}</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                  <div
                    className="h-full rounded-full bg-brand-500"
                    style={{ width: `${(d.tokens / maxDay) * 100}%` }}
                  />
                </div>
                <span className="w-16 shrink-0 sm:w-24 text-right tabular-nums text-ink-600">
                  {fmtTokens(d.tokens)}
                </span>
                <span className="w-14 shrink-0 sm:w-16 text-right tabular-nums text-ink-600">
                  {eur(d.costUsd)}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
