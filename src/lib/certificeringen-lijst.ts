// Pure logica achter de certificeringenlijst (v2): de weergaven, de vervalpil,
// de korte chips per certificaatsoort en de sortering. Geen database, dus
// client-importeerbaar en los te testen. De 60-dagengrens komt uit
// `certStatus` (src/lib/evaluaties.ts), zodat er één waarheid blijft.

import { certStatus, type CertStatus } from "./evaluaties";
import { type Toon } from "./lijst";

/** Eén certificaat in de map van een persoon. Datums als ISO-string, zodat een
 *  rij zo de client in kan. */
export type CertificaatRij = {
  id: string;
  naam: string;
  nummer: string | null;
  uitgever: string | null;
  /** Vervaldatum, of null als het certificaat geen einddatum heeft. */
  vervalt: string | null;
  afgegeven: string | null;
  /** Wanneer we hierover voor het laatst een herinnering stuurden. */
  herinnerd: string | null;
  /** Hangt er een scan/PDF aan? */
  bestand: boolean;
  toegevoegd: string;
};

/** Eén map: alle certificaten van één persoon. */
export type CertMapRij = {
  id: string;
  naam: string;
  /** Discipline (gedetacheerd) of functietitel (eigen medewerker). */
  functie: string | null;
  /** Waar de map opengaat: de certificatenmap of het personeelsdossier. */
  href: string;
  /** Eigen loondienst: de diploma's staan in het personeelsdossier. */
  eigen: boolean;
  email: string | null;
  telefoon: string | null;
  certificaten: CertificaatRij[];
  /** Laatst toegevoegde of herinnerde certificaat — ISO, of null. */
  laatsteWijziging: string | null;
};

export const WEERGAVEN = [
  { id: "alle", label: "Alle" },
  { id: "binnenkort", label: "Verloopt binnenkort" },
  { id: "verlopen", label: "Verlopen" },
  { id: "zonder", label: "Zonder certificaten" },
] as const;
export type Weergave = (typeof WEERGAVEN)[number]["id"];

const TOON: Record<CertStatus, Toon> = { valid: "groen", expiring: "amber", expired: "rood", none: "grijs" };

/** Status van één vervaldatum, met dezelfde 60-dagengrens als de rest van de app. */
export function statusVan(vervalt: string | null, nu: Date = new Date()): CertStatus {
  return certStatus(vervalt ? new Date(vervalt) : null, nu);
}

/** Hele kalenderdagen tot een vervaldatum; negatief = al voorbij. In lokale
 *  dagen gerekend, zodat "morgen" ook om 23:00 nog morgen is. */
export function dagenTot(vervalt: string, nu: Date = new Date()): number {
  const dagnummer = (d: Date) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000);
  return dagnummer(new Date(vervalt)) - dagnummer(nu);
}

export type Verval = { label: string; toon: Toon };

/** De vervalpil: "over 12 d" (amber binnen 60 dagen), "7 d verlopen" (rood),
 *  en verder weg groen in maanden of jaren. */
export function vervalPil(vervalt: string | null, nu: Date = new Date()): Verval {
  if (!vervalt) return { label: "Geen einddatum", toon: "grijs" };
  const toon = TOON[statusVan(vervalt, nu)];
  const dagen = dagenTot(vervalt, nu);
  if (dagen < 0) return { label: `${-dagen} d verlopen`, toon };
  // Vandaag: de toon volgt `certStatus`, dus om middernacht springt die op rood.
  if (dagen === 0) return { label: "vervalt vandaag", toon };
  if (dagen <= 60) return { label: `over ${dagen} d`, toon };
  if (dagen < 365) return { label: `over ${Math.round(dagen / 30.4)} mnd`, toon };
  return { label: `over ${Math.floor(dagen / 365)} jaar`, toon };
}

/** Hoeveel certificaten geldig / bijna verlopen / verlopen / zonder einddatum zijn. */
export function telling(r: CertMapRij, nu: Date = new Date()) {
  const sts = r.certificaten.map((c) => statusVan(c.vervalt, nu));
  return {
    totaal: sts.length,
    geldig: sts.filter((s) => s === "valid").length,
    binnenkort: sts.filter((s) => s === "expiring").length,
    verlopen: sts.filter((s) => s === "expired").length,
    zonderDatum: sts.filter((s) => s === "none").length,
  };
}

/** De eerstvolgende vervaldatum (en dus het meest urgente certificaat), of null. */
export function eerstvolgende(r: CertMapRij): string | null {
  return r.certificaten
    .map((c) => c.vervalt)
    .filter((v): v is string => Boolean(v))
    .sort()[0] ?? null;
}

/** De pil in de lijstkolom: leeg dossier en "alles zonder einddatum" zijn grijs. */
export function vervalKolom(r: CertMapRij, nu: Date = new Date()): Verval {
  if (r.certificaten.length === 0) return { label: "Geen certificaten", toon: "grijs" };
  return vervalPil(eerstvolgende(r), nu);
}

/** Korte chipnaam van een certificaat: zonder toelichting achter een streepje
 *  of haakje, en niet langer dan 18 tekens. */
export function kortNaam(naam: string): string {
  const kern = naam.split(/\s[-–—(]|\(/)[0].trim() || naam.trim();
  if (kern.length <= 18) return kern;
  const afgekapt = kern.slice(0, 18);
  const ruimte = afgekapt.lastIndexOf(" ");
  return `${(ruimte > 9 ? afgekapt.slice(0, ruimte) : afgekapt).trimEnd()}…`;
}

/** De soorten als chips: de eerste `max` unieke namen + hoeveel er nog volgen. */
export function soorten(r: CertMapRij, max = 3): { chips: string[]; rest: number } {
  const unieke = [...new Set(r.certificaten.map((c) => kortNaam(c.naam)))];
  return { chips: unieke.slice(0, max), rest: Math.max(0, unieke.length - max) };
}

export function inWeergave(r: CertMapRij, w: Weergave, nu: Date = new Date()): boolean {
  const t = telling(r, nu);
  if (w === "binnenkort") return t.binnenkort > 0;
  if (w === "verlopen") return t.verlopen > 0;
  if (w === "zonder") return t.totaal === 0;
  return true;
}

/** Alles waarop de zoekbalk mag matchen, als één kleine letters-string. */
export function zoekTekst(r: CertMapRij): string {
  return [r.naam, r.functie, r.email, ...r.certificaten.flatMap((c) => [c.naam, c.nummer, c.uitgever])]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** Sorteerwaarde van de vervalkolom: het meest urgente eerst, "geen datum" onderaan. */
export function vervalRang(r: CertMapRij, nu: Date = new Date()): number {
  const eerst = eerstvolgende(r);
  return eerst ? dagenTot(eerst, nu) : Number.MAX_SAFE_INTEGER;
}

/** De totalen boven de lijst: certificaten over álle mappen heen. */
export function totalen(rijen: CertMapRij[], nu: Date = new Date()) {
  return rijen.reduce(
    (s, r) => {
      const t = telling(r, nu);
      return {
        totaal: s.totaal + t.totaal,
        binnenkort: s.binnenkort + t.binnenkort,
        verlopen: s.verlopen + t.verlopen,
      };
    },
    { totaal: 0, binnenkort: 0, verlopen: 0 },
  );
}
