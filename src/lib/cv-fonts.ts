import fontkit from "@pdf-lib/fontkit";
import { StandardFonts, type PDFDocument, type PDFFont } from "pdf-lib";
import type { CvFontBytes } from "./cv-assets";

/**
 * Lettertypen voor het Q4S-CV.
 *
 * WAAROM NIET DE INGEBOUWDE HELVETICA: die kent alleen WinAnsi (≈ Latin-1). Q4S
 * plaatst veel Poolse en Roemeense vakmensen, en "Michał Wójcik" werd daarmee
 * "Michal Wojcik" — een verkeerde naam op het CV dat naar je klant gaat. Inter
 * (SIL Open Font License, zie public/fonts/Inter-LICENSE.txt) dekt Latin Extended
 * volledig én sluit aan op de typografie van het dashboard zelf.
 *
 * De fonts worden met `subset: true` ingesloten: alleen de gebruikte tekens gaan
 * mee, dus een CV-PDF groeit er slechts enkele tientallen KB's van, niet ~1,2 MB.
 *
 * Ontbreken de bestanden (bv. handmatig verwijderd), dan valt alles terug op
 * Helvetica: het CV wordt dan lelijker en accenten sneuvelen, maar er rolt nog
 * steeds een document uit.
 *
 * DE BYTES KOMEN VAN BUITEN. Deze module leest zelf niets van schijf — dat doet
 * `cv-assets-node.ts` op de server en `cv-pdf-browser.ts` in de browser. Zo kan
 * de editor dezelfde renderer gebruiken als de PDF-route (zie cv-assets.ts).
 */

export type CvFonts = {
  regular: PDFFont;
  semibold: PDFFont;
  bold: PDFFont;
  /** True als Inter echt is ingesloten (dus: volledige Unicode-dekking). */
  embedded: boolean;
};

export async function embedCvFonts(
  pdf: PDFDocument,
  bytes: CvFontBytes | null,
): Promise<CvFonts> {
  if (bytes) {
    try {
      pdf.registerFontkit(fontkit);
      const [regular, semibold, bold] = await Promise.all([
        pdf.embedFont(bytes.regular, { subset: true }),
        pdf.embedFont(bytes.semibold, { subset: true }),
        pdf.embedFont(bytes.bold, { subset: true }),
      ]);
      return { regular, semibold, bold, embedded: true };
    } catch {
      // Valt door naar Helvetica hieronder.
    }
  }

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  return { regular, semibold: bold, bold, embedded: false };
}
