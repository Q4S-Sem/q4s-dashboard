import { CheckCircle2, AlertTriangle } from "lucide-react";
import { RAILKOP } from "@/components/ui/lijst-shell";
import { cn, formatCurrency } from "@/lib/utils";

// Wat de snelpanelen van Inkoop en Verkoop delen: het oordeel bovenaan en de drie
// bedragen (wat hij vraagt, wat de klant betaalt, wat er overblijft).

/** Eén zin die zegt of het klopt, en anders wat er nog moet gebeuren. */
export function Oordeel({ toon, children }: { toon: "groen" | "oranje" | "rood"; children: React.ReactNode }) {
  const Icoon = toon === "groen" ? CheckCircle2 : AlertTriangle;
  return (
    <p
      className={cn(
        "flex items-start gap-2 rounded-[10px] border px-3.5 py-2.5 text-[13px] font-medium @3xl:col-span-2",
        toon === "groen" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : toon === "rood" ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-900",
      )}
    >
      <Icoon className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

type Kant = { nummer: string | null; bedrag: number } | null;

export function MargeBlok({ inkoop, verkoop, marge }: { inkoop: Kant; verkoop: Kant; marge: number | null }) {
  const cel = (label: string, k: Kant, leeg: string) => (
    <div className="min-w-0 px-3.5 py-3">
      <p className="text-[12px] font-medium text-ink-500">{label}</p>
      <p className={cn("mt-0.5 text-[15px] font-bold tabular-nums", k ? "text-ink-900" : "text-ink-400")}>{k ? formatCurrency(k.bedrag) : "–"}</p>
      <p className="truncate text-[12px] text-ink-500">{k ? (k.nummer ?? "zonder nummer") : leeg}</p>
    </div>
  );
  return (
    <div className="@3xl:col-span-2">
      <p className={RAILKOP}>Bedragen zonder btw</p>
      <div className="grid grid-cols-3 divide-x divide-ink-200 rounded-[10px] border border-ink-200">
        {cel("Zijn factuur", inkoop, "nog niet binnen")}
        {cel("Onze factuur", verkoop, "nog niet gemaakt")}
        <div className="min-w-0 px-3.5 py-3">
          <p className="text-[12px] font-medium text-ink-500">Marge</p>
          <p className={cn("mt-0.5 text-[15px] font-bold tabular-nums", marge === null ? "text-ink-400" : marge < 0 ? "text-red-700" : "text-emerald-700")}>
            {marge === null ? "–" : formatCurrency(marge)}
          </p>
          <p className="truncate text-[12px] text-ink-500">{marge !== null ? "over deze periode" : inkoop && verkoop ? "verzamelfactuur" : "nog niet bekend"}</p>
        </div>
      </div>
    </div>
  );
}
