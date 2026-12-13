/**
 * Waar de CV-renderer zijn eigen bestanden (lettertypen + logo) vandaan haalt.
 *
 * Deze module is met opzet LEEG van afhankelijkheden. Hij wordt namelijk van
 * twee kanten geïmporteerd: op de server door `cv-assets-node.ts` (fs) en in de
 * browser door `cv-pdf-browser.ts` (fetch). In de browser mag er dus geen
 * `node:fs` en geen pdf-lib aan vastzitten.
 *
 * WAAROM DIT BESTAAT: de editor (`/cv-opmaak/[id]`) maakt dezelfde PDF in de
 * browser, uit wat er op dat moment op het scherm staat. Dat kan alleen als
 * `renderCvPdf()` niets meer zélf van schijf leest — anders is er twee keer een
 * renderer, en dan lopen de download en het voorbeeld binnen een maand uit
 * elkaar. Vandaar dat de bestanden er als bytes in gaan.
 */

/** De drie Inter-snedes als bytes; zie cv-fonts.ts voor waarom Inter. */
export type CvFontBytes = { regular: Uint8Array; semibold: Uint8Array; bold: Uint8Array };

/**
 * Alles wat {@link import("./cv-pdf").renderCvPdf} aan bestanden nodig heeft.
 * `null` is toegestaan maar levert een lelijker CV op (Helvetica, geen logo);
 * het is een vangnet voor een kapotte installatie, geen keuze.
 */
export type CvPdfAssets = {
  fonts: CvFontBytes | null;
  logo: { bytes: Uint8Array; ext: string } | null;
};

/**
 * Paden ÓNDER `public/`, en daarmee meteen de URL in de browser (met `/` ervoor).
 * Eén lijst, zodat de server en de browser gegarandeerd dezelfde bestanden
 * inladen — en de PDF uit de editor dus dezelfde is als die van de server.
 */
export const CV_ASSET_PADEN = {
  fonts: {
    regular: "fonts/Inter-Regular.ttf",
    semibold: "fonts/Inter-SemiBold.ttf",
    bold: "fonts/Inter-Bold.ttf",
  },
  /** Het op de inkt bijgesneden CV-logo; zie `getCvLogoFile()` in branding.ts. */
  logo: "logo/cv/q4s-logo.png",
} as const;

/** Niets ingeladen. Alleen voor losse scripts die alleen de indeling willen zien. */
export const GEEN_CV_ASSETS: CvPdfAssets = { fonts: null, logo: null };
