import Link from "next/link";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { SEGMENT_GROEP, segmentVariants } from "@/components/ui/button";
import { inWeekFilter, maandReeks, type FilterRij, type WeekFilter } from "@/lib/week-filter";
import { shiftWeek } from "@/lib/week-nav";
import { weekBereikLabel, weekKeyVanDatum, weekSlotVanKey } from "@/lib/wizard-weeknav";
import { WeekKeuze } from "./WeekKeuze";

export function weekNaam(key: string) {
  const slot = weekSlotVanKey(key);
  return slot ? `Week ${slot.key.slice(-2)} · ${weekBereikLabel(slot)}` : "Zonder week";
}

const namen = (rijen: readonly FilterRij[], veld: "klant" | "persoon") =>
  [...new Set(rijen.flatMap((r) => r[veld] ?? []))].sort((a, b) => a.localeCompare(b, "nl"));

/**
 * De filterbalk van Weekverwerker, Inkoop, Verkoop en Bonnetjes: week (tot en met
 * week), klant en persoon. Alles staat in de URL, dus een filter is te delen en
 * blijft staan bij terug. De aantallen per week tellen klant en persoon al mee.
 */
export function Werkweek({ rijen, filter, basis, extra, weekParam = "week", eenheid, nu, children }: {
  rijen: readonly FilterRij[];
  filter: WeekFilter;
  /** De pagina zelf, bv. "/facturatie/inkoop". */
  basis: string;
  /** Parameters die moeten blijven staan (bron, toon). */
  extra?: Record<string, string | undefined>;
  /** De Weekverwerker gebruikt "van": `?week=` opent daar het scherm van die ene week. */
  weekParam?: "week" | "van";
  /** Wat het getal achter een week telt. */
  eenheid: string;
  nu: Date;
  children?: React.ReactNode;
}) {
  const { week, tot, klant, persoon } = filter;
  const href = (f: WeekFilter) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({
      ...extra, [weekParam]: f.week, tot: f.tot !== f.week ? f.tot : undefined, klant: f.klant, persoon: f.persoon,
    })) if (v) q.set(k, v);
    const qs = q.toString();
    return qs ? `${basis}?${qs}` : basis;
  };

  const telling = new Map<string, number>();
  for (const r of rijen) {
    if (!inWeekFilter(r, { klant, persoon })) continue;
    for (const k of r.weken) telling.set(k, (telling.get(k) ?? 0) + 1);
  }
  for (const k of [week, tot]) if (k && !telling.has(k)) telling.set(k, 0);
  // Nieuwste eerst; "Zonder week" achteraan.
  const keys = [...telling.keys()].sort((a, b) => (a === "onbekend" ? 1 : b === "onbekend" ? -1 : b.localeCompare(a)));
  const weken = keys.filter((k) => k !== "onbekend");
  const reeks = week && week !== "onbekend" ? { week, tot: tot! } : null;

  const schuif = (delta: number) => {
    if (!reeks) return href({ ...filter, week: weekKeyVanDatum(shiftWeek(nu, delta))!, tot: undefined });
    const stap = (k: string) => weekKeyVanDatum(shiftWeek(weekSlotVanKey(k)!.monday, delta))!;
    return href({ ...filter, week: stap(reeks.week), tot: stap(reeks.tot) });
  };
  const snel = [
    { label: "Deze maand", ...maandReeks(nu) },
    { label: "Vorige maand", ...maandReeks(nu, -1) },
  ];
  const lijst = (veld: "klant" | "persoon", alle: string) => [
    { key: "", label: alle, href: href({ ...filter, [veld]: undefined }) },
    ...namen(rijen, veld).map((n) => ({ key: n, label: n, href: href({ ...filter, [veld]: n }) })),
  ];
  const klanten = lijst("klant", "Alle klanten");
  const personen = lijst("persoon", "Alle personen");

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-ink-200 px-4 py-2.5 text-[13px]">
      <WeekKeuze
        label="Week kiezen"
        className="w-64 max-w-full"
        gekozen={week ?? ""}
        opties={[
          { key: "", label: "Alle weken", href: href({ klant, persoon }) },
          ...keys.map((k) => ({ key: k, label: `${weekNaam(k)} · ${telling.get(k)} ${eenheid}`, href: href({ week: k, klant, persoon }) })),
        ]}
      />
      {reeks && (
        <>
          <span className="text-ink-500">t/m</span>
          <WeekKeuze
            label="Tot en met week"
            className="w-32"
            gekozen={reeks.tot}
            opties={weken.filter((k) => k >= reeks.week).map((k) => ({ key: k, label: `Week ${k.slice(-2)}`, href: href({ ...filter, tot: k }) }))}
          />
        </>
      )}
      <div className={SEGMENT_GROEP}>
        <Link href={schuif(-1)} scroll={false} aria-label="Week terug" className={segmentVariants(false, "px-2")}><ChevronLeft /></Link>
        <Link href={schuif(1)} scroll={false} aria-label="Week vooruit" className={segmentVariants(false, "px-2")}><ChevronRight /></Link>
      </div>
      <div className={SEGMENT_GROEP}>
        {snel.map((s) => (
          <Link key={s.label} href={href({ ...filter, week: s.week, tot: s.tot })} scroll={false} className={segmentVariants(week === s.week && tot === s.tot)}>
            {s.label}
          </Link>
        ))}
      </div>
      {klanten.length > 1 && <WeekKeuze label="Klant kiezen" className="w-48 max-w-full" gekozen={klant ?? ""} opties={klanten} />}
      {personen.length > 1 && <WeekKeuze label="Persoon kiezen" className="w-48 max-w-full" gekozen={persoon ?? ""} opties={personen} />}
      {(week || klant || persoon) && (
        <Link href={href({})} scroll={false} className={segmentVariants(false, "text-ink-500")}>
          <X /> Wis filters
        </Link>
      )}
      {children}
    </div>
  );
}
