import {
  isDagtarief, overtimeUnit, surchargeAmount, UREN_PER_DAG,
  type SurchargeConfig, type SurchargeKind, type SurchargeUnit,
} from "./toeslag";
import { round2 } from "./utils";

// De uurtarieven op het afsprakenscherm: plaatsing → invulvelden → plaatsing. Puur.
// `configVan` levert zowel het rekenvoorbeeld als de velden die worden opgeslagen,
// dus wat je op het scherm ziet is wat de factuur rekent.

type Kant = { waarde: string; unit: SurchargeUnit };
export type ToeslagInvoer = { aan: boolean; buy: Kant; sell: Kant };
export type BedragInvoer = { aan: boolean; buy: string; sell: string };

export type AfspraakGeld = {
  eenheid: "HOUR" | "DAY";
  inkoop: string;
  verkoop: string;
  allIn: boolean;
  /** Overuren op een werkdag gaan in na zoveel uur; de eerste `stap1` uur daarvan zijn stap 1. */
  vanaf: string;
  stap1: string;
  feestdag: boolean;
  toeslagen: Record<SurchargeKind, ToeslagInvoer>;
  /** Overuren die los op de timesheet staan, met een eigen vol uurtarief. */
  overuren: BedragInvoer;
  km: BedragInvoer;
};

export const TOESLAG_SOORTEN: SurchargeKind[] = ["weekday", "weekday2", "saturday", "sunday", "shift", "offshore", "abroad"];
const VLAG = ["shift", "offshore", "abroad"] as const;
const heeftVlag = (k: SurchargeKind): k is (typeof VLAG)[number] => (VLAG as readonly string[]).includes(k);
const isStap = (k: SurchargeKind) => k === "weekday" || k === "weekday2";

const tekst = (n: number | null | undefined) => (n && n > 0 ? String(round2(n)) : "");
/** Leeg, onzin of negatief telt als 0. */
export const getal = (s: string) => Math.max(0, Number(s.replace(",", ".")) || 0);

/** Staat er een overurenstap aan? Bij een dagtarief bestaat "het 9e uur" niet. */
export const stappenAan = (g: AfspraakGeld) =>
  g.eenheid === "HOUR" && !g.allIn && (g.toeslagen.weekday.aan || g.toeslagen.weekday2.aan);

export function geldVan(p: SurchargeConfig & { allIn?: boolean }): AfspraakGeld {
  const treden = p.otFromHours != null && p.otFromHours > 0;
  const kant = (k: SurchargeKind, zijde: "Buy" | "Sell"): Kant => {
    const waarde = p[`${k}Surcharge${zijde}`] ?? 0;
    const unit = (zijde === "Sell" ? p[`${k}SurchargeSellUnit`] : undefined) ?? p[`${k}SurchargeUnit`];
    // Oude afspraak: één weekendtoeslag (%) die geldt zolang za/zo zelf op 0 staat.
    const weekend = p[`weekendSurcharge${zijde}`];
    if ((k === "saturday" || k === "sunday") && !(waarde > 0) && weekend > 0) return { waarde: tekst(weekend), unit: "PCT" };
    return { waarde: tekst(waarde), unit: unit === "FIXED" ? "FIXED" : "PCT" };
  };
  const toeslagen = Object.fromEntries(
    TOESLAG_SOORTEN.map((k): [SurchargeKind, ToeslagInvoer] => {
      const buy = kant(k, "Buy");
      const sell = kant(k, "Sell");
      const gevuld = buy.waarde !== "" || sell.waarde !== "";
      const geldt = k === "weekday2" ? treden : k === "weekday" ? treden || p.otFromHours == null : true;
      return [k, { aan: heeftVlag(k) ? Boolean(p[`${k}Enabled`]) : gevuld && geldt, buy, sell }];
    }),
  ) as Record<SurchargeKind, ToeslagInvoer>;

  // Een oud overurenpercentage wordt het volle uurtarief dat de factuur ervan maakte.
  const overuur = (rate: number, pct: number, expliciet?: number | null) =>
    pct > 0 || (expliciet ?? 0) > 0 ? tekst(overtimeUnit(isDagtarief(p) ? rate / UREN_PER_DAG : rate, pct, expliciet)) : "";
  const bedrag = (buy: string, sell: string): BedragInvoer => ({ aan: buy !== "" || sell !== "", buy, sell });

  return {
    eenheid: isDagtarief(p) ? "DAY" : "HOUR",
    inkoop: tekst(p.costRate),
    verkoop: tekst(p.chargeRate),
    allIn: p.allIn ?? false,
    vanaf: treden ? String(p.otFromHours) : "",
    stap1: String(p.ot1Hours ?? 2),
    feestdag: treden,
    toeslagen,
    overuren: bedrag(
      overuur(p.costRate, p.overtimeSurchargeBuy, p.overtimeCostRate),
      overuur(p.chargeRate, p.overtimeSurchargeSell, p.overtimeChargeRate),
    ),
    km: bedrag(tekst(p.kmRateBuy), tekst(p.kmRateSell)),
  };
}

/** In dienst: het loon loopt via de salarisadministratie, dus geen inkoop per soort uur. */
export function configVan(g: AfspraakGeld, inDienst: boolean) {
  const stappen = stappenAan(g);
  const inkoop = (s: string) => (inDienst ? 0 : getal(s));
  const c: Record<string, string | number | boolean | null> = {};
  for (const k of TOESLAG_SOORTEN) {
    const t = g.toeslagen[k];
    const aan = t.aan && !g.allIn && (!isStap(k) || stappen);
    // Offshore, ploegen en buitenland bewaren hun bedrag als ze tijdelijk uit staan.
    const bewaar = aan || (heeftVlag(k) && !g.allIn);
    c[`${k}SurchargeBuy`] = bewaar ? inkoop(t.buy.waarde) : 0;
    c[`${k}SurchargeSell`] = bewaar ? getal(t.sell.waarde) : 0;
    c[`${k}SurchargeUnit`] = t.buy.unit;
    c[`${k}SurchargeSellUnit`] = t.sell.unit;
    if (heeftVlag(k)) c[`${k}Enabled`] = aan;
  }
  const los = g.overuren.aan && !g.allIn;
  const feestdag = g.feestdag && g.eenheid === "HOUR" && !g.allIn;
  return {
    ...c,
    rateUnit: g.eenheid,
    costRate: getal(g.inkoop),
    chargeRate: getal(g.verkoop),
    allIn: g.allIn,
    // Met een vanaf-uur tellen feestdagen als zondag, ook als er geen stap aan staat.
    otFromHours: stappen ? getal(g.vanaf) || null : feestdag ? 8 : null,
    ot1Hours: getal(g.stap1),
    weekendSurchargeBuy: 0,
    weekendSurchargeSell: 0,
    overtimeSurchargeBuy: 0,
    overtimeSurchargeSell: 0,
    overtimeCostRate: los ? inkoop(g.overuren.buy) || null : null,
    overtimeChargeRate: los ? getal(g.overuren.sell) || null : null,
    kmRateBuy: g.km.aan ? inkoop(g.km.buy) : 0,
    kmRateSell: g.km.aan ? getal(g.km.sell) : 0,
  } satisfies SurchargeConfig & { allIn: boolean };
}

/** Het volle tarief van een uur mét deze toeslag, zoals het op de factuur komt. */
export const volTarief = (basis: string, k: Kant) => round2(getal(basis) + surchargeAmount(getal(basis), getal(k.waarde), k.unit));
