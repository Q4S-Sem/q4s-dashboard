// Pure logica achter de plaatsingenlijst (v2): weergaven, status-pil, het
// signaal "contract loopt af", de marges en de Excel/CSV-export. Geen database,
// dus client-importeerbaar en testbaar. Gedeelde bouwstenen staan in lijst.ts;
// de regels voor "mag actief" blijven in ontbrekende-gegevens.ts.

import { csvGetal, naarCsv as csv, type Toon } from "./lijst";
import { PLACEMENT_STATUSES, labelFor } from "./domain";
import { blokkerend } from "./ontbrekende-gegevens";
import { eindeStatus, eindeTekst, type Einde } from "./plaatsing-einde";
import { round2 } from "./utils";

export type PlaatsingLijstRij = {
  id: string;
  /** Wie er werkt + waar we zijn dossier vinden. */
  naam: string;
  consultantId: string;
  telefoon: string | null;
  email: string | null;
  dienstverband: string;
  discipline: string;
  klant: string | null;
  klantId: string | null;
  functie: string;
  werklocatie: string | null;
  /** Tarieven per uur, of per dag als `dagtarief` aan staat. */
  inkoop: number;
  verkoop: number;
  dagtarief: boolean;
  /** Expliciet overuren-tarief; null = valt terug op het normale tarief. */
  overurenInkoop: number | null;
  overurenVerkoop: number | null;
  /** De echte status en de getoonde status (ACTIVE met gaten = INCOMPLETE). */
  status: string;
  getoondeStatus: string;
  handmatigActief: boolean;
  start: string;
  eind: string | null;
  /** Wat er nog ontbreekt voordat de plaatsing actief mag. */
  ontbreekt: string[];
  urenstaten: number;
  laatsteWeek: string | null;
  toeslagen: number;
};

/** Een half ingevulde plaatsing (PlacementDraft) — eigen weergave in de lijst. */
export type ConceptRij = {
  id: string;
  naam: string;
  klant: string;
  functie: string;
  inkoop: number;
  verkoop: number;
  bijgewerkt: string;
};

export const WEERGAVEN = [
  { id: "alle", label: "Alle" },
  { id: "actief", label: "Actief" },
  { id: "aflopend", label: "Loopt af" },
  { id: "voorbereiding", label: "In voorbereiding" },
  { id: "gestopt", label: "Gestopt" },
  { id: "concepten", label: "Concepten" },
] as const;
export type Weergave = (typeof WEERGAVEN)[number]["id"];

/** De weergave uit de URL (?weergave=), met "Alle" als terugval. */
export function weergaveVan(v: string | undefined): Weergave {
  return WEERGAVEN.find((w) => w.id === v)?.id ?? "alle";
}

export function inWeergave(r: PlaatsingLijstRij, w: Weergave, nu: Date = new Date()): boolean {
  if (w === "actief") return r.getoondeStatus === "ACTIVE";
  if (w === "voorbereiding") return r.getoondeStatus === "INCOMPLETE";
  if (w === "aflopend") return looptAf(r, nu) !== null;
  if (w === "gestopt") return r.status === "ENDED" || r.status === "ARCHIVED";
  // Concepten zijn geen plaatsingen: die weergave heeft zijn eigen tabel.
  if (w === "concepten") return false;
  return true;
}

const STATUS_TOON: Record<string, Toon> = {
  ACTIVE: "groen",
  INCOMPLETE: "amber",
  ENDED: "grijs",
  ARCHIVED: "grijs",
};

export function plaatsingStatus(r: PlaatsingLijstRij): { label: string; toon: Toon } {
  return { label: labelFor(PLACEMENT_STATUSES, r.getoondeStatus), toon: STATUS_TOON[r.getoondeStatus] ?? "grijs" };
}

/** Loopt het contract af? null = geen einddatum, nog ver weg, of al gestopt. */
export function looptAf(r: PlaatsingLijstRij, nu: Date = new Date()): Einde | null {
  if (r.status === "ENDED" || r.status === "ARCHIVED" || !r.eind) return null;
  return eindeStatus(new Date(r.eind), nu);
}

/** Kort in de kolom Eind ("over 12 d"), met de volle tekst als title. */
export function eindeSignaal(
  r: PlaatsingLijstRij,
  nu: Date = new Date(),
): { label: string; titel: string; toon: Toon } | null {
  const e = looptAf(r, nu);
  if (!e) return null;
  const label = e.status === "verlopen" ? `${-e.dagen} d verlopen` : e.dagen === 0 ? "vandaag" : `over ${e.dagen} d`;
  return { label, titel: eindeTekst(e), toon: e.status === "verlopen" ? "rood" : "amber" };
}

/** Compleet, of hoeveel er nog open staat — amber zodra het factureren blokkeert. */
export function gegevensSignaal(r: PlaatsingLijstRij): { label: string; toon: Toon } {
  if (r.ontbreekt.length === 0) return { label: "Compleet", toon: "groen" };
  return { label: `${r.ontbreekt.length} open`, toon: blokkerend(r.ontbreekt).length > 0 ? "amber" : "grijs" };
}

