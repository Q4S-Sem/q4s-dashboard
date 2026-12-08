// Pure logica achter de takenlijst (v2): de weergaven, de deadline-pil
// (Vandaag/Morgen/te laat/Voltooid) en de prioriteitspil. Geen database, dus
// client-importeerbaar en los te testen.

import { labelFor, TASK_PRIORITIES } from "./domain";
import { type Toon } from "./lijst";

export type TaakRij = {
  id: string;
  titel: string;
  klaar: boolean;
  /** Deadline als ISO-datum, of null. */
  deadline: string | null;
  afgerondOp: string | null;
  /** LOW | MEDIUM | HIGH. */
  prioriteit: string;
  toegewezenId: string | null;
  toegewezen: string | null;
  aangemaakt: string;
};

export const WEERGAVEN = [
  { id: "open", label: "Open" },
  { id: "vandaag", label: "Vandaag" },
  { id: "telaat", label: "Te laat" },
  { id: "klaar", label: "Afgerond" },
  { id: "alle", label: "Alle" },
] as const;
export type Weergave = (typeof WEERGAVEN)[number]["id"];

/** Hele kalenderdagen tot een datum; negatief = al voorbij. */
export function dagenTot(iso: string, nu: Date = new Date()): number {
  const dagnummer = (d: Date) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000);
  return dagnummer(new Date(iso)) - dagnummer(nu);
}

/** Open taak met een deadline die al voorbij is. */
export function teLaat(r: TaakRij, nu: Date = new Date()): boolean {
  return !r.klaar && r.deadline !== null && dagenTot(r.deadline, nu) < 0;
}

export function inWeergave(r: TaakRij, w: Weergave, nu: Date = new Date()): boolean {
  if (w === "open") return !r.klaar;
  if (w === "klaar") return r.klaar;
  if (w === "vandaag") return !r.klaar && r.deadline !== null && dagenTot(r.deadline, nu) === 0;
  if (w === "telaat") return teLaat(r, nu);
  return true;
}

export type Pil = { label: string; toon: Toon };

/**
 * De deadline in woorden: "Vandaag", "Morgen", de datum, of hoe lang het al te
 * laat is. Een afgeronde taak laat zien wanneer hij klaar was.
 */
export function deadlinePil(r: TaakRij, nu: Date = new Date()): Pil {
  if (r.klaar) return { label: "Voltooid", toon: "grijs" };
  if (!r.deadline) return { label: "Geen datum", toon: "grijs" };
  const dagen = dagenTot(r.deadline, nu);
  if (dagen < 0) return { label: dagen === -1 ? "1 d te laat" : `${-dagen} d te laat`, toon: "rood" };
  if (dagen === 0) return { label: "Vandaag", toon: "amber" };
  if (dagen === 1) return { label: "Morgen", toon: "amber" };
  if (dagen <= 7) return { label: `over ${dagen} d`, toon: "groen" };
  return { label: `over ${Math.floor(dagen / 7)} ${dagen < 14 ? "week" : "weken"}`, toon: "groen" };
}

/** De prioriteit als pil; alleen "Hoog" valt op. */
export function prioriteitPil(prioriteit: string): Pil {
  const toon: Toon = prioriteit === "HIGH" ? "rood" : prioriteit === "LOW" ? "grijs" : "amber";
  return { label: labelFor(TASK_PRIORITIES, prioriteit), toon };
}

/** Alles waarop de zoekbalk mag matchen, als één kleine letters-string. */
export function zoekTekst(r: TaakRij): string {
  return [r.titel, r.toegewezen, labelFor(TASK_PRIORITIES, r.prioriteit)]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** Sorteerwaarde van de deadline: wat het eerst moet bovenaan, zonder datum onderaan. */
export function deadlineRang(r: TaakRij, nu: Date = new Date()): number {
  return r.deadline ? dagenTot(r.deadline, nu) : Number.MAX_SAFE_INTEGER;
}

/** Hoe hoog de prioriteit weegt bij sorteren (klein = belangrijker). */
export function prioriteitRang(r: TaakRij): number {
  return { HIGH: 0, MEDIUM: 1, LOW: 2 }[r.prioriteit] ?? 3;
}

/** De standaardvolgorde: openstaand eerst, dan wat het eerst moet. */
export function standaardOrde(a: TaakRij, b: TaakRij, nu: Date = new Date()): number {
  return (
    Number(a.klaar) - Number(b.klaar) ||
    deadlineRang(a, nu) - deadlineRang(b, nu) ||
    prioriteitRang(a) - prioriteitRang(b) ||
    a.titel.localeCompare(b.titel, "nl")
  );
}

/** De cijfers boven de lijst. */
export function totalen(rijen: TaakRij[], nu: Date = new Date()) {
  return {
    open: rijen.filter((r) => !r.klaar).length,
    vandaag: rijen.filter((r) => inWeergave(r, "vandaag", nu)).length,
    telaat: rijen.filter((r) => teLaat(r, nu)).length,
    klaar: rijen.filter((r) => r.klaar).length,
  };
}
