import fs from "node:fs";
import path from "node:path";
import { CV_SNEDES, type CvFontBytes, type CvSnede } from "./cv-assets";

/**
 * De huisstijlfonts van het CV, gelezen van de machine waar de app op draait.
 *
 * WAAROM NIET GEWOON IN `public/fonts/`: Bahnschrift en Segoe UI zijn van
 * Microsoft en deze repo is openbaar. De bestanden meeleveren zou ze
 * herverspreiden; dat mag niet. Ze worden daarom pas tijdens het draaien
 * gelezen, uit de map waar Windows ze zelf heeft staan. In de repo staat alleen
 * dit pad — geen byte lettertype.
 *
 * Ontbreken ze (Vercel, Linux, een Mac), dan geeft dit `null` en valt de hele
 * CV-renderer terug op Inter uit `public/fonts/`. Dat is geen fout maar het
 * ontwerp: liever het CV van vóór 2026-12-13 dan geen CV. Zie
 * `tests/cv-huisstijl-fonts.test.ts`, waar die terugval vastligt.
 *
 * ALLES OF NIETS. Mist er één bestand, dan gaat de hele set terug naar Inter.
 * Half zou betekenen dat de browser in het ene font rekent en de server in het
 * andere, en dan breken de regels op papier ergens anders af dan op het scherm.
 */

/** De standaardmap van Windows; alleen hier wordt naar fonts gekeken. */
export const WINDOWS_FONTS = "C:/Windows/Fonts";

/**
 * Welk bestand welke snede is. `semibold` is apart genoemd omdat Windows Segoe
 * UI Semibold als eigen bestand meelevert (`seguisb.ttf`) — precies wat een
 * browser ook kiest bij `font-weight: 600`. Is dat er niet, dan pakken we Bold,
 * net als de browser dan doet.
 */
const BESTANDEN: Record<CvSnede, readonly string[]> = {
  regular: ["segoeui.ttf"],
  semibold: ["seguisb.ttf", "segoeuib.ttf"],
  bold: ["segoeuib.ttf"],
  /** Variabel (as `wght` 300–700); cv-fonts.ts snijdt er 600 en 700 uit. */
  kop: ["bahnschrift.ttf"],
};

/**
 * Eén snede als bytes, of `null`. Ook wat `/api/cv-font/<snede>` serveert, zodat
 * de browser dezelfde bytes insluit als de server.
 *
 * @param map Alleen voor de test: een map zónder de fonts erin.
 */
export function leesHuisstijlFont(snede: CvSnede, map = WINDOWS_FONTS): Buffer | null {
  for (const bestand of BESTANDEN[snede]) {
    try {
      return fs.readFileSync(path.join(map, bestand));
    } catch {
      // Volgende kandidaat; alle kandidaten op = null.
    }
  }
  return null;
}

/** De complete set, of `null` zodra er één ontbreekt (zie "alles of niets"). */
export function leesHuisstijlFonts(map = WINDOWS_FONTS): CvFontBytes | null {
  const set: Partial<Record<CvSnede, Uint8Array>> = {};
  for (const snede of CV_SNEDES) {
    const bytes = leesHuisstijlFont(snede, map);
    if (!bytes) return null;
    set[snede] = new Uint8Array(bytes);
  }
  return set as CvFontBytes;
}
