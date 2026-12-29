import type { SurchargeConfig } from "./toeslag";
import { dubbeleTarieven, geldVan, TOESLAG_SOORTEN } from "./afspraak-geld";
import { blokkerend, ontbrekendVoorActief, type WerknemerGegevens } from "./ontbrekende-gegevens";
import { round2 } from "./utils";

// De afspraken per persoon: wie het zijn, wat er is afgesproken en of er mee
// gefactureerd kan worden. Puur; ophalen gebeurt in app/(app)/facturatie/afspraken/data.ts.

/** ZZP'er, iemand via een detacheringsbureau, of eigen personeel in loondienst. */
export type AfspraakSoort = "zzp" | "bureau" | "eigen";

export const SOORT_LABEL: Record<AfspraakSoort, string> = {
  zzp: "ZZP",
  bureau: "Via bureau",
  eigen: "Eigen personeel",
};

/** Consultant.employmentType → de soort afspraak. Onbekend = ZZP (de regel). */
export function afspraakSoort(employmentType: string | null | undefined): AfspraakSoort {
  const t = (employmentType ?? "").trim().toUpperCase();
  if (t === "LOONDIENST") return "eigen";
  if (t === "UITZEND") return "bureau";
  return "zzp";
}

/** Eén regel op /facturatie/afspraken. */
export type AfspraakPersoon = {
  /** De plaatsing: daar hangen de afspraken aan. */
  id: string;
  naam: string;
  functie: string;
  klantNaam: string | null;
  soort: AfspraakSoort;
  costRate: number;
  chargeRate: number;
  rateUnit: string | null;
  /** Wat er naast het gewone uur is afgesproken, in woorden ("Overuren, zaterdag, km"). */
  extra: string;
  /** Binnen hoeveel dagen wij hem betalen; null = hij stuurt geen factuur. */
  betaaltermijn: number | null;
  /** Hoe vaak de klant een factuur krijgt ("Elke week", "Elke maand"). */
  ritme: string;
  /** Staat hij aan in de facturatie? Volgt uit de laatste werkdag. */
  aan: boolean;
  startDate: string;
  endDate: string | null;
} & AfspraakStand;

export type AfspraakStand = {
  /** Zonder deze gegevens houdt de Weekverwerker de week tegen. */
  blokkeert: string[];
  /** Nog aan te vullen of na te kijken; factureren kan al wel. */
  letOp: string[];
};

/** Dezelfde regel als de weekcontrole, zodat "compleet" hier ook echt factureerbaar is. */
export function afspraakStand(
  p: SurchargeConfig & { heeftKlant: boolean },
  c: WerknemerGegevens,
): AfspraakStand {
  const alles = ontbrekendVoorActief(p, c);
  const blokkeert = [...blokkerend(alles), ...dubbeleTarieven(p)];
  const letOp = alles.filter((x) => !blokkeert.includes(x));
  if (p.costRate > 0 && p.chargeRate > 0 && p.chargeRate < p.costRate) letOp.push("Verkoop lager dan inkoop");
  return { blokkeert, letOp };
}

const EXTRA_NAAM: Record<string, string> = {
  weekday: "overuren", weekday2: "overuren", saturday: "zaterdag", sunday: "zondag",
  shift: "ploegendienst", offshore: "offshore", abroad: "buitenland",
};

export function extraAfspraken(p: SurchargeConfig & { allIn?: boolean }): string {
  const g = geldVan(p);
  const namen = g.allIn ? ["all-in"] : TOESLAG_SOORTEN.filter((k) => g.toeslagen[k].aan).map((k) => EXTRA_NAAM[k]);
  if (g.overuren.aan && !g.allIn) namen.push("overuren");
  if (g.km.aan) namen.push("km");
  const tekst = [...new Set(namen)].join(", ");
  return tekst.charAt(0).toUpperCase() + tekst.slice(1);
}

export const AFSPRAAK_WEERGAVEN = [
  { id: "alle", label: "Alle" },
  { id: "blokkeert", label: "Kan niet factureren" },
  { id: "aanvullen", label: "Nog aanvullen" },
  { id: "compleet", label: "Compleet" },
  { id: "uit", label: "Uitgeschakeld" },
] as const;
export type AfspraakWeergave = (typeof AFSPRAAK_WEERGAVEN)[number]["id"];

export function inAfspraakWeergave(r: AfspraakStand & { aan: boolean }, w: AfspraakWeergave): boolean {
  if (w === "alle") return true;
  if (w === "uit") return !r.aan;
  const stand = r.blokkeert.length > 0 ? "blokkeert" : r.letOp.length > 0 ? "aanvullen" : "compleet";
  return stand === w;
}

/** De marge per uur (of per dag) van deze afspraak. */
export function afspraakMarge(r: Pick<AfspraakPersoon, "costRate" | "chargeRate">): number {
  return round2(r.chargeRate - r.costRate);
}
