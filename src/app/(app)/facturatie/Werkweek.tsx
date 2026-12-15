import Link from "next/link";
import { SEGMENT_GROEP, segmentVariants } from "@/components/ui/button";
import { werkweken } from "@/lib/weekcijfers";
import { weekBereikLabel, weekSlotVanKey } from "@/lib/wizard-weeknav";

export function weekNaam(key: string) {
  const slot = weekSlotVanKey(key);
  return slot ? `Week ${slot.key.slice(-2)} · ${weekBereikLabel(slot)}` : "Zonder week";
}

export function Werkweek({ rijen, week, echt, pad }: {
  rijen: Parameters<typeof werkweken>[0][]; week?: string; echt: boolean; pad: string;
}) {
  const opties = new Set(rijen.flatMap(werkweken));
  if (week && (week === "onbekend" || weekSlotVanKey(week)?.key === week)) opties.add(week);
  const keys = [...opties].sort().reverse();
  return <div className="flex flex-wrap items-center gap-2 border-b border-ink-200 px-4 py-2 text-xs">
    <strong>{pad === "bonnetjes" ? "Bonweek" : "Werkweek"}</strong>
    <div className={`${SEGMENT_GROEP} min-w-0 flex-1 flex-nowrap overflow-x-auto`}>
      {["", ...keys].map(k => <Link key={k} scroll={false} aria-current={(week || "") === k ? "page" : undefined}
        href={`/facturatie/${pad}?${new URLSearchParams({ ...(echt ? {bron:"echt"} : {}), ...(k ? {week:k} : {}) })}`}
        className={segmentVariants((week || "") === k, "shrink-0")}>
        {k ? weekNaam(k) : "Alle weken"}
      </Link>)}
    </div>
    <Link className="font-medium underline" href={`/facturatie/cijfers?tab=weken${week ? `&week=${encodeURIComponent(week)}` : ""}${echt ? "&bron=echt" : ""}`}>Weekcijfers →</Link>
    {week && pad !== "bonnetjes" && <p className="w-full text-ink-600">De lijst toont hele facturen. Weekcijfers telt alleen het aandeel van deze week.</p>}
    {rijen.length >= 400 && <p className="w-full">Alleen de laatste 400 documenten zichtbaar.</p>}
  </div>;
}
