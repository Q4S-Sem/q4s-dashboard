// Pure logica achter de medewerkerslijst (v2): weergaven, status-pil, het
// documentsignaal en de Excel/CSV-export. Geen database, dus client-importeerbaar
// en testbaar. Gedeelde bouwstenen (`sinds`, CSV-opmaak) staan in src/lib/lijst.ts.

import { csvGetal, naarCsv as csv, type Toon } from "./lijst";
import { EMPLOYEE_DEPARTMENTS, EMPLOYEE_EMPLOYMENT_TYPES, labelFor } from "./domain";

export type MedewerkerLijstRij = {
  id: string;
  naam: string;
  jobTitle: string | null;
  department: string;
  employmentType: string;
  email: string | null;
  phone: string | null;
  actief: boolean;
  /** ISO-datums van het dienstverband. */
  inDienst: string | null;
  uitDienst: string | null;
  urenPerWeek: number;
  /** Lopende detacheringen (plaatsing met status ACTIVE), nieuwste eerst. */
  lopend: { id: string; klant: string | null; functie: string; sinds: string }[];
  /** Alle detacheringen ooit — ook beëindigde. */
  detacheringen: number;
  /** Het documentdossier: certificaten met vervaldatum + totaal aantal stukken. */
  docs: { totaal: number; geldig: number; bijna: number; verlopen: number };
  vakantieTaken: number;
  vakantieRecht: number;
  bonusJaar: number;
  /** Eindejaarsbeoordeling in procenten (null = nog niet beoordeeld). */
  beoordeling: number | null;
  /** Laatste notitie, urenstaat of document — ISO-datum. */
  laatsteActiviteit: string | null;
};

export const WEERGAVEN = [
  { id: "alle", label: "Alle" },
  { id: "werk", label: "Aan het werk" },
  { id: "beschikbaar", label: "Beschikbaar" },
  { id: "documenten", label: "Documenten" },
  { id: "uit", label: "Uit dienst" },
] as const;
export type Weergave = (typeof WEERGAVEN)[number]["id"];

export function inWeergave(r: MedewerkerLijstRij, w: Weergave): boolean {
  if (w === "werk") return r.actief && r.lopend.length > 0;
  if (w === "beschikbaar") return r.actief && r.lopend.length === 0;
  if (w === "documenten") return r.docs.verlopen > 0 || r.docs.bijna > 0;
  if (w === "uit") return !r.actief;
  return true;
}

/** Uit dienst · gedetacheerd bij een klant · intern in dienst. */
export function medewerkerStatus(r: MedewerkerLijstRij): { label: string; toon: Toon } {
  if (!r.actief) return { label: "Uit dienst", toon: "grijs" };
  if (r.lopend.length > 0) {
    return { label: r.lopend.length === 1 ? "Gedetacheerd" : `${r.lopend.length}× gedetacheerd`, toon: "groen" };
  }
  return { label: "In dienst", toon: "grijs" };
}

/** Certificaten en documenten in één signaal; verlopen weegt het zwaarst. */
export function docSignaal(d: MedewerkerLijstRij["docs"]): { label: string; toon: Toon } {
  if (d.verlopen > 0) return { label: `${d.verlopen} verlopen`, toon: "rood" };
  if (d.bijna > 0) return { label: `${d.bijna} verloopt`, toon: "amber" };
  if (d.geldig > 0) return { label: `${d.geldig} geldig`, toon: "groen" };
  return { label: d.totaal > 0 ? `${d.totaal} ${d.totaal === 1 ? "stuk" : "stuks"}` : "Geen", toon: "grijs" };
}

/** Opgenomen vakantie als percentage van het recht — voor het balkje in de lijst. */
export function vakantiePct(r: MedewerkerLijstRij): number {
  return r.vakantieRecht > 0 ? Math.min(100, (r.vakantieTaken / r.vakantieRecht) * 100) : 0;
}

/** Waar iemand nu zit: één klantnaam, of de eerste met "+n" erachter. */
export function huidigeKlant(r: MedewerkerLijstRij): string | null {
  const namen = [...new Set(r.lopend.map((p) => p.klant).filter((n): n is string => Boolean(n)))];
  if (namen.length === 0) return null;
  return namen.length === 1 ? namen[0] : `${namen[0]} +${namen.length - 1}`;
}

/** Alles waarop de zoekbalk mag matchen, als één kleine letters-string. */
export function zoekTekst(r: MedewerkerLijstRij): string {
  return [
    r.naam, r.jobTitle, r.email,
    labelFor(EMPLOYEE_DEPARTMENTS, r.department),
    labelFor(EMPLOYEE_EMPLOYMENT_TYPES, r.employmentType),
    ...r.lopend.map((p) => `${p.klant ?? ""} ${p.functie}`),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** Excel-export van de zichtbare (of geselecteerde) medewerkers. */
export function naarCsv(rijen: MedewerkerLijstRij[], jaar: number): string {
  return csv(
    [
      "Naam", "Functie", "Afdeling", "Dienstverband", "Status", "Huidige klant", "E-mail", "Telefoon",
      `Vakantie opgenomen ${jaar}`, "Vakantierecht", `Bonus ${jaar}`, `Beoordeling ${jaar}`, "Documenten verlopen",
    ],
    rijen.map((r) => [
      r.naam,
      r.jobTitle,
      labelFor(EMPLOYEE_DEPARTMENTS, r.department),
      labelFor(EMPLOYEE_EMPLOYMENT_TYPES, r.employmentType),
      medewerkerStatus(r).label,
      huidigeKlant(r),
      r.email,
      r.phone,
      csvGetal(r.vakantieTaken),
      csvGetal(r.vakantieRecht),
      csvGetal(r.bonusJaar),
      r.beoordeling === null ? "" : `${Math.round(r.beoordeling)}%`,
      r.docs.verlopen,
    ]),
  );
}
