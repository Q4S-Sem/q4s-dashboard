import * as React from "react";
import type { ComparisonRow } from "@/lib/facturatie-checks";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// "Verwacht vs. gevonden" — één weergave van een `ComparisonRow`, gebruikt in
// het snel-paneel van Inkoop/Verkoop én in de rail van de weekpagina. Groen
// vinkje als het klopt, rood kruis met beide waarden als het niet klopt.
//
// Alleen tonen: of een regel klopt is in de pure laag al beslist
// (src/lib/facturatie-checks.ts, src/lib/factuur-koppel.ts).
// ---------------------------------------------------------------------------

/** Het vierkante icoontje: groen ✓ of rood ✗. */
export function OkIcoon({ ok, klein }: { ok: boolean; klein?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-sm font-bold text-white",
        klein ? "h-[16px] w-[16px] text-[10px]" : "h-[18px] w-[18px] text-[11px]",
        ok ? "bg-emerald-600" : "bg-red-600",
      )}
    >
      {ok ? "✓" : "✗"}
    </span>
  );
}

/** Waar de "zo hoort het"-waarde van een regel vandaan komt. */
function verwacht(r: ComparisonRow): { bron: string; waarde: string } | null {
  if (r.contract) return { bron: "uit de afspraken", waarde: r.contract };
  if (r.timesheet) return { bron: "uit de timesheets", waarde: r.timesheet };
  return null;
}

const RASTER = "grid grid-cols-[18px_minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1fr)] items-start gap-x-3 px-3";

/**
 * Factuur naast afspraak: per regel wat erop staat en wat het hoort te zijn.
 * Is één van de twee onbekend, dan staat er een grijs streepje: niet te
 * controleren is iets anders dan goed.
 */
export function Vergelijking({ rijen }: { rijen: readonly ComparisonRow[] }) {
  if (rijen.length === 0) {
    return <p className="text-[13px] text-ink-500">Niets te vergelijken: er is nog geen factuur of timesheet.</p>;
  }
  return (
    <div className="overflow-hidden rounded-[10px] border border-ink-200 text-[13px]">
      <div className={cn(RASTER, "border-b border-ink-200 bg-ink-50 py-2 text-[12px] font-semibold text-ink-500")}>
        <span />
        <span />
        <span>Op de factuur</span>
        <span>Hoort te zijn</span>
      </div>
      <ul className="divide-y divide-ink-100">
        {rijen.map((r) => {
          const v = verwacht(r);
          const onbekend = r.ok && (!r.invoice || !v);
          return (
            <li key={r.key} className={cn(RASTER, "py-2", !r.ok && "bg-red-50/60")}>
              {onbekend ? <span className="text-center text-ink-400" title="Niet te controleren">–</span> : <OkIcoon ok={r.ok} />}
              <span className="font-semibold text-ink-900">
                {r.label}
                <span className="sr-only">{onbekend ? ", niet te controleren" : r.ok ? ", klopt" : ", klopt niet"}</span>
              </span>
              <span className={cn("tabular-nums [overflow-wrap:anywhere]", !r.invoice ? "text-ink-400" : r.ok ? "text-ink-700" : "font-semibold text-red-700")}>
                {r.invoice ?? "staat er niet op"}
              </span>
              <span className="tabular-nums [overflow-wrap:anywhere]">
                <span className={v ? "font-medium text-ink-900" : "text-ink-400"}>{v?.waarde ?? "nog onbekend"}</span>
                {v && <span className="block text-[12px] text-ink-500">{v.bron}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
