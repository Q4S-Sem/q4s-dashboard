import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "./db";
import { knip, schoonTekst } from "./kennis";

/** Eén document opslaan of vervangen. Een bewust verwijderd document blijft weg. */
export async function bewaarDocument(d: { pad: string; naam: string; map: string; tekst: string; gewijzigd: Date; grootte: number }): Promise<void> {
  const bestaand = await db.kennisDocument.findUnique({ where: { pad: d.pad }, select: { id: true, uitgesloten: true } });
  if (bestaand?.uitgesloten) return;
  const tekst = schoonTekst(d.tekst);
  const id = bestaand?.id ?? randomUUID();
  const velden = { naam: d.naam, map: d.map, gewijzigd: d.gewijzigd, grootte: d.grootte, tekens: tekst.length };
  await db.$transaction([
    db.kennisDocument.upsert({ where: { pad: d.pad }, create: { id, pad: d.pad, ...velden }, update: velden }),
    db.kennisStuk.deleteMany({ where: { documentId: id } }),
    // Het pad telt zwaarder mee: daarin staan de klant en de soort document.
    db.$executeRaw`
      INSERT INTO "KennisStuk" ("id", "documentId", "volgorde", "tekst", "zoek")
      SELECT gen_random_uuid()::text, ${id}, t.nr::int, t.tekst,
             setweight(to_tsvector('dutch', regexp_replace(${`${d.pad} ${d.naam}`}, '[^[:alnum:]]+', ' ', 'g')), 'A') || to_tsvector('dutch', t.tekst)
      FROM unnest(${knip(tekst)}::text[]) WITH ORDINALITY AS t(tekst, nr)`,
  ]);
}

export type Vondst = { id: string; naam: string; pad: string; map: string; gewijzigd: Date; tekst: string };

/** Het best passende stuk per document, beste eerst. `mappen` = wat deze gebruiker mag zien. */
export async function zoekKennis(vraag: string, mappen: string[], aantal = 12): Promise<Vondst[]> {
  // shortcut: zoekt op woorden (met vervoegingen), niet op betekenis; embeddings toevoegen als zoeken te vaak misgrijpt
  const rijen = await db.$queryRaw<Vondst[]>`
    WITH q AS (SELECT replace(plainto_tsquery('dutch', ${vraag})::text, '&', '|')::tsquery AS v),
    beste AS (
      SELECT DISTINCT ON (d."id") d."id", d."naam", d."pad", d."map", d."gewijzigd", s."tekst", ts_rank('{0.2, 0.2, 0.4, 0.5}', s."zoek", q.v) AS score
      FROM "KennisStuk" s JOIN "KennisDocument" d ON d."id" = s."documentId", q
      WHERE s."zoek" @@ q.v AND d."map" = ANY(${mappen}::text[]) AND NOT d."uitgesloten"
      ORDER BY d."id", score DESC
    )
    SELECT "id", "naam", "pad", "map", "gewijzigd", "tekst" FROM beste ORDER BY score DESC, "gewijzigd" DESC LIMIT ${aantal * 4}`;
  // Dezelfde offerte als pdf, Word en "kopie" telt als één bron.
  const gezien = new Set<string>();
  return rijen
    .filter((r) => {
      const kern = r.naam.toLowerCase().replace(/\.[a-z]+$/, "").replace(/ - kopie| ?\(\d+\)/g, "").trim();
      return !gezien.has(kern) && gezien.add(kern);
    })
    .slice(0, aantal);
}
