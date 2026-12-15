import fs from "node:fs";
import path from "node:path";
import { getCvLogoFile } from "./branding";
import { CV_ASSET_PADEN, type CvPdfAssets } from "./cv-assets";
import { leesHuisstijlFonts } from "./cv-systeemfonts";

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
 * Eenmalig inlezen en onthouden: de lettertypen zijn samen ruim een megabyte en
 * veranderen niet terwijl de server draait, dus ze bij élke PDF-download
 * opnieuw van schijf halen is pure verspilling.
 *
 * EERST DE HUISSTIJL, DAN INTER. Staan Bahnschrift en Segoe UI op deze machine
 * (Windows), dan is dat het CV zoals de eigenaar het op 2026-12-13 goedkeurde.
 * Staan ze er niet (Vercel, Linux), dan rolt het CV in Inter uit `public/fonts/`
 * — zie cv-assets.ts voor waarom die bestanden niet in de repo staan.
 *
 * Ontbreekt er daarna nog iets, dan is dat geen fout: `renderCvPdf` valt terug
 * op Helvetica en een tekst-wordmark. Liever een lelijk CV dan geen CV.
 */
export function leesCvAssets(): CvPdfAssets {
  if (gelezen) return gelezen;
  const p = CV_ASSET_PADEN.fonts;
  const regular = lees(p.regular);
  const semibold = lees(p.semibold);
  const bold = lees(p.bold);
  const logo = getCvLogoFile(false);
  gelezen = {
    fonts:
      leesHuisstijlFonts() ??
      (regular && semibold && bold ? { regular, semibold, bold, kop: null } : null),
    logo: logo ? { bytes: new Uint8Array(logo.bytes), ext: logo.ext } : null,
  };
  return gelezen;
}
