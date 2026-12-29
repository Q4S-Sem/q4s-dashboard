import { formatDate } from "./utils";
import { weekSlotVanDatum } from "./week-koppeling";

// Aan of uit in de facturatie volgt uit de laatste werkdag van de plaatsing; er is
// bewust geen los vinkje dat iets anders kan zeggen. Alle datums als "YYYY-MM-DD".

/** Tekst bij een tussenliggende week die de schakelaar zelf op "niet gewerkt" zette. */
export const UIT_TEKST = "Stond uit in de facturatie";

export function schakelStand(startDate: string, endDate: string | null, vandaag: string): { aan: boolean; tekst: string } {
  if (endDate && endDate <= vandaag) return { aan: false, tekst: `laatste dag ${formatDate(endDate)}` };
  if (startDate > vandaag) return { aan: true, tekst: `vanaf ${formatDate(startDate)}` };
  return { aan: true, tekst: endDate ? `t/m ${formatDate(endDate)}` : "" };
}

/** De hele weken tussen de laatste werkdag en de nieuwe eerste werkdag. */
export function wekenErtussen(laatste: string, opnieuw: string): string[] {
  const weken: string[] = [];
  const tot = weekSlotVanDatum(opnieuw);
  const d = weekSlotVanDatum(laatste);
  if (!tot || !d) return weken;
  const maandag = new Date(`${d.monday}T00:00:00`);
  for (;;) {
    maandag.setDate(maandag.getDate() + 7);
    const slot = weekSlotVanDatum(maandag)!;
    if (slot.monday >= tot.monday) return weken;
    weken.push(slot.key);
  }
}
