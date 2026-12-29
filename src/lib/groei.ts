import { round2 } from "./utils";

// Kansen & lekken: puur rekenwerk (geen database), getest in tests/groei.test.ts.

/** Onder dit deel van het verkooptarief noemen we een plaatsing "lage marge". */
export const LAGE_MARGE_PCT = 10;

export type MargePlaatsing = { naam: string; klant: string; vak: string; verkoop: number; inkoop: number };

/** QA, QC en QA/QC zijn voor vraag en aanbod hetzelfde vak; los geteld lijkt er een tekort dat er niet is. */
export const vakGroep = (label: string) => (/^(QA|QC)$/.test(label) ? "QA/QC" : label);

/** Marge als percentage van het verkooptarief; null als een van de tarieven ontbreekt (bv. in dienst). */
export function margePct(p: { verkoop: number; inkoop: number }): number | null {
  return p.verkoop > 0 && p.inkoop > 0 ? Math.round(((p.verkoop - p.inkoop) / p.verkoop) * 1000) / 10 : null;
}

/** Gemiddelde uurmarge per klant of vakgebied, hoogste eerst. Zonder compleet tarief telt een plaatsing niet mee. */
export function margePer(rijen: MargePlaatsing[], sleutel: "klant" | "vak") {
  const per = new Map<string, number[]>();
  for (const p of rijen) if (margePct(p) !== null) per.set(p[sleutel], [...(per.get(p[sleutel]) ?? []), p.verkoop - p.inkoop]);
  return [...per]
    .map(([naam, m]) => ({ naam, marge: round2(m.reduce((a, b) => a + b, 0) / m.length), aantal: m.length }))
    .sort((a, b) => b.marge - a.marge);
}

/** Open plekken tegenover beschikbare kandidaten per vakgebied, grootste tekort eerst. */
export function vraagAanbod(vraag: { vak: string; plekken: number }[], aanbod: string[]) {
  const per = new Map<string, { vak: string; plekken: number; mensen: number }>();
  const rij = (vak: string) => {
    const r = per.get(vak) ?? { vak, plekken: 0, mensen: 0 };
    per.set(vak, r);
    return r;
  };
  for (const v of vraag) rij(v.vak).plekken += v.plekken;
  for (const vak of aanbod) rij(vak).mensen += 1;
  return [...per.values()].sort((a, b) => b.plekken - b.mensen - (a.plekken - a.mensen) || a.vak.localeCompare(b.vak, "nl"));
}