export function marge(r: Pick<PlaatsingLijstRij, "inkoop" | "verkoop">): number {
  return round2(r.verkoop - r.inkoop);
}

/** De marge over een overuur: expliciete tarieven indien gezet, anders de normale. */
export function overurenMarge(r: PlaatsingLijstRij): number {
  return round2((r.overurenVerkoop ?? r.verkoop) - (r.overurenInkoop ?? r.inkoop));
}

/** Wijkt het overuren-tarief af? Dan tonen we die marge apart. */
export function afwijkendeOveruren(r: PlaatsingLijstRij): boolean {
  return r.overurenInkoop != null || r.overurenVerkoop != null;
}

/** "/u" of "/dag" achter een bedrag. */
export function eenheid(r: Pick<PlaatsingLijstRij, "dagtarief">): string {
  return r.dagtarief ? "/dag" : "/u";
}

/** De cijfers onder de titel van de lijst. */
export function kerncijfers(rijen: PlaatsingLijstRij[]): { mensen: number; actief: number; gemMarge: number } {
  const actief = rijen.filter((r) => r.getoondeStatus === "ACTIVE").length;
  const gemMarge = rijen.length > 0 ? round2(rijen.reduce((s, r) => s + marge(r), 0) / rijen.length) : 0;
  return { mensen: new Set(rijen.map((r) => r.consultantId)).size, actief, gemMarge };
}

/** Alles waarop de zoekbalk mag matchen, als één kleine letters-string. */
export function zoekTekst(r: PlaatsingLijstRij): string {
  return [r.naam, r.klant, r.functie, r.werklocatie].filter(Boolean).join(" ").toLowerCase();
}

/** Velden die meespelen in "hoeveel toeslagen staan er aan". */
export type ToeslagVelden = {
  weekdaySurchargeBuy: number; weekdaySurchargeSell: number;
  weekday2SurchargeBuy: number; weekday2SurchargeSell: number;
  saturdaySurchargeBuy: number; saturdaySurchargeSell: number;
  sundaySurchargeBuy: number; sundaySurchargeSell: number;
  weekendSurchargeBuy: number; weekendSurchargeSell: number;
  offshoreEnabled: boolean; offshoreSurchargeBuy: number; offshoreSurchargeSell: number;
  shiftEnabled: boolean; shiftSurchargeBuy: number; shiftSurchargeSell: number;
  abroadEnabled: boolean; abroadSurchargeBuy: number; abroadSurchargeSell: number;
  overtimeSurchargeBuy: number; overtimeSurchargeSell: number;
  kmRateBuy: number; kmRateSell: number;
};

/** Hoeveel toeslagen/vergoedingen er écht zijn ingesteld — het detail staat in
 *  het mapje Tarieven. Een toeslag met een AAN/UIT-vlag telt alleen als die aan staat. */
export function aantalToeslagen(p: ToeslagVelden): number {
  const aan = (buy: number, sell: number, enabled = true) => (enabled && (buy > 0 || sell > 0) ? 1 : 0);
  // De oude gecombineerde weekendtoeslag telt alleen zolang zaterdag/zondag leeg zijn.
  const losWeekend =
    p.saturdaySurchargeBuy > 0 || p.saturdaySurchargeSell > 0 || p.sundaySurchargeBuy > 0 || p.sundaySurchargeSell > 0;
  return (
    aan(p.weekdaySurchargeBuy, p.weekdaySurchargeSell) +
    aan(p.weekday2SurchargeBuy, p.weekday2SurchargeSell) +
    aan(p.saturdaySurchargeBuy, p.saturdaySurchargeSell) +
    aan(p.sundaySurchargeBuy, p.sundaySurchargeSell) +
    aan(p.weekendSurchargeBuy, p.weekendSurchargeSell, !losWeekend) +
    aan(p.offshoreSurchargeBuy, p.offshoreSurchargeSell, p.offshoreEnabled) +
    aan(p.shiftSurchargeBuy, p.shiftSurchargeSell, p.shiftEnabled) +
    aan(p.abroadSurchargeBuy, p.abroadSurchargeSell, p.abroadEnabled) +
    aan(p.overtimeSurchargeBuy, p.overtimeSurchargeSell) +
    aan(p.kmRateBuy, p.kmRateSell)
  );
}

/** Excel-export van de zichtbare (of geselecteerde) plaatsingen. */
export function naarCsv(rijen: PlaatsingLijstRij[]): string {
  return csv(
    [
      "Werknemer", "Klant", "Functie", "Werklocatie", "Status", "Gegevens open", "Eenheid",
      "Inkoop", "Verkoop", "Marge", "Start", "Eind", "Urenstaten",
    ],
    rijen.map((r) => [
      r.naam,
      r.klant,
      r.functie,
      r.werklocatie,
      plaatsingStatus(r).label,
      r.ontbreekt.join(", "),
      r.dagtarief ? "per dag" : "per uur",
      csvGetal(r.inkoop),
      csvGetal(r.verkoop),
      csvGetal(marge(r)),
      r.start.slice(0, 10),
      r.eind?.slice(0, 10) ?? "",
      r.urenstaten,
    ]),
  );
}
