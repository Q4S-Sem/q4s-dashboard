import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Illustratie-iconen: tweekleurige, geometrische tekeningetjes op een vast
 * raster van 48×48 (viewBox 0 0 48 48). Ze geven elke werkplek een eigen
 * gezicht waar een lijn-icoontje dat niet kan — lucide-react blijft voor de
 * kleine iconen in menu's, knoppen en tabellen.
 *
 * Opbouw van elk icoon (de vormtaal, houd je eraan bij een nieuw icoon):
 *  - `s`  = massieve vorm in de merkkleur (het hoofdvolume)
 *  - `l`  = lichte icoontint erachter/ernaast (het tweede volume, geeft diepte)
 *  - `w`  = wit detail ín een massieve vorm (raampjes, vinkjes, regels)
 *  - `ln` = lijn (`sst`/`lst`/`wst` kiest de lijnkleur)
 * De kleuren zelf staan in `src/app/globals.css` onder `.q4s-ico`.
 *
 * Beweging: één onderdeel per icoon krijgt een animatieklasse (`bar` groeit,
 * `pl` pulseert, `lf` tilt op, `wr` schrijft, `dr` tekent, `up` stijgt op,
 * `sp` draait, `fl` vliegt, `sh` trilt, `sw` zwaait, `dp` valt, `wb` wiebelt;
 * `d2`/`d3` starten later). Dat loopt alleen met `animate` aan — en dan ófwel
 * doorlopend in een `.icons-play`-container, ófwel bij hover op de omliggende
 * `.group`. Met `prefers-reduced-motion: reduce` beweegt er niets.
 */
