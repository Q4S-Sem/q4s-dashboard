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
  if (r.contract) return { bron: "contract", waarde: r.contract };
  if (r.timesheet) return { bron: "urenstaat", waarde: r.timesheet };
  return null;
}

/**
 * De contract-check als lijstje. Per regel: het punt, wat er gevonden is, en bij
 * een afwijking wat er verwacht werd en waar dat uit komt.
 */
export function Vergelijking({ rijen }: { rijen: readonly ComparisonRow[] }) {
  if (rijen.length === 0) {
    return <p className="text-[13px] text-ink-400">Niets te vergelijken: er is nog geen factuur of urenstaat.</p>;
  }
  return (
    <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200">
      {rijen.map((r) => {
        const v = verwacht(r);
        return (
          <li key={r.key} className={cn("flex items-start gap-2.5 px-3 py-2.5", !r.ok && "bg-red-50/60")}>
            <OkIcoon ok={r.ok} />
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-ink-900">{r.label}</span>
              <span className="block text-[12.5px] text-ink-500">
                {r.invoice ? (
                  <>
                    gevonden <span className={cn("font-semibold tabular-nums", r.ok ? "text-ink-700" : "text-red-700")}>{r.invoice}</span>
                  </>
                ) : (
                  <span className="text-ink-400">niets gevonden</span>
                )}
                {v && (
                  <>
                    {" · "}
                    verwacht <span className="font-semibold tabular-nums text-ink-700">{v.waarde}</span>
                    <span className="text-ink-400"> ({v.bron})</span>
                  </>
                )}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
