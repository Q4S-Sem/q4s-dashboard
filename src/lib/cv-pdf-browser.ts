import { CV_ASSET_PADEN, GEEN_CV_ASSETS, type CvPdfAssets, type CvSnede } from "./cv-assets";
import type { CvDoc } from "./cv-doc";
import type { CvPdfOpties } from "./cv-pdf";

/**
 * Het Q4S-CV als PDF, gemaakt IN DE BROWSER uit wat er op dat moment in de
 * editor staat.
 *
 * WAAROM NIET GEWOON NAAR DE SERVER: v2 is alleen-lezen (zie ALLEEN_LEZEN in
 * src/proxy.ts) — élke POST krijgt een 403, dus de bewerkte CV-JSON kán niet
 * naar een render-route. En dat hoeft ook niet: pdf-lib en @pdf-lib/fontkit
 * draaien allebei in de browser, dus de editor kan letterlijk dezelfde
 * `renderCvPdf()` aanroepen als `/cv-opmaak/[id]/pdf`. Zelfde code, zelfde
 * Inter-bestanden, zelfde logo → zelfde document, tot op de punt.
 *
 * De drie manieren waarop het alsnog had kunnen afwijken, en wat eraan gedaan is:
 *  - lettertypen: de browser haalt exact dezelfde .ttf's op — de huisstijlfonts
 *    via /api/cv-font/<snede> (die leest ze van de machine zelf, want ze mogen
 *    niet in `public/` staan; zie cv-assets.ts) en anders dezelfde Inter-
 *    bestanden als terugval. Zo zijn de tekstbreedtes die de indeling bepalen
 *    identiek;
 *  - logo: idem, hetzelfde bijgesneden PNG;
 *  - pasfoto: via /api/kandidaat-foto/… — dezelfde bytes die de server inlaadt.
 *
 * pdf-lib wordt met een dynamische import geladen: ~400 kB hoort niet in de
 * eerste bundel van een pagina waar je ook alleen maar iets kunt lezen.
 */

/** Eén keer ophalen per sessie; de browser cachet de bestanden daarna zelf. */
let assetsBelofte: Promise<CvPdfAssets> | null = null;

async function haalBytes(url: string): Promise<Uint8Array | null> {
  try {
    const r = await fetch(url, { cache: "force-cache" });
    if (!r.ok) return null;
    return new Uint8Array(await r.arrayBuffer());
  } catch {
    return null;
  }
}

/**
 * De huisstijlfonts van de machine zelf (Bahnschrift + Segoe UI), of `null`
 * zodra er één ontbreekt. Dezelfde alles-of-niets-regel als op de server: half
 * zou betekenen dat het scherm in het ene font rekent en de PDF in het andere.
 */
async function haalHuisstijlFonts(): Promise<CvPdfAssets["fonts"]> {
  const snede = async (s: CvSnede) => haalBytes(`/api/cv-font/${s}`);
  const [regular, semibold, bold, kop] = await Promise.all([
    snede("regular"),
    snede("semibold"),
    snede("bold"),
    snede("kop"),
  ]);
  return regular && semibold && bold && kop ? { regular, semibold, bold, kop } : null;
}

/** De lettertypen (huisstijl, anders Inter) en het logo, als bytes voor pdf-lib. */
export function haalCvAssets(): Promise<CvPdfAssets> {
  assetsBelofte ??= (async () => {
    const p = CV_ASSET_PADEN.fonts;
    const [huisstijl, regular, semibold, bold, logo] = await Promise.all([
      haalHuisstijlFonts(),
      haalBytes(`/${p.regular}`),
      haalBytes(`/${p.semibold}`),
      haalBytes(`/${p.bold}`),
      haalBytes(`/${CV_ASSET_PADEN.logo}`),
    ]);
    return {
      fonts:
        huisstijl ?? (regular && semibold && bold ? { regular, semibold, bold, kop: null } : null),
      logo: logo ? { bytes: logo, ext: ".png" } : null,
    };
  })().catch(() => GEEN_CV_ASSETS);
  return assetsBelofte;
}

/** De pasfoto van de kandidaat, voor in de zijkolom. */
export async function haalPasfoto(
  url: string | null,
): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (!url) return null;
  try {
    const r = await fetch(url, { cache: "force-cache" });
    if (!r.ok) return null;
    return {
      bytes: new Uint8Array(await r.arrayBuffer()),
      mime: r.headers.get("Content-Type") ?? "image/jpeg",
    };
  } catch {
    return null;
  }
}

/** Dezelfde renderer als de server, met de bestanden uit `public/`. */
export async function maakCvPdfInBrowser(
  doc: CvDoc,
  opties: CvPdfOpties = {},
): Promise<Uint8Array> {
  const [{ renderCvPdf }, assets] = await Promise.all([import("./cv-pdf"), haalCvAssets()]);
  return renderCvPdf(doc, assets, opties);
}