const ICONS = {
  // --- Overgenomen uit de mockup (mockups/v2-structuur.html) -------------
  rapport:
    '<rect class="l bar d1" x="5" y="24" width="10" height="18" rx="2.5"/><rect class="l bar d2" x="19" y="14" width="10" height="28" rx="2.5"/><rect class="s bar d3" x="33" y="5" width="10" height="37" rx="2.5"/>',
  agenda:
    '<rect class="l" x="5" y="10" width="38" height="33" rx="6"/><path class="s" d="M5 16a6 6 0 0 1 6-6h26a6 6 0 0 1 6 6v4H5z"/><rect class="s" x="13" y="5" width="5" height="10" rx="2.5"/><rect class="s" x="30" y="5" width="5" height="10" rx="2.5"/><rect class="w" x="11" y="25" width="7" height="6" rx="1.5"/><rect class="w" x="20.5" y="25" width="7" height="6" rx="1.5"/><rect class="s pl" x="30" y="25" width="7" height="6" rx="1.5"/><rect class="w" x="11" y="33" width="7" height="6" rx="1.5"/><rect class="w" x="20.5" y="33" width="7" height="6" rx="1.5"/>',
  vacature:
    '<g class="lf"><path class="s" d="M17 14v-4a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v4h-4.5v-3h-5v3z"/><rect class="l" x="4" y="14" width="40" height="15" rx="5"/></g><rect class="s" x="4" y="26" width="40" height="16" rx="5"/><rect class="w" x="20.5" y="23" width="7" height="8" rx="2"/>',
  social:
    '<path class="ln lst" d="M14 24 34 12M14 24l20 12" stroke-width="4.5"/><circle class="l pl d2" cx="35" cy="12" r="7"/><circle class="l pl d3" cx="35" cy="36" r="7"/><circle class="s pl" cx="13" cy="24" r="8.5"/>',
  cv: '<path class="l" d="M11 4h19l11 11v26a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z"/><path class="s" d="M30 4l11 11h-7a4 4 0 0 1-4-4z"/><circle class="s" cx="17" cy="18" r="5"/><rect class="s wr" x="13" y="28" width="22" height="4" rx="2"/><rect class="s wr d2" x="13" y="35" width="14" height="4" rx="2"/>',
  audit:
    '<path class="l" d="M24 3 42 9.5V22c0 11-7.4 18.8-18 23C13.4 40.8 6 33 6 22V9.5z"/><path class="s" d="M24 3 42 9.5V22c0 11-7.4 18.8-18 23z"/><path class="ln dr wst" d="M15.5 24l6 6 11-12" stroke-width="4.5"/>',
  cloud:
    '<path class="l" d="M14 38a10 10 0 0 1-1.6-19.9A13 13 0 0 1 37.4 17 10.5 10.5 0 0 1 36 38z"/><path class="s up" d="M24 20l-8 8h5v10h6V28h5z"/>',
  team: '<g class="lf d2"><circle class="l" cx="33" cy="14" r="7"/><path class="l" d="M21 40c0-8 5.4-13.5 12-13.5S45 32 45 40z"/></g><circle class="s" cx="18" cy="17" r="8"/><path class="s" d="M3 43c0-9.5 6.7-16 15-16s15 6.5 15 16z"/>',
  archief:
    '<rect class="s" x="8" y="20" width="32" height="22" rx="4"/><rect class="w" x="18" y="27" width="12" height="4" rx="2"/><g class="lf"><rect class="l" x="4" y="8" width="40" height="11" rx="4"/></g>',
  gear: '<g class="sp"><circle class="s" cx="24" cy="24" r="14"/><rect class="s" x="20.5" y="3" width="7" height="9" rx="2"/><rect class="s" x="20.5" y="3" width="7" height="9" rx="2" transform="rotate(45 24 24)"/><rect class="s" x="20.5" y="3" width="7" height="9" rx="2" transform="rotate(90 24 24)"/><rect class="s" x="20.5" y="3" width="7" height="9" rx="2" transform="rotate(135 24 24)"/><rect class="s" x="20.5" y="3" width="7" height="9" rx="2" transform="rotate(180 24 24)"/><rect class="s" x="20.5" y="3" width="7" height="9" rx="2" transform="rotate(225 24 24)"/><rect class="s" x="20.5" y="3" width="7" height="9" rx="2" transform="rotate(270 24 24)"/><rect class="s" x="20.5" y="3" width="7" height="9" rx="2" transform="rotate(315 24 24)"/></g><circle class="l" cx="24" cy="24" r="7"/>',
  search:
    '<g class="wb"><circle class="s" cx="20" cy="20" r="15"/><circle class="l" cx="20" cy="20" r="9"/><rect class="s" x="29" y="30" width="16" height="7" rx="3.5" transform="rotate(45 37 33.5)"/></g>',
  send: '<g class="fl"><path class="l" d="M4 22 44 5 31 43 23 28z"/><path class="s" d="M44 5 23 28l8 15z"/></g>',
  coins:
    '<rect class="l" x="5" y="33" width="26" height="8" rx="4"/><rect class="s" x="5" y="24" width="26" height="8" rx="4"/><rect class="l dp" x="5" y="15" width="26" height="8" rx="4"/><circle class="s pl" cx="36" cy="29" r="9"/><rect class="w" x="34.5" y="24" width="3" height="10" rx="1.5"/>',
  user: '<circle class="s" cx="19" cy="16" r="8.5"/><path class="s" d="M3 43c0-9.5 7-16 16-16s16 6.5 16 16z"/><g class="pl"><circle class="l" cx="37" cy="13" r="9"/><path class="ln wst" d="M37 8.5v9M32.5 13h9" stroke-width="3.2"/></g>',
  phone:
    '<g class="sh"><rect class="l" x="11" y="3" width="26" height="42" rx="6"/><rect class="s" x="15" y="9" width="18" height="26" rx="2.5"/><circle class="s" cx="24" cy="40" r="2.2"/></g>',
  cert: '<g class="sw"><path class="l" d="M14 28 9 44l7-3 4 6 5-13z"/><path class="l" d="M34 28l5 16-7-3-4 6-5-13z"/><circle class="s" cx="24" cy="19" r="15"/><circle class="l" cx="24" cy="19" r="7"/></g>',
  tray: '<path class="l" d="M5 27 11 9h26l6 18v11a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5z"/><path class="s" d="M5 27h11l3 5h10l3-5h11v11a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5z"/><path class="s dp" d="M24 11v8h4l-4 5-4-5h4"/>',
  building:
    '<rect class="l" x="4" y="17" width="17" height="26" rx="3"/><rect class="s" x="18" y="5" width="26" height="38" rx="3"/><rect class="w" x="23" y="11" width="5" height="5" rx="1"/><rect class="w" x="34" y="11" width="5" height="5" rx="1"/><rect class="w pl" x="23" y="21" width="5" height="5" rx="1"/><rect class="w" x="34" y="21" width="5" height="5" rx="1"/><rect class="w" x="28" y="33" width="6" height="10" rx="1"/>',

  // --- Nieuw, in dezelfde vormtaal ----------------------------------------
  /** Facturatie: bonnetje met gekerfde onderrand, twee regels die zich schrijven en een munt. */
  receipt:
    '<path class="l" d="M9 6a3 3 0 0 1 3-3h24a3 3 0 0 1 3 3v38l-5-3.5-5 3.5-5-3.5-5 3.5-5-3.5-5 3.5z"/><path class="s" d="M12 3h24a3 3 0 0 1 3 3v8H9V6a3 3 0 0 1 3-3z"/><rect class="w wr" x="14" y="19" width="15" height="4" rx="2"/><rect class="w wr d2" x="14" y="27" width="10" height="4" rx="2"/><circle class="s pl" cx="36" cy="29" r="8"/><rect class="w" x="34.5" y="24" width="3" height="10" rx="1.5"/>',
  /** Contracten: document met omgeslagen hoek, twee tekstregels en een handtekening die zich tekent. */
  contract:
    '<path class="l" d="M11 4h19l11 11v26a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z"/><path class="s" d="M30 4l11 11h-7a4 4 0 0 1-4-4z"/><rect class="s wr" x="13" y="20" width="22" height="4" rx="2"/><rect class="s wr d2" x="13" y="27" width="14" height="4" rx="2"/><path class="ln dr sst" d="M13 37c3-5 5 3 8-1s4 4 7 0 4-3 7 1" stroke-width="3.2" pathLength="30"/>',
  /** Evaluaties: klembord met een vinkje dat zich tekent en een klem die optilt. */
  clipboard:
    '<rect class="s" x="6" y="8" width="36" height="37" rx="5"/><rect class="l" x="11" y="16" width="26" height="24" rx="3"/><path class="ln dr sst" d="M16.5 27.5l5 5 10.5-11.5" stroke-width="4.2" pathLength="30"/><g class="lf"><path class="w" d="M17 3h14a3 3 0 0 1 3 3v5a2 2 0 0 1-2 2H16a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3z"/></g>',
  /** Data: gestapelde schijven met twee lampjes die om en om knipperen. */
  database:
    '<ellipse class="l" cx="24" cy="10" rx="17" ry="7"/><path class="s" d="M7 10v10c0 3.9 7.6 7 17 7s17-3.1 17-7V10c0 3.9-7.6 7-17 7S7 13.9 7 10z"/><path class="l" d="M7 23v10c0 3.9 7.6 7 17 7s17-3.1 17-7V23c0 3.9-7.6 7-17 7S7 26.9 7 23z"/><circle class="w pl" cx="33" cy="19" r="3"/><circle class="s pl d2" cx="33" cy="32" r="3"/>',
} as const;

/** Naam van een illustratie-icoon; `nav.ts` gebruikt dit type voor `illustration`. */
export type AppIconName = keyof typeof ICONS;

/** Alle beschikbare namen — handig voor tests en overzichten. */
export const APP_ICON_NAMES = Object.keys(ICONS) as AppIconName[];

/** Bestaat dit icoon? (Gebruikt door de test die de hubs nakijkt.) */
export function hasAppIcon(name: string): name is AppIconName {
  return Object.prototype.hasOwnProperty.call(ICONS, name);
}

export function AppIcon({
  name,
  size = 40,
  animate = false,
  className,
}: {
  name: AppIconName;
  /** Zijde in pixels (vierkant). */
  size?: number;
  /** Zet de beweging aan: doorlopend in `.icons-play`, anders bij hover op de omliggende `.group`. */
  animate?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={cn("q4s-ico shrink-0", animate && "q4s-ico-anim", className)}
      // De iconen zijn vaste, in deze module geschreven tekeningetjes (geen
      // invoer van buiten); als markup-string blijven ze leesbaar náást elkaar.
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  );
}
