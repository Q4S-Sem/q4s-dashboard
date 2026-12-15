/**
 * EIGEN MAPPEN OP "CV OPMAAK" — zelf een map maken en er CV's in slepen.
 *
 * WAAROM IN DE BROWSER EN NIET IN DE DATABASE. Model `CvProfile` (zie
 * prisma/schema.prisma) heeft geen map- of statusveld, en een schemawijziging
 * hoort niet bij deze knop. De indeling staat daarom in `localStorage`: per
 * browser én per ingelogde gebruiker (zie {@link cvMappenSleutel}), zodat twee
 * accounts op dezelfde computer niet in elkaars mappen kijken.
 *
 * WAT DAT BETEKENT, EN WAT DE PAGINA ER OOK BIJ ZEGT: een eigen map is van jou
 * en van deze computer. Hij gaat niet mee naar een andere computer, een collega
 * ziet hem niet, en er wordt niets over verstuurd of opgeslagen op de server.
 * De mappen "Vakgebied", "Bijgewerkt" en "Bijzonder" blijven ernaast staan: die
 * worden uit de gegevens zelf afgeleid (zie `cvMappen` in cv-layout.ts).
 *
 * `localStorage` is onbetrouwbare invoer — je kunt er zelf in typen en een oude
 * versie van de app kan er iets anders in hebben gezet. {@link leesEigenMappen}
 * leest daarom defensief: alles wat niet klopt wordt weggelaten in plaats van
 * dat de pagina erop stukloopt.
 *
 * Pure functies (één object in, één nieuw object uit), net als cv-layout.ts:
 * de pagina houdt ze in React-state en schrijft ze na elke wijziging weg.
 */

export type EigenMap = {
  id: string;
  naam: string;
};

export type EigenMappen = {
  mappen: EigenMap[];
  /** CV-id → map-id. Een CV zit in hoogstens één eigen map. */
  plaatsing: Record<string, string>;
};

export const LEGE_EIGEN_MAPPEN: EigenMappen = { mappen: [], plaatsing: {} };

/** Grenzen; genoeg voor een werkweek, en klein genoeg voor `localStorage`. */
export const EIGEN_MAP = {
  maxMappen: 40,
  maxNaam: 40,
  /** Meer plaatsingen dan dit bewaren we niet — de oudste vallen eruit. */
  maxPlaatsingen: 2000,
} as const;

/** Map-ids in de mappenboom krijgen dit voorvoegsel, naast `vak:` en `maand:`. */
export const EIGEN_MAP_PREFIX = "eigen:";

export function eigenMapId(id: string): string {
  return `${EIGEN_MAP_PREFIX}${id}`;
}

/** Is dit een eigen map (en zo ja, welke)? Anders null. */
export function eigenMapVan(mapId: string): string | null {
  return mapId.startsWith(EIGEN_MAP_PREFIX) ? mapId.slice(EIGEN_MAP_PREFIX.length) : null;
}

/**
 * De `localStorage`-sleutel. De gebruiker-id gaat erin, zodat een collega die op
 * dezelfde computer inlogt zijn eigen indeling ziet. Staat inloggen uit (de open
 * dev-modus, zie `authRequired()`), dan is er één gedeelde sleutel — die browser
 * hééft dan maar één gebruiker.
 */
export function cvMappenSleutel(gebruikerId: string | null | undefined): string {
  const id = (gebruikerId ?? "").replace(/[^\w-]/g, "");
  return `q4s-cv-mappen-${id || "lokaal"}`;
}

/** Eén naam opschonen: spaties weg, één regel, afgekapt op de maximumlengte. */
function schoonNaam(naam: string): string {
  return naam.replace(/\s+/g, " ").trim().slice(0, EIGEN_MAP.maxNaam);
}

/** Een id dat veilig in een map-id en een React-key past. */
function nieuwId(bestaand: readonly EigenMap[]): string {
  let n = bestaand.length + 1;
  const ids = new Set(bestaand.map((m) => m.id));
  // Geen crypto nodig: de lijst is van één gebruiker en hooguit `maxMappen` lang.
  while (ids.has(`m${n}`)) n += 1;
  return `m${n}`;
}

/**
 * Lees de opgeslagen indeling terug. Alles wat niet klopt (geen object, een
 * map zonder naam, een plaatsing naar een map die niet meer bestaat) valt weg.
 */
export function leesEigenMappen(raw: string | null | undefined): EigenMappen {
  if (!raw) return LEGE_EIGEN_MAPPEN;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return LEGE_EIGEN_MAPPEN;
  }
  if (!parsed || typeof parsed !== "object") return LEGE_EIGEN_MAPPEN;
  const bron = parsed as { mappen?: unknown; plaatsing?: unknown };

  const mappen: EigenMap[] = [];
  if (Array.isArray(bron.mappen)) {
    for (const m of bron.mappen) {
      if (!m || typeof m !== "object") continue;
      const { id, naam } = m as { id?: unknown; naam?: unknown };
      if (typeof id !== "string" || typeof naam !== "string") continue;
      const schoon = schoonNaam(naam);
      if (!id.trim() || !schoon) continue;
      if (mappen.some((x) => x.id === id)) continue;
      mappen.push({ id, naam: schoon });
      if (mappen.length >= EIGEN_MAP.maxMappen) break;
    }
  }

  const plaatsing: Record<string, string> = {};
  if (bron.plaatsing && typeof bron.plaatsing === "object") {
    let n = 0;
    for (const [cvId, mapId] of Object.entries(bron.plaatsing as Record<string, unknown>)) {
      if (typeof mapId !== "string" || !cvId) continue;
      // Een plaatsing naar een map die niet (meer) bestaat is geen plaatsing.
      if (!mappen.some((m) => m.id === mapId)) continue;
      plaatsing[cvId] = mapId;
      if (++n >= EIGEN_MAP.maxPlaatsingen) break;
    }
  }

  return { mappen, plaatsing };
}

