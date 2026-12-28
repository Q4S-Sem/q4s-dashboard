import { maandagVan, periodeVan } from "./factuur-periode";
import { weekKeyVanDatum, weekSlotVanKey } from "./wizard-weeknav";

// Het gedeelde filter van Weekverwerker, Inkoop, Verkoop en Bonnetjes: één week of
// een reeks weken, plus klant en persoon. Puur; de waarden staan in de URL.

export type WeekFilter = { week?: string; tot?: string; klant?: string; persoon?: string };
export type FilterRij = { weken: readonly string[]; klant?: string | null; persoon?: string | null };

const geldig = (k: string | undefined) => (k && weekSlotVanKey(k)?.key === k ? k : undefined);

/** URL-waarden opschonen. Alleen `week` = precies die week; onzin valt weg, omgedraaid wordt rechtgezet. */
export function leesWeekFilter(sp: WeekFilter): WeekFilter {
  const klant = sp.klant || undefined;
  const persoon = sp.persoon || undefined;
  if (sp.week === "onbekend") return { week: "onbekend", klant, persoon };
  const week = geldig(sp.week);
  const tot = week ? (geldig(sp.tot) ?? week) : undefined;
  return week && tot && tot < week ? { week: tot, tot: week, klant, persoon } : { week, tot, klant, persoon };
}

/** Een factuur over meer weken hoort erbij zodra één van zijn weken in de reeks valt. */
export function inWeekFilter(r: FilterRij, f: WeekFilter): boolean {
  if (f.klant && r.klant !== f.klant) return false;
  if (f.persoon && r.persoon !== f.persoon) return false;
  if (!f.week) return true;
  if (f.week === "onbekend") return r.weken.includes("onbekend");
  return r.weken.some((k) => k !== "onbekend" && k >= f.week! && k <= f.tot!);
}

/** De eerste en laatste week van de maand van `nu` (+ delta maanden), zoals de verkoopfactuur ze telt. */
export function maandReeks(nu: Date, delta = 0): { week: string; tot: string } {
  // De donderdag bepaalt bij welke maand de lopende week hoort.
  const donderdag = new Date(maandagVan(nu).getTime() + 3 * 86_400_000);
  const weken = periodeVan(new Date(Date.UTC(donderdag.getUTCFullYear(), donderdag.getUTCMonth() + delta, 15)), "MONTH").weken;
  const key = (d: Date) => weekKeyVanDatum(d.toISOString().slice(0, 10))!;
  return { week: key(weken[0]), tot: key(weken[weken.length - 1]) };
}
