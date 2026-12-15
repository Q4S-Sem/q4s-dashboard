import { RECRUITER_BONUS_PCTS } from "./domain";
import { round2 } from "./utils";

export function eigenMedewerker(matches: {id:string}[]) {
  return matches.length === 1 ? matches[0].id : null;
}

export function werkperiode(jaar:string|undefined, keuze:string|undefined, nu:Date) {
  const y = jaar && /^20\d{2}$/.test(jaar) ? Number(jaar) : nu.getFullYear();
  const code = keuze && /^(jaar|Q[1-4]|0[1-9]|1[0-2])$/.test(keuze) ? keuze : String(nu.getMonth()+1).padStart(2,"0");
  const lengte = code === "jaar" ? 12 : code.startsWith("Q") ? 3 : 1;
  const start = lengte === 12 ? 0 : lengte === 3 ? (Number(code[1])-1)*3 : Number(code)-1;
  const gte = new Date(y,start,1);
  const label = lengte === 1 ? gte.toLocaleDateString("nl-NL",{month:"long",year:"numeric"}) : lengte === 3 ? `${code} ${y}` : `Heel ${y}`;
  return {gte,lt:new Date(y,start+lengte,1),label,code};
}

export function doelRecruiter(admin:boolean, eigen:string|null, gevraagd?:string) {
  if (!gevraagd) return eigen;
  return admin || eigen === gevraagd ? gevraagd : null;
}

export function aandeelUpdate(id:string, recruiterId:string, vorig:number|null, aandeel:number, koppelen:boolean) {
  return {
    where: {id, recruiterId:koppelen ? null : recruiterId, recruiterBonusPct:koppelen ? null : vorig},
    data: koppelen ? {recruiterId, recruiterBonusPct:aandeel} : {recruiterBonusPct:aandeel},
  };
}

type Staat = {
  status: string;
  entries: { hours: number }[];
  invoiceLine: { invoice: {status:string} } | null;
};

export function recruiterUren(staten: Staat[]) {
  const uren = {goedgekeurd:0, verzonden:0, betaald:0, controle:0};
  for (const staat of staten) {
    // Overtime is a surcharge, not extra hours on top of the daily entries.
    const n = staat.entries.reduce((sum,e) => sum + e.hours, 0);
    if (!["APPROVED", "INVOICED"].includes(staat.status)) {
      uren.controle += n;
      continue;
    }
    uren.goedgekeurd += n;
    const status = staat.invoiceLine?.invoice.status;
    if (status === "PAID") uren.betaald += n;
    if (status && ["SENT", "OVERDUE", "PAID"].includes(status)) uren.verzonden += n;
  }
  return uren;
}

export function tariefCent(waarde:string) {
  return /^\d{1,5}([,.]\d{1,2})?$/.test(waarde) ? Math.round(Number(waarde.replace(",","."))*100) : null;
}

export function raming(uren: number, aandeel: number | null, cent: number | null) {
  if (cent == null || !Number.isSafeInteger(cent) || cent < 0 || aandeel == null ||
      !RECRUITER_BONUS_PCTS.some(p => p === aandeel)) return null;
  return Math.round(round2(uren) * cent * aandeel / 100);
}

export type RecruiterRij = {
  id: string; naam: string; klant: string; functie: string; aandeel: number | null;
  actief: boolean; zzp: boolean; start: string; einde: string | null;
  uren: ReturnType<typeof recruiterUren>;
  weken: {week: string; uren: ReturnType<typeof recruiterUren>}[];
};
export function zoekPlaatsingen<T extends Pick<RecruiterRij,"naam"|"klant"|"functie"|"start">>(rows:T[], zoek:string) {
  if (!zoek.trim()) return rows;
  const normaal = (s:string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const woorden = normaal(zoek.trim()).split(/\s+/);
  return rows.filter(r=>{
    const tekst = normaal(`${r.naam} ${r.klant} ${r.functie} ${r.start}`);
    return woorden.every(w=>tekst.includes(w));
  });
}
