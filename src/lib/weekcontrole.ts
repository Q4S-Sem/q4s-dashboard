import type { WeekRow } from "./facturatie-week";
import { round2 } from "./utils";

function volgendeActie(r: WeekRow) {
  if (!r.placementId || !r.klantNaam) return "Controleer de plaatsing en opdrachtgever";
  if (r.verkoopStatus === "CANCELLED") return "Controleer de geannuleerde verkoopfactuur";
  if (!r.factuurNvt && ["DISPUTED", "REJECTED"].includes(r.inkoopStatus ?? "")) return "Los de betwiste of afgewezen inkoop op";
  if (r.wachtkamerSinds) return "Bekijk het geparkeerde dossier";
  const mistInkoop = !r.factuurNvt && !r.factuurOntvangen;
  if (!r.timesheetOntvangen) return mistInkoop ? "Vraag urenstaat en inkoopfactuur op" : "Vraag de urenstaat op";
  if (mistInkoop) return "Controleer inlevertermijn inkoopfactuur";
  if (!r.geaccepteerd && (r.status !== "KLAAR" || r.aantalFouten || r.aantalWaarschuwingen)) {
    return r.afwijkingen[0]?.tekst || "Controleer de afwijking";
  }
  if (!r.vastgelegd) return "Controleer en bevestig de urenstaat";
  if (!r.factuurNvt && !["APPROVED", "PAID"].includes(r.inkoopStatus ?? "")) return "Controleer de inkoopfactuur";
  if (r.gefactureerd || r.verkoopFactuurId || r.verkoopStatus) {
    if (["SENT", "PAID", "OVERDUE"].includes(r.verkoopStatus ?? "")) return null;
    return r.verkoopStatus === "DRAFT" ? "Controleer de conceptfactuur" : "Controleer de verzending";
  }
  if (r.verkoopExcl == null || r.verkoopExcl <= 0) return "Controleer het tarief, de valuta en de uren";
  return "Nog te factureren";
}

export function weekcontrole(rows: readonly WeekRow[]) {
  let teFactureren = 0, uren = 0;
  const open = rows.flatMap(r => {
    const actie = volgendeActie(r);
    if (!actie) return [];
    const bedrag = actie === "Nog te factureren" ? r.verkoopExcl ?? 0 : 0;
    if (bedrag) {
      teFactureren += bedrag;
      uren += r.uren ?? 0;
    }
    return [{ r, actie, bedrag }];
  }).sort((a,b) => b.r.aantalFouten - a.r.aantalFouten || b.bedrag - a.bedrag);
  return { open, afgerond: rows.length - open.length, teFactureren: round2(teFactureren), uren: round2(uren) };
}