/** Voor het wegschrijven; `leesEigenMappen` leest dit weer terug. */
export function schrijfEigenMappen(st: EigenMappen): string {
  return JSON.stringify(st);
}

/**
 * Een map erbij. Een lege of dubbele naam (hoofdletters maken niet uit) levert
 * geen nieuwe map op — dan zijn er twee mappen "Shortlist" en weet niemand meer
 * welke de zijne is.
 */
export function maakMap(st: EigenMappen, naam: string): EigenMappen {
  const schoon = schoonNaam(naam);
  if (!schoon || st.mappen.length >= EIGEN_MAP.maxMappen) return st;
  if (st.mappen.some((m) => m.naam.toLowerCase() === schoon.toLowerCase())) return st;
  return { ...st, mappen: [...st.mappen, { id: nieuwId(st.mappen), naam: schoon }] };
}

/** Een map hernoemen; dezelfde regels als bij het aanmaken. */
export function hernoemMap(st: EigenMappen, id: string, naam: string): EigenMappen {
  const schoon = schoonNaam(naam);
  if (!schoon || !st.mappen.some((m) => m.id === id)) return st;
  if (st.mappen.some((m) => m.id !== id && m.naam.toLowerCase() === schoon.toLowerCase())) return st;
  return { ...st, mappen: st.mappen.map((m) => (m.id === id ? { ...m, naam: schoon } : m)) };
}

/**
 * Een map weghalen. De CV's erin gaan NIET weg — ze staan daarna gewoon weer
 * alleen in de afgeleide mappen. Een eigen map is een indeling, geen bewaarplek.
 */
export function verwijderMap(st: EigenMappen, id: string): EigenMappen {
  if (!st.mappen.some((m) => m.id === id)) return st;
  const plaatsing: Record<string, string> = {};
  for (const [cvId, mapId] of Object.entries(st.plaatsing)) {
    if (mapId !== id) plaatsing[cvId] = mapId;
  }
  return { mappen: st.mappen.filter((m) => m.id !== id), plaatsing };
}

/**
 * Een CV in een eigen map zetten, of eruit halen (`mapId = null`). Verplaatsen
 * is dus hetzelfde als opnieuw plaatsen: één CV zit in hoogstens één map.
 */
export function verplaatsCv(st: EigenMappen, cvId: string, mapId: string | null): EigenMappen {
  if (!cvId) return st;
  if (mapId === null) {
    if (!(cvId in st.plaatsing)) return st;
    const plaatsing = { ...st.plaatsing };
    delete plaatsing[cvId];
    return { ...st, plaatsing };
  }
  if (!st.mappen.some((m) => m.id === mapId)) return st;
  if (st.plaatsing[cvId] === mapId) return st;
  return { ...st, plaatsing: { ...st.plaatsing, [cvId]: mapId } };
}

/** In welke eigen map zit dit CV? Null = in geen enkele. */
export function mapVanCv(st: EigenMappen, cvId: string): string | null {
  return st.plaatsing[cvId] ?? null;
}

/** De naam van een eigen map, of null als hij niet (meer) bestaat. */
export function mapNaam(st: EigenMappen, mapId: string | null): string | null {
  if (!mapId) return null;
  return st.mappen.find((m) => m.id === mapId)?.naam ?? null;
}

/**
 * Hoort dit CV in deze map? Alleen voor eigen mappen — de afgeleide mappen
 * beantwoordt `inMap` in cv-layout.ts, dat niets van deze indeling hoeft te weten.
 */
export function inEigenMap(st: EigenMappen, cvId: string, mapId: string): boolean {
  const map = eigenMapVan(mapId);
  return map !== null && st.plaatsing[cvId] === map;
}

/**
 * Opruimen: plaatsingen van CV's die niet meer bestaan (verwijderd in de app)
 * vallen weg. Wordt bij het inlezen één keer over de echte lijst gehaald, zodat
 * een verwijderd CV geen map blijft vullen.
 */
export function zonderVerdwenenCvs(st: EigenMappen, bestaandeIds: readonly string[]): EigenMappen {
  const bestaat = new Set(bestaandeIds);
  const plaatsing: Record<string, string> = {};
  let gewijzigd = false;
  for (const [cvId, mapId] of Object.entries(st.plaatsing)) {
    if (bestaat.has(cvId)) plaatsing[cvId] = mapId;
    else gewijzigd = true;
  }
  return gewijzigd ? { ...st, plaatsing } : st;
}

/** Hoeveel CV's er in een eigen map zitten — de mappenboom toont dat. */
export function mapAantal(st: EigenMappen, mapId: string, cvIds: readonly string[]): number {
  return cvIds.filter((id) => st.plaatsing[id] === mapId).length;
}
