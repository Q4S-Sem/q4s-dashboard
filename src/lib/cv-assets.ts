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

/**
 * De snedes die de renderer nodig heeft, als bytes.
 *
 * `kop` is de variabele Bahnschrift waaruit `cv-fonts.ts` twee gewichten snijdt
 * (600 voor de koppen, 700 voor de functietitel en de certificaatnaam). Is hij
 * `null`, dan vallen de koppen terug op `bold` — zie `huisstijl` hieronder.
 */
export type CvFontBytes = {
  regular: Uint8Array;
  semibold: Uint8Array;
  bold: Uint8Array;
  kop: Uint8Array | null;
};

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
 * DE HUISSTIJLFONTS STAAN NIET IN DE REPO.
 *
 * De eigenaar keurde op 2026-12-13 Bahnschrift (koppen) + Segoe UI (lopende
 * tekst) goed. Dat zijn Microsoft-fonts en deze repo is openbaar: de .ttf's
 * mogen er dus niet in, en ook niet in `public/`. Ze worden daarom pas tijdens
 * het draaien van de machine zelf gelezen — op de server rechtstreeks uit
 * `C:/Windows/Fonts` (zie `cv-systeemfonts.ts`), in de browser via
 * `/api/cv-font/<snede>`, zodat de editor exact dezelfde bytes insluit als de
 * server en de PDF's één op één gelijk blijven.
 *
 * Staan ze er niet (Vercel, Linux, een Mac), dan valt álles samen terug op de
 * Inter-bestanden in `public/fonts/` — het CV dat er vóór 2026-12-13 uitrolde.
 * Nooit half: anders zou de browser in Inter rekenen en de server in Segoe UI,
 * en dan breken de regels op papier ergens anders af dan op het scherm.
 */
export const CV_SNEDES = ["regular", "semibold", "bold", "kop"] as const;
export type CvSnede = (typeof CV_SNEDES)[number];

/**
 * Paden ÓNDER `public/`, en daarmee meteen de URL in de browser (met `/` ervoor).
 * Eén lijst, zodat de server en de browser gegarandeerd dezelfde bestanden
 * inladen — en de PDF uit de editor dus dezelfde is als die van de server.
 */
export const CV_ASSET_PADEN = {
  /** De terugval: Inter, met volledige Latin-Extended-dekking (OFL). */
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
