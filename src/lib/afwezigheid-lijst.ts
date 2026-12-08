// Pure logica achter het afwezigheidsoverzicht (v2): de weergaven, de
// periode-pil (nu afwezig / over n dagen) en de zoektekst. Geen database, dus
// client-importeerbaar en los te testen.

import { labelFor, LEAVE_TYPES } from "./domain";
import { type Toon } from "./lijst";

export type AfwezigRij = {
  id: string;
  naam: string;
  opmerking: string | null;
  /** VAKANTIE | ZIEK | BIJZONDER | ONBETAALD. */
  soort: string;
  /** ISO-datums; `tot` is de laatste dag (t/m). */
  van: string;
  tot: string;
  dagen: number;
};

export const WEERGAVEN = [
  { id: "alle", label: "Alle" },
  { id: "nu", label: "Nu afwezig" },
  { id: "gepland", label: "Gepland" },
  { id: "ziek", label: "Ziek" },
] as const;
export type Weergave = (typeof WEERGAVEN)[number]["id"];

/** Hele kalenderdagen tot een datum; negatief = al voorbij. */
export function dagenTot(iso: string, nu: Date = new Date()): number {
  const dagnummer = (d: Date) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000);
  return dagnummer(new Date(iso)) - dagnummer(nu);
}

/** Loopt deze afwezigheid vandaag? */
export function nuAfwezig(r: AfwezigRij, nu: Date = new Date()): boolean {
  return dagenTot(r.van, nu) <= 0 && dagenTot(r.tot, nu) >= 0;
}

export function inWeergave(r: AfwezigRij, w: Weergave, nu: Date = new Date()): boolean {
  if (w === "nu") return nuAfwezig(r, nu);
  if (w === "gepland") return dagenTot(r.van, nu) > 0;
  if (w === "ziek") return r.soort === "ZIEK";
  return true;
}

export type Pil = { label: string; toon: Toon };

/** "nu afwezig" (groen), "over 3 d" (amber) of "afgelopen" (grijs). */
export function periodePil(r: AfwezigRij, nu: Date = new Date()): Pil {
  if (nuAfwezig(r, nu)) {
    const rest = dagenTot(r.tot, nu);
    return { label: rest === 0 ? "laatste dag" : `nu afwezig · nog ${rest} d`, toon: "groen" };
  }
  const start = dagenTot(r.van, nu);
  if (start < 0) return { label: "afgelopen", toon: "grijs" };
  if (start === 1) return { label: "morgen", toon: "amber" };
  if (start <= 14) return { label: `over ${start} d`, toon: "amber" };
  return { label: `over ${Math.floor(start / 7)} weken`, toon: "grijs" };
}

/** Het soort verlof als pil: ziek valt op, de rest is rustig. */
export function soortPil(soort: string): Pil {
  const toon: Toon = soort === "ZIEK" ? "rood" : soort === "VAKANTIE" ? "groen" : "grijs";
  return { label: labelFor(LEAVE_TYPES, soort), toon };
}

/** Alles waarop de zoekbalk mag matchen, als één kleine letters-string. */
export function zoekTekst(r: AfwezigRij): string {
  return [r.naam, r.opmerking, labelFor(LEAVE_TYPES, r.soort)].filter(Boolean).join(" ").toLowerCase();
}

/** Wie nu weg is bovenaan, daarna op begindatum. */
export function standaardOrde(a: AfwezigRij, b: AfwezigRij, nu: Date = new Date()): number {
  return (
    Number(nuAfwezig(b, nu)) - Number(nuAfwezig(a, nu)) ||
    a.van.localeCompare(b.van) ||
    a.naam.localeCompare(b.naam, "nl")
  );
}

/** De cijfers boven de lijst. */
export function totalen(rijen: AfwezigRij[], nu: Date = new Date()) {
  return {
    aantal: rijen.length,
    nu: rijen.filter((r) => nuAfwezig(r, nu)).length,
    ziek: rijen.filter((r) => r.soort === "ZIEK").length,
    dagen: Math.round(rijen.reduce((s, r) => s + r.dagen, 0) * 10) / 10,
  };
}
