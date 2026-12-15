import fontkit from "@pdf-lib/fontkit";
import { StandardFonts, type PDFDocument, type PDFFont } from "pdf-lib";
import type { CvFontBytes } from "./cv-assets";

/**
 * Lettertypen voor het Q4S-CV.
 *
 * DE HUISSTIJL (eigenaar akkoord 2026-12-13): koppen in **Bahnschrift** op
 * gewicht 600 met weinig letterspatiëring, lopende tekst in **Segoe UI**. Zie
 * `tmp/cv-bahnschrift.html` naast `mockups/cv-opmaak.html` voor de vergelijking
 * die is goedgekeurd.
 *
 * WAAROM DE BYTES VAN BUITEN KOMEN. Deze module leest zelf niets van schijf —
 * dat doet `cv-assets-node.ts` op de server en `cv-pdf-browser.ts` in de
 * browser. Zo kan de editor dezelfde renderer gebruiken als de PDF-route (zie
 * cv-assets.ts). En het zijn Microsoft-fonts in een openbare repo, dus ze worden
 * pas tijdens het draaien van de machine zelf gelezen.
 *
 * WAAROM NIET DE INGEBOUWDE HELVETICA: die kent alleen WinAnsi (≈ Latin-1). Q4S
 * plaatst veel Poolse en Roemeense vakmensen, en "Michał Wójcik" werd daarmee
 * "Michal Wojcik" — een verkeerde naam op het CV dat naar je klant gaat. Zowel
 * Segoe UI als de terugval Inter (SIL Open Font License, zie
 * public/fonts/Inter-LICENSE.txt) dekt Latin Extended volledig.
 *
 * De fonts worden met `subset: true` ingesloten: alleen de gebruikte tekens gaan
 * mee, dus een CV-PDF groeit er slechts enkele tientallen KB's van.
 *
 * DRIE NIVEAUS VAN TERUGVAL, en geen daarvan breekt:
 *  1. huisstijl aanwezig  → Bahnschrift + Segoe UI;
 *  2. alleen Inter        → `kop` is Inter Bold en er wordt niets aangezet; dat
 *                           is precies het CV van vóór 2026-12-13;
 *  3. niets ingeladen     → Helvetica; lelijk en zonder accenten, maar er rolt
 *                           nog steeds een document uit.
 */

export type CvFonts = {
  /** Lopende tekst. */
  regular: PDFFont;
  semibold: PDFFont;
  bold: PDFFont;
  /** Koppen: Bahnschrift (of Inter Bold als de huisstijl er niet is). */
  kop: PDFFont;
  /** Hoe zwaar een kop wordt aangezet, in em — zie {@link AANZET}. */
  kopAanzet: number;
  /** Idem voor de twee zwaardere koppen: functietitel en certificaatnaam. */
  kopZwaarAanzet: number;
  /** True als er een echt .ttf is ingesloten (dus: volledige Unicode-dekking). */
  embedded: boolean;
  /** True als de koppen écht Bahnschrift zijn (niveau 1 hierboven). */
  huisstijl: boolean;
};

/**
 * HOE DE KOPPEN AAN HUN GEWICHT KOMEN.
 *
 * Bahnschrift is één variabel bestand: één set contouren plus een gewichtsas
 * (`wght` 300–700), standaard op 400. Een PDF kent geen assen — er moeten vaste
 * contouren in. Dat kan fontkit in principe (`getVariation`), maar de versie die
 * aan pdf-lib vastzit (@pdf-lib/fontkit 1.1.1) verliest bij het insluiten van
 * zo'n variant de herhaal-teller in de glief-vlaggen: de 'w' en een deel van de
 * Poolse letters komen er als zwarte driehoeken uit. Dat is geen optie op een CV
 * met namen als Wiśniewski.
 *
 * Dus doen we het andersom: de contouren van gewicht 400 gaan erin — ongewijzigd
 * en dus gegarandeerd heel — en het verschil wordt getekend. Een letter die
 * zowel gevuld als met een haarlijn omrand wordt (`FillAndOutline`), wordt
 * precies zo veel dikker als die lijn breed is.
 *
 * De maat komt uit het font zelf. De stam van de hoofdletter H is 204 eenheden
 * bij gewicht 400, 239 bij 600 en 274 bij 700 (van 2048 per em). Het verschil is
 * dus 35 eenheden naar 600 en 70 naar 700 — en dat is de lijndikte. Naast elkaar
 * gezet is het resultaat niet te onderscheiden van de echte snede.
 */
const AANZET = { kop: 35 / 2048, zwaar: 70 / 2048 } as const;

export async function embedCvFonts(
  pdf: PDFDocument,
  bytes: CvFontBytes | null,
): Promise<CvFonts> {
  if (bytes) {
    try {
      pdf.registerFontkit(fontkit);
      const [regular, semibold, bold, kop] = await Promise.all([
        pdf.embedFont(bytes.regular, { subset: true }),
        pdf.embedFont(bytes.semibold, { subset: true }),
        pdf.embedFont(bytes.bold, { subset: true }),
        bytes.kop ? pdf.embedFont(bytes.kop, { subset: true }) : null,
      ]);

      return {
        regular,
        semibold,
        bold,
        kop: kop ?? bold,
        kopAanzet: kop ? AANZET.kop : 0,
        kopZwaarAanzet: kop ? AANZET.zwaar : 0,
        embedded: true,
        huisstijl: !!kop,
      };
    } catch {
      // Valt door naar Helvetica hieronder.
    }
  }

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  return {
    regular,
    semibold: bold,
    bold,
    kop: bold,
    kopAanzet: 0,
    kopZwaarAanzet: 0,
    embedded: false,
    huisstijl: false,
  };
}
