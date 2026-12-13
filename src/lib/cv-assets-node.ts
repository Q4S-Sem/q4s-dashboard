import fs from "node:fs";
import path from "node:path";
import { getCvLogoFile } from "./branding";
import { CV_ASSET_PADEN, type CvPdfAssets } from "./cv-assets";

/**
 * De lettertypen en het logo van schijf, voor de PDF-routes op de server.
 *
 * De browserkant van hetzelfde verhaal staat in `cv-pdf-browser.ts` (fetch).
 * Bewust GEEN `import "server-only"`: de tests (`tests/cv-*.test.ts`) en
 * `tmp/cv-preview.mjs` draaien in kaal Node en moeten hier wél bij kunnen. De
 * `node:fs`-import houdt hem vanzelf uit elke clientbundel.
 */

let gelezen: CvPdfAssets | null = null;

function lees(relatief: string): Uint8Array | null {
  try {
    return new Uint8Array(fs.readFileSync(path.join(process.cwd(), "public", ...relatief.split("/"))));
  } catch {
    return null;
  }
}

/**
 * Eenmalig inlezen en onthouden: de drie Inter-bestanden zijn samen ~1,2 MB en
 * veranderen niet terwijl de server draait, dus ze bij élke PDF-download
 * opnieuw van schijf halen is pure verspilling.
 *
 * Ontbreekt er een bestand, dan is dat geen fout: `renderCvPdf` valt terug op
 * Helvetica en een tekst-wordmark. Liever een lelijk CV dan geen CV.
 */
export function leesCvAssets(): CvPdfAssets {
  if (gelezen) return gelezen;
  const p = CV_ASSET_PADEN.fonts;
  const regular = lees(p.regular);
  const semibold = lees(p.semibold);
  const bold = lees(p.bold);
  const logo = getCvLogoFile(false);
  gelezen = {
    fonts: regular && semibold && bold ? { regular, semibold, bold } : null,
    logo: logo ? { bytes: new Uint8Array(logo.bytes), ext: logo.ext } : null,
  };
  return gelezen;
}
