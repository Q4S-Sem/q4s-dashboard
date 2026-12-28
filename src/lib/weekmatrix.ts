// De Weekverwerker: één vakje per persoon per week. Puur; ophalen gebeurt in
// app/(app)/facturatie/weken-data.ts.

/** Vanaf deze week telt de nieuwe administratie; oudere weken alleen via het filter. */
export const EERSTE_WEEK = "2027-W01";
/** Zoveel weken staan er minstens, zolang er genoeg weken zijn. */
export const MIN_KOLOMMEN = 8;

export type CelStatus = "klaar" | "factureren" | "nakijken" | "timesheet" | "factuur" | "mist" | "vrij" | "loopt" | "nvt";

export const CEL: Record<CelStatus, { kort: string; uitleg: string }> = {
  klaar: { kort: "✓", uitleg: "verwerkt en gefactureerd" },
  factureren: { kort: "factuur maken", uitleg: "akkoord, moet nog op een verkoopfactuur" },
  nakijken: { kort: "nakijken", uitleg: "alles is binnen, nog geen akkoord" },
  timesheet: { kort: "− timesheet", uitleg: "de factuur is binnen, de timesheet ontbreekt" },
  factuur: { kort: "− factuur", uitleg: "de timesheet is binnen, zijn factuur ontbreekt" },
  mist: { kort: "mist", uitleg: "nog niets binnen" },
  vrij: { kort: "vrij", uitleg: "niet gewerkt" },
  loopt: { kort: "loopt", uitleg: "deze week loopt nog" },
  nvt: { kort: "", uitleg: "geen plaatsing in deze week" },
};

export function celStatus(x: {
  timesheet: boolean;
  factuur: boolean;
  factuurNodig: boolean;
  /** Timesheet.status; null = nog niet vastgelegd. */
  status: string | null;
  opVerkoopfactuur: boolean;
  nietGewerkt: boolean;
  loopt: boolean;
}): CelStatus {
  if (!x.timesheet && !x.factuur) return x.nietGewerkt ? "vrij" : x.loopt ? "loopt" : "mist";
  if (!x.timesheet) return "timesheet";
  // Ook ná het factureren aan de klant: een ontbrekende inkoopfactuur blijft zichtbaar.
  if (x.factuurNodig && !x.factuur) return "factuur";
  if (x.opVerkoopfactuur || x.status === "INVOICED") return "klaar";
  return x.status === "APPROVED" ? "factureren" : "nakijken";
}

export const TOON = [
  { id: "alles", label: "Iedereen", cellen: [] },
  { id: "mist", label: "Ontbreekt", cellen: ["mist", "timesheet", "factuur"] },
  { id: "nakijken", label: "Nakijken", cellen: ["nakijken"] },
  { id: "factureren", label: "Te factureren", cellen: ["factureren"] },
] as const satisfies readonly { id: string; label: string; cellen: readonly CelStatus[] }[];

const OPEN: readonly CelStatus[] = TOON.flatMap((t) => [...t.cellen]);
export const isOpen = (c: CelStatus) => OPEN.includes(c);

/**
 * De kolommen zonder weekfilter: vanaf de oudste week die nog open staat, en
 * minstens MIN_KOLOMMEN terug. Zo valt een open week nooit uit beeld.
 */
export function standaardWeken(weken: readonly string[], rijen: readonly { cellen: Record<string, CelStatus> }[]): string[] {
  const nieuw = weken.filter((w) => w >= EERSTE_WEEK);
  if (nieuw.length === 0) return weken.slice(-MIN_KOLOMMEN);
  const oudste = nieuw.findIndex((w) => rijen.some((r) => isOpen(r.cellen[w])));
  return nieuw.slice(Math.min(oudste < 0 ? nieuw.length : oudste, Math.max(0, nieuw.length - MIN_KOLOMMEN)));
}
