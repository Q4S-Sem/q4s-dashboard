import Link from "next/link";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { SEGMENT_GROEP, segmentVariants } from "@/components/ui/button";
import { werkweken } from "@/lib/weekcijfers";
import { weekBereikLabel, weekSlotVanKey } from "@/lib/wizard-weeknav";
import { WeekKeuze } from "./WeekKeuze";

export function weekNaam(key: string) {
  const slot = weekSlotVanKey(key);
  return slot ? `Week ${slot.key.slice(-2)} · ${weekBereikLabel(slot)}` : "Zonder week";
}

/**
 * Weekfilter boven Inkoop, Verkoop en Bonnetjes: één rij met een zoekbare
 * weekkeuze (alleen weken met documenten, met aantal), ‹ › naar de vorige/
 * volgende week mét documenten en een wis-knop. Filtert via `?week=`.
 */
export function Werkweek({ rijen, week, echt, pad }: {
  rijen: Parameters<typeof werkweken>[0][]; week?: string; echt: boolean; pad: string;
}) {
  const telling = new Map<string, number>();
  for (const r of rijen) for (const k of werkweken(r)) telling.set(k, (telling.get(k) ?? 0) + 1);
  if (week && (week === "onbekend" || weekSlotVanKey(week)?.key === week) && !telling.has(week)) telling.set(week, 0);
  // Nieuwste eerst; "Zonder week" achteraan.
  const keys = [...telling.keys()].sort((a, b) => (a === "onbekend" ? 1 : b === "onbekend" ? -1 : b.localeCompare(a)));

  const href = (k: string) =>
    `/facturatie/${pad}?${new URLSearchParams({ ...(echt ? { bron: "echt" } : {}), ...(k ? { week: k } : {}) })}`;
  const opties = [
    { key: "alle", label: `Alle weken · ${rijen.length}`, href: href("") },
    ...keys.map((k) => ({ key: k, label: `${weekNaam(k)} · ${telling.get(k)}`, href: href(k) })),
  ];

  const weken = keys.filter((k) => k !== "onbekend");
  const i = week ? weken.indexOf(week) : -1;
  const ouder = week ? weken[i + 1] : weken[0];
  const nieuwer = i > 0 ? weken[i - 1] : undefined;
  const pijl = (k: string | undefined, label: string, icoon: React.ReactNode) =>
    k ? (
      <Link href={href(k)} scroll={false} aria-label={label} title={weekNaam(k)} className={segmentVariants(false, "px-2")}>
        {icoon}
      </Link>
    ) : (
      <span aria-hidden className={segmentVariants(false, "px-2 opacity-30")}>{icoon}</span>
    );

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-ink-200 px-4 py-2.5 text-[13px]">
      <span className="font-semibold text-ink-900">{pad === "bonnetjes" ? "Bonweek" : "Werkweek"}</span>
      <WeekKeuze opties={opties} gekozen={week || "alle"} />
      <div className={SEGMENT_GROEP}>
        {pijl(ouder, "Oudere week", <ChevronLeft />)}
        {pijl(nieuwer, "Nieuwere week", <ChevronRight />)}
      </div>
      {week && (
        <Link href={href("")} scroll={false} className={segmentVariants(false, "text-ink-500")}>
          <X /> Wis weekfilter
        </Link>
      )}
      <span className="flex-1" />
      <Link
        className="font-medium text-ink-600 hover:text-ink-900"
        href={`/facturatie/cijfers?tab=weken${week ? `&week=${encodeURIComponent(week)}` : ""}${echt ? "&bron=echt" : ""}`}
      >
        Weekcijfers →
      </Link>
      {week && pad !== "bonnetjes" && <p className="w-full text-xs text-ink-500">De lijst toont hele facturen. Weekcijfers telt alleen het aandeel van deze week.</p>}
      {rijen.length >= 400 && <p className="w-full text-xs text-ink-500">Alleen de laatste 400 documenten zichtbaar.</p>}
    </div>
  );
}
