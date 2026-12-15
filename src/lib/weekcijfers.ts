import { weekKeyVanDatum, weekSlotVanKey } from "./wizard-weeknav";
import { ymd } from "./week-nav";
import { round2 } from "./utils";

type Factuur = {
  nummer?: string | null;
  periodes: readonly string[];
  status: string;
  exclBtw: number;
  btwOnbekend?: boolean;
  verdeling?: { week: string | null; bedrag: number | null }[];
};
type Bon = { leverancier?: string; datum: Date | null; status: string; bedrag: number; vatAmount?: number | null; vatDeductible?: boolean };

// Week numbers alone do not identify a year, especially on January invoices.
export function verkoopWeek(nummer: number | null, ankers: Set<string | null>) {
  if (!nummer) return null;
  const opties = [...ankers].filter(k => k && weekSlotVanKey(k)?.isoWeek === nummer);
  return opties.length === 1 ? opties[0] : null;
}

export function bonWeek(datum: Date | null) {
  return datum ? weekKeyVanDatum(ymd(datum)) : null;
}

export function werkweken(r: Pick<Factuur, "periodes"> | Pick<Bon, "datum">): string[] {
  const weken = "periodes" in r ? r.periodes : [bonWeek(r.datum)];
  if (!weken.length || weken.some(w => !w || weekSlotVanKey(w)?.key !== w)) return ["onbekend"];
  return [...new Set(weken as string[])];
}

function legeWeek() {
  return { verkoop: 0, inkoop: 0, bonnetjes: 0, get open() { return this.acties.length; }, acties: [] as { pad: string; document: string; reden: string }[], saldo: null as number | null };
}

export function weekcijfers(inkoop: Factuur[], verkoop: Factuur[], bonnetjes: Bon[]) {
  const weken = new Map<string, ReturnType<typeof legeWeek>>();
  function rij(key: string) {
    if (!weken.has(key)) weken.set(key, legeWeek());
    return weken.get(key)!;
  }
  for (const soort of ["inkoop", "verkoop"] as const) {
    for (const f of soort === "inkoop" ? inkoop : verkoop) {
      if (f.status === "CANCELLED" || f.status === "REJECTED") continue;
      const keys = werkweken(f);
      const klaar = f.status === "PAID" || f.status === (soort === "inkoop" ? "APPROVED" : "SENT");
      const delen = f.verdeling ?? (keys.length === 1 ? [{week:keys[0], bedrag:f.exclBtw}] : []);
      // Never prorate a monthly invoice or count its entire balance in each week.
      if (!klaar || f.btwOnbekend || keys.includes("onbekend") ||
          delen.some(d => !d.week || !keys.includes(d.week) || d.bedrag == null) ||
          keys.some(k => !delen.some(d => d.week === k)) ||
          delen.reduce((s,d) => s + Math.round((d.bedrag ?? 0)*100), 0) !== Math.round(f.exclBtw*100)) {
        const reden = keys.includes("onbekend") ? "Werkweek ontbreekt"
          : !klaar ? (soort === "verkoop" ? "Verzending controleren" : "Goedkeuring controleren")
          : f.btwOnbekend ? "Btw controleren" : "Weekbedragen sluiten niet aan";
        for (const k of keys) rij(k).acties.push({pad:soort, document:f.nummer || "Zonder nummer", reden});
        continue;
      }
      for (const deel of delen) {
        const r = rij(deel.week!);
        r[soort] = round2(r[soort] + deel.bedrag!);
      }
    }
  }
  for (const b of bonnetjes) {
    if (b.status === "REJECTED") continue;
    const key = werkweken(b)[0];
    const r = rij(key);
    const btw = b.vatDeductible === false ? 0 : b.vatAmount;
    const klaar = ["APPROVED", "PAID"].includes(b.status);
    if (key === "onbekend" || !klaar || btw == null) {
      const reden = key === "onbekend" ? "Bondatum ontbreekt" : !klaar ? "Goedkeuring controleren" : "Btw controleren";
      r.acties.push({pad:"bonnetjes", document:b.leverancier || "Bon", reden});
    } else r.bonnetjes = round2(r.bonnetjes + b.bedrag - btw);
  }
  for (const r of weken.values()) {
    if (!r.open) r.saldo = round2(r.verkoop - r.inkoop - r.bonnetjes);
  }
  return weken;
}
