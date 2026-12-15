import {
  PDFDocument,
  TextRenderingMode,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setLineWidth,
  setStrokingColor,
  setTextRenderingMode,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { embedCvFonts } from "./cv-fonts";
import { sanitizePdfText, truncateText, wrapText } from "./pdf-text";
import { DEFAULT_ACCENT } from "./doc-style";
import { DEFAULT_SECTION_ORDER, type CvSectionKey } from "./cv-template";
import { paginaRegel } from "./cv-taal";
import type { CvPdfAssets } from "./cv-assets";
import type { CvDoc } from "./cv-doc";

/**
 * Het Q4S-CV als PDF: het document dat naar de opdrachtgever gaat.
 * Ontwerp: `mockups/cv-opmaak.html` (verzonnen gegevens, headless gecontroleerd
 * op 1 én 2 pagina's).
 *
 * Zelfde contract als de andere renderers in dit project: puur `doc → bytes`,
 * geen database, geen anonimiseer- of inkort-logica (die is al in cv-doc.ts +
 * cv-layout.ts gebeurd), en sinds de editor ook geen bestanden van schijf: de
 * lettertypen en het logo komen als bytes binnen (zie cv-assets.ts). Wat hier
 * aankomt is klaar om af te drukken — in Node én in de browser.
 *
 * DE VIJF BESLISSINGEN DIE DE REST VERKLAREN
 *
 * 1. TWEE KOLOMMEN, GESCHEIDEN DOOR ÉÉN HAARLIJN. Links een smalle vaste kolom
 *    (pasfoto, de contactkaart van Q4S, talen, vaardigheden), rechts de stroom
 *    die over de pagina's loopt. Die zijkolom is wat het CV kort houdt: talen en
 *    vaardigheden kosten in één kolom een halve pagina aan sectiekoppen.
 *
 * 2. DE ZIJKOLOM IS EEN KAART, GEEN STROOM. Past hij niet op de pagina, dan
 *    vallen de minst belangrijke blokken eruit (eerst de eigen gegevens van de
 *    kandidaat, dan vaardigheden) — hij loopt NOOIT door naar pagina 2 en nooit
 *    over de voetregel.
 *
 * 3. HET CONTACTBLOK IS VAN Q4S EN STAAT BOVENAAN DE ZIJKOLOM. Niet onderaan het
 *    document: wie het CV doorstuurt of alleen pagina 1 print, moet nog steeds
 *    zien wie hij belt. Zie CV_CONTACT in cv-layout.ts.
 *
 * 4. STANDAARDVOLGORDE IN DE HOOFDKOLOM: Over <voornaam> → Certificaten →
 *    Werkervaring → Opleidingen. Certificaten staan vóór werkervaring: dat is
 *    de ja/nee-vraag van de klant. En vol breedte, want juist die ene string
 *    ("NEN-EN-ISO 9606-1 135 P BW FM1 S t10 PB ss nb") mag niet over drie
 *    regels breken. De editor mag die volgorde omgooien en secties weglaten
 *    (`opties.volgorde`), maar niet welke kolom een sectie krijgt.
 *
 * 5. DE PAGINA WORDT ACTIEF GEVULD. Twee meetronden vooraf (zie onderaan)
 *    bepalen of het ritme aangehaald moet worden om een pagina te winnen, of
 *    juist opgerekt om te voorkomen dat een mager CV als een half formulier oogt.
 *
 * TAAL. Geen enkele vaste tekst staat hieronder: koppen, "Beschikbaar:", de
 * paginaregel en de anonimiseer-noot komen uit `doc.labels` (zie cv-taal.ts), dus
 * een Engels CV rolt uit dezelfde renderer. Wat uit het CV zelf komt, vertaalt de
 * recruiter in de editor — hier wordt niets vertaald.
 *
 * TYPOGRAFIE (eigenaar akkoord 2026-12-13, `tmp/cv-bahnschrift.html`): koppen in
 * Bahnschrift (`fonts.kop` op gewicht 600; de functietitel en de certificaatnaam
 * een tandje zwaarder — zie `aangezet()`), lopende tekst in Segoe UI. De letterspatiëring
 * van de kapitaaltjes ging daarbij omlaag naar 0,14 em — Bahnschrift staat al
 * ruim, en met de oude 0,19 vielen de labels uit elkaar. Alleen de letters zijn
 * veranderd: maten, kleuren en indeling staan nog precies zo als in
 * `mockups/cv-opmaak.html`. Staan de huisstijlfonts niet op de machine, dan
 * rolt alles in Inter uit zoals voorheen (zie cv-fonts.ts).
 */

// A4, gelijk aan de andere PDF's in dit project.
const W = 595.28;
const H = 841.89;
const M = 48;
const RIGHT = W - M;

/** De zijkolom, de gutter en wat er voor de hoofdkolom overblijft. */
const SIDE_W = 152;
const GUTTER = 24;
const MAIN_X = M + SIDE_W + GUTTER;
const MAIN_W = RIGHT - MAIN_X;

// Alleen zwart/wit/grijs plus één accent: het logo is zwart-wit, elke extra
// steunkleur vecht ermee.
const INK = rgb(19 / 255, 19 / 255, 22 / 255);
const INK2 = rgb(61 / 255, 63 / 255, 69 / 255);
const MUTED = rgb(112 / 255, 115 / 255, 123 / 255);
const FAINT = rgb(155 / 255, 158 / 255, 165 / 255);
const LINE = rgb(220 / 255, 220 / 255, 224 / 255);
const HAIR = rgb(236 / 255, 236 / 255, 239 / 255);
const CHIP_BG = rgb(242 / 255, 242 / 255, 244 / 255);
const TINT = rgb(246 / 255, 246 / 255, 248 / 255);

/** #rrggbb → pdf-lib-kleur; valt terug op bijna-zwart bij onzin. */
function hexRgb(hex: string) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return INK;
  return rgb(parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255);
}

/** Logo rechtsboven; `q4s-logo.png` is op de inkt bijgesneden. */
const LOGO_H = 42;
const LOGO2_H = 18;

/** Pasfoto bovenaan de zijkolom: vierkant op kolombreedte. */
const PHOTO = SIDE_W;

/** Voetregel: haarlijn, daaronder de afzender en het paginanummer. */
const FOOT_RULE = M + 15;
const FOOT_BASE = M + 4;
/** Ondergrens voor inhoud; laat lucht boven de voetlijn. */
const BOTTOM = FOOT_RULE + 11;

// Eén ritme voor het hele document (zie `gap()`).
const SECTION_GAP = 16;
const TITLE_GAP = 15;
const ITEM_GAP = 7;
const JOB_GAP = 10;

/** Rechterkolom voor certificaat-geldigheid ("geldig t/m 2027" past er net in). */
const YEAR_W = 86;

/**
 * Letterspatiëring van de kapitaaltjes, in em. Eén waarde voor álle labels sinds
 * de huisstijl (2026-12-13): Bahnschrift staat van zichzelf al ruim.
 */
const TRACK = 0.14;
/** De vervolgkop op pagina 2 mag losser: hij is een oriëntatiepunt, geen kop. */
const TRACK_KOP2 = 0.17;

const TYPE = {
  label: 7.25,
  name: 25,
  headline: 11,
  meta: 8.5,
  section: 7.25,
  lead: 9.75,
  cert: 9,
  certSub: 7.9,
  role: 9.5,
  sub: 8.25,
  period: 8,
  bullet: 8.75,
  earlier: 8,
  side: 8.25,
  sideKop: 6.9,
  chip: 7.9,
  note: 7.4,
  foot: 7.25,
};

type Pass = {
  /** Meetronde: alles rekenen, niets tekenen (zie de opvul-logica onderaan). */
  dry: boolean;
  /** Extra lucht per sectie-overgang, om een kort CV de pagina te laten vullen. */
  gapExtra: number;
  /** <1 = ritme aanhalen om een pagina te winnen (zie de zoekronde onderaan). */
  density: number;
};

type LayoutResult = { pageCount: number; endY: number; gapUnits: number };

/** Wat de CV-vormgeving en de kandidaat aan deze renderer meegeven. */
export type CvPdfOpties = {
  /** Accentkleur uit de CV-vormgeving; standaard het Q4S-zwart. */
  accent?: string;
  showLogo?: boolean;
  showPhoto?: boolean;
  /** Pasfoto van de kandidaat (PNG of JPEG); wordt genegeerd bij een anoniem CV. */
  photo?: { bytes: Uint8Array; mime: string } | null;
  /**
   * Welke secties op het CV komen en in welke volgorde (editor). Secties die er
   * niet in staan, komen er niet op. Leeg/weggelaten = de standaardvolgorde.
   */
  volgorde?: readonly CvSectionKey[];
};

/**
 * De twee secties die in de SMALLE zijkolom horen. Welke kolom een sectie
 * krijgt, is vormgeving en staat dus vast: "Vaardigheden" vol breedte zou een
 * halve pagina kosten en is precies wat het CV juist kort houdt (beslissing 1).
 * De editor mag wél de onderlinge volgorde bepalen en ze weglaten.
 */
const ZIJ_SECTIES: readonly CvSectionKey[] = ["skills", "languages"];

/**
 * @param assets Lettertypen en logo als bytes — van schijf (`leesCvAssets`) of
 *   uit de browser (`haalCvAssets`). Zie cv-assets.ts voor het waarom.
 */
export async function renderCvPdf(
  doc: CvDoc,
  assets: CvPdfAssets,
  opties: CvPdfOpties = {},
): Promise<Uint8Array> {
  const BRAND = hexRgb(opties.accent ?? DEFAULT_ACCENT);
  const volgorde = opties.volgorde?.length ? opties.volgorde : DEFAULT_SECTION_ORDER;
  // Elk vast woord op het document, in de taal van het document (zie cv-taal.ts).
  const L = doc.labels;
  const pdf = await PDFDocument.create();
  const fonts = await embedCvFonts(pdf, assets.fonts);
  const uni = fonts.embedded;

  pdf.setTitle(`CV ${doc.displayName}`);
  pdf.setAuthor(doc.companyName);
  pdf.setCreator(doc.companyName);
  pdf.setSubject(doc.headline || "CV");

  // Hoe zwaar de koppen worden aangezet (zie `aangezet()` hieronder). Twee
  // waarden, net als in de mockup: de functietitel en de certificaatnaam staan
  // een tandje zwaarder dan de rest van de koppen.
  const KOP = fonts.kopAanzet;
  const KOP_ZWAAR = fonts.kopZwaarAanzet;

  const logoImg = opties.showLogo === false ? null : await embedLogo(pdf, assets.logo);
  // Een pasfoto op een geanonimiseerd CV maakt het anonimiseren zinloos.
  const photoImg =
    opties.showPhoto === false || doc.anonymized ? null : await embedPhoto(pdf, opties.photo);

  const pages: PDFPage[] = [];
  let page: PDFPage | null = null;
  let pageCount = 0;
  let y = 0;
  let gapUnits = 0;
  let pass: Pass = { dry: true, gapExtra: 0, density: 1 };

  // Effectieve maten: alle verticale lucht loopt hierlangs, zodat de dichtheid
  // op één plek te sturen is. De ondergrenzen zijn hard — daaronder plakt de
  // sectiekop weer aan zijn inhoud, en dan is het compressie i.p.v. ritme.
  const itemGap = () => Math.max(4.5, ITEM_GAP * pass.density);
  const jobGap = () => Math.max(6, JOB_GAP * pass.density);
  // 13 is geen smaak: onder die waarde raakt de haarlijn onder de sectiekop de
  // eerste regel eronder.
  const titleGap = () => Math.max(13, TITLE_GAP * pass.density);
  const leadLead = () => Math.max(12.6, 14.6 * pass.density);
  const bulletLead = () => Math.max(11.2, 12.8 * pass.density);

  // ---- teken-helpers (no-op in de meetronde) --------------------------------

  /**
   * Zwaarder tekenen dan in het lettertypebestand zit: de letters worden ook met
   * een haarlijn in dezelfde kleur omrand, en worden daarmee precies zo veel
   * dikker als die lijn breed is. Zo komen de koppen op het huisstijlgewicht
   * zonder dat er een tweede Bahnschrift-bestand bestaat — zie `AANZET` in
   * cv-fonts.ts voor de maat en de reden.
   *
   * `aanzet` 0 (de hele terugval-kant, en alle lopende tekst) tekent gewoon.
   */
  const aangezet = (
    aanzet: number,
    size: number,
    color: ReturnType<typeof rgb>,
    teken: () => void,
  ) => {
    if (!aanzet || !page) {
      teken();
      return;
    }
    page.pushOperators(
      pushGraphicsState(),
      setStrokingColor(color),
      setLineWidth(size * aanzet),
      setTextRenderingMode(TextRenderingMode.FillAndOutline),
    );
    teken();
    page.pushOperators(popGraphicsState());
  };

  const text = (
    s: string,
    x: number,
    yy: number,
    size: number,
    f: PDFFont = fonts.regular,
    color = INK,
    aanzet = 0,
  ) => {
    if (pass.dry || !page) return;
    const t = sanitizePdfText(s, uni);
    if (!t) return;
    aangezet(aanzet, size, color, () => page!.drawText(t, { x, y: yy, size, font: f, color }));
  };

  const textR = (
    s: string,
    xRight: number,
    yy: number,
    size: number,
    f: PDFFont = fonts.regular,
    color = INK,
    aanzet = 0,
  ) => {
    if (pass.dry || !page) return;
    const t = sanitizePdfText(s, uni);
    if (!t) return;
    const x = xRight - f.widthOfTextAtSize(t, size);
    aangezet(aanzet, size, color, () => page!.drawText(t, { x, y: yy, size, font: f, color }));
  };

  /**
   * Kapitalen met letterspatiëring. pdf-lib kent geen tracking, dus teken per
   * teken. Alleen voor korte labels: daar is het het verschil tussen een
   * schreeuwerig blok hoofdletters en een rustig kopje.
   */
  const textTracked = (
    s: string,
    x: number,
    yy: number,
    size: number,
    f: PDFFont,
    color: ReturnType<typeof rgb>,
    tracking: number,
    aanzet = 0,
  ) => {
    if (pass.dry || !page) return;
    const t = sanitizePdfText(s, uni);
    aangezet(aanzet, size, color, () => {
      let cx = x;
      for (const ch of t) {
        page!.drawText(ch, { x: cx, y: yy, size, font: f, color });
        cx += f.widthOfTextAtSize(ch, size) + tracking;
      }
    });
  };

  const line = (x1: number, yy: number, x2: number, thickness: number, color = LINE) => {
    if (pass.dry || !page) return;
    page.drawLine({ start: { x: x1, y: yy }, end: { x: x2, y: yy }, thickness, color });
  };

  const vline = (x: number, yTop: number, yBottom: number, color = HAIR) => {
    if (pass.dry || !page) return;
    page.drawLine({ start: { x, y: yTop }, end: { x, y: yBottom }, thickness: 0.6, color });
  };

  const rect = (x: number, yy: number, w: number, h: number, color: ReturnType<typeof rgb>) => {
    if (pass.dry || !page) return;
    page.drawRectangle({ x, y: yy, width: w, height: h, color });
  };

  // ---- kopblok --------------------------------------------------------------

  /** Logo met de rechterrand op `xRight` en de bovenkant op `yTop`. */
  const drawLogo = (xRight: number, yTop: number, h: number) => {
    if (!logoImg) {
      // Geen (of een SVG-)logo: pdf-lib kan alleen PNG/JPG → tekst-wordmark.
      textR(doc.companyName, xRight, yTop - h * 0.55, h * 0.34, fonts.bold, INK);
      textR("PROJECT PARTNERS", xRight, yTop - h * 0.9, h * 0.16, fonts.semibold, MUTED);
      return;
    }
    const w = (logoImg.width / logoImg.height) * h;
    if (!pass.dry && page) page.drawImage(logoImg, { x: xRight - w, y: yTop - h, width: w, height: h });
  };

  /**
   * Pagina 1: label, naam, functietitel en de meta-regel, afgesloten met een
   * haarlijn met een kort dik accentstuk links — het merkteken van dit document.
   * Geeft de y terug waar de kolommen beginnen.
   */
  const drawHead1 = (): number => {
    let ty = H - M;
    drawLogo(RIGHT, ty, LOGO_H);

    ty -= TYPE.label;
    textTracked(L.profiel.toUpperCase(), M, ty, TYPE.label, fonts.kop, INK, TYPE.label * TRACK, KOP);

    ty -= 17 + TYPE.name * 0.74;
    const naamW = RIGHT - M - (LOGO_H * 1.4 + 24);
    text(truncateText(doc.displayName, fonts.kop, TYPE.name, naamW, uni), M, ty, TYPE.name, fonts.kop, INK, KOP);

    if (doc.headline) {
      ty -= 5 + TYPE.headline * 0.74;
      text(truncateText(doc.headline, fonts.kop, TYPE.headline, RIGHT - M, uni), M, ty, TYPE.headline, fonts.kop, INK2, KOP_ZWAAR);
    }
    if (doc.metaLine) {
      ty -= 5 + TYPE.meta * 0.74;
      text(truncateText(doc.metaLine, fonts.regular, TYPE.meta, RIGHT - M, uni), M, ty, TYPE.meta, fonts.regular, MUTED);
    }

    ty -= 15;
    line(M, ty, RIGHT, 0.6, LINE);
    rect(M, ty - 1.2, 48, 2.4, BRAND);
    return ty - 19;
  };

  /** Vervolgpagina's: dezelfde kop, slank — label met de naam erbij, logo klein. */
  const drawHead2 = (): number => {
    // Het logo hangt aan de bovenmarge, de haarlijn blijft er vrij onder: anders
    // loopt de lijn dwars door het beeldmerk.
    drawLogo(RIGHT, H - M, LOGO2_H);
    const ty = H - M - 12;
    textTracked(
      truncateText(`${L.profiel} · ${doc.displayName}`, fonts.kop, TYPE.label, 330, uni).toUpperCase(),
      M,
      ty,
      TYPE.label,
      fonts.kop,
      MUTED,
      TYPE.label * TRACK_KOP2,
      KOP,
    );
    line(M, H - M - 22, RIGHT, 0.6, LINE);
    return ty - 28;
  };

  // ---- de zijkolom ----------------------------------------------------------

  /** Chips breken op kolombreedte; geeft de regels met hun breedtes terug. */
  const chipRegels = (woorden: string[]) => {
    const regels: { tekst: string; breedte: number }[][] = [];
    let rij: { tekst: string; breedte: number }[] = [];
    let breed = 0;
    for (const w of woorden) {
      const t = truncateText(w, fonts.semibold, TYPE.chip, SIDE_W - 10, uni);
      const b = fonts.semibold.widthOfTextAtSize(t, TYPE.chip) + 10;
      if (rij.length && breed + 3 + b > SIDE_W) {
        regels.push(rij);
        rij = [];
        breed = 0;
      }
      rij.push({ tekst: t, breedte: b });
      breed += (rij.length > 1 ? 3 : 0) + b;
    }
    if (rij.length) regels.push(rij);
    return regels;
  };

  const CHIP_H = 13;
  const CHIP_RIJ = CHIP_H + 3;
  /** Kop + haarlijn van een zijkolom-blok, en de lucht tot het volgende blok. */
  const ZIJ_KOP_H = 10.7;
  const ZIJ_BLOK_MARGE = 16;
  const RIGHTSIDE = M + SIDE_W;

  /** Kop van een zijkolom-blok: tracked kapitaaltjes met een haarlijn eronder.
   *  Geeft het anker terug waar de eerste regel vanaf telt. */
  const zijKop = (titel: string, top: number): number => {
    const ky = top - TYPE.sideKop * 0.9;
    textTracked(titel.toUpperCase(), M, ky, TYPE.sideKop, fonts.kop, MUTED, TYPE.sideKop * TRACK, KOP);
    line(M, ky - 4.5, RIGHTSIDE, 0.6, HAIR);
    return ky - 4.5;
  };

  /** De contactkaart van Q4S: hoogte vooraf, zodat het vlak eronder past. */
  const kaartHoogte = () => 49 + Math.max(0, doc.contactLines.length - 1) * 10.5;

  /** Alle zijkolom-blokken met hun hoogte, in volgorde van belangrijkheid. */
  type ZijBlok = { hoogte: number; teken: (top: number) => void };

  const zijBlokken = (): ZijBlok[] => {
    const blokken: ZijBlok[] = [];

    if (photoImg) {
      blokken.push({
        hoogte: PHOTO + 14,
        teken: (top) => {
          // Bijsnijden zonder vervorming: pdf-lib kent geen clip-pad, dus ruim
          // tekenen en de rand wegschilderen met wit (kan alleen op vlak wit).
          const schaal = Math.max(PHOTO / photoImg.width, PHOTO / photoImg.height);
          const dw = photoImg.width * schaal;
          const dh = photoImg.height * schaal;
          const dx = M + (PHOTO - dw) / 2;
          const dy = top - PHOTO + (PHOTO - dh) / 2;
          if (!pass.dry && page) page.drawImage(photoImg, { x: dx, y: dy, width: dw, height: dh });
          const wit = rgb(1, 1, 1);
          const over = (x: number, yy: number, w: number, h: number) => {
            if (w > 0.01 && h > 0.01) rect(x, yy, w, h, wit);
          };
          over(dx, top, dw, dy + dh - top);
          over(dx, dy, dw, top - PHOTO - dy);
          over(dx, top - PHOTO, M - dx, PHOTO);
          over(M + PHOTO, top - PHOTO, dx + dw - (M + PHOTO), PHOTO);
        },
      });
    }

    // De contactkaart — het enige blok dat er áltijd is.
    const noteLines = doc.anonymNote
      ? wrapText(doc.anonymNote, fonts.regular, TYPE.note, SIDE_W, uni)
      : [];
    blokken.push({
      hoogte: kaartHoogte() + (noteLines.length ? 6 + noteLines.length * 9.4 : 0) + ZIJ_BLOK_MARGE,
      teken: (top) => {
        const h = kaartHoogte();
        rect(M, top - h, SIDE_W, h, TINT);
        rect(M, top - h, 2.5, h, BRAND);
        let ky = top - 10 - TYPE.sideKop * 0.74;
        textTracked(doc.contactLabel.toUpperCase(), M + 10, ky, TYPE.sideKop, fonts.kop, MUTED, TYPE.sideKop * TRACK, KOP);
        ky -= 11;
        text(truncateText(contactNaam(doc), fonts.kop, 9.75, SIDE_W - 18, uni), M + 10, ky, 9.75, fonts.kop, INK, KOP);
        ky -= 10.5;
        text(contactRol(doc), M + 10, ky, 8, fonts.regular, MUTED);
        ky -= 4;
        for (const l of doc.contactLines.slice(1)) {
          ky -= 10.5;
          text(truncateText(l, fonts.regular, TYPE.side, SIDE_W - 18, uni), M + 10, ky, TYPE.side, fonts.regular, INK2);
        }
        let ny = top - h - 6;
        for (const l of noteLines) {
          ny -= 9.4;
          text(l, M, ny, TYPE.note, fonts.regular, FAINT);
        }
      },
    });

    // Talen en vaardigheden in de volgorde die de editor meegeeft; wat niet in
    // `volgorde` staat, staat niet op het CV.
    for (const sectie of volgorde) {
      if (sectie === "languages" && doc.languages.length) {
        const rijen = doc.languages.filter((l) => l.name);
        blokken.push({
          hoogte: ZIJ_KOP_H + rijen.length * 11 + ZIJ_BLOK_MARGE,
          teken: (top) => {
            let ky = zijKop(L.secties.languages, top);
            for (const l of rijen) {
              ky -= 11;
              text(truncateText(l.name, fonts.bold, TYPE.side, SIDE_W - 52, uni), M, ky, TYPE.side, fonts.bold, INK);
              if (l.level) textR(truncateText(l.level, fonts.regular, TYPE.side, 54, uni), RIGHTSIDE, ky, TYPE.side, fonts.regular, MUTED);
            }
          },
        });
      }

      if (sectie === "skills" && doc.skills.length) {
        const regels = chipRegels(doc.skills);
        blokken.push({
          hoogte: ZIJ_KOP_H + regels.length * CHIP_RIJ + ZIJ_BLOK_MARGE,
          teken: (top) => {
            let ky = zijKop(L.secties.skills, top) + 2;
            for (const rij of regels) {
              ky -= CHIP_RIJ;
              let cx = M;
              for (const c of rij) {
                rect(cx, ky - 3.6, c.breedte, CHIP_H, CHIP_BG);
                text(c.tekst, cx + 5, ky, TYPE.chip, fonts.semibold, INK2);
                cx += c.breedte + 3;
              }
            }
          },
        });
      }
    }

    // De eigen gegevens van de kandidaat staan er alleen op een CV op naam, en
    // vallen als eerste weg als de kolom vol is.
    if (doc.candidateLines.length) {
      blokken.push({
        hoogte: ZIJ_KOP_H + doc.candidateLines.length * 11 + ZIJ_BLOK_MARGE,
        teken: (top) => {
          let ky = zijKop(L.kandidaat, top);
          for (const l of doc.candidateLines) {
            ky -= 11;
            text(truncateText(l, fonts.regular, TYPE.side, SIDE_W, uni), M, ky, TYPE.side, fonts.regular, INK2);
          }
        },
      });
    }

    return blokken;
  };

  /**
   * Teken de zijkolom van deze pagina. Op pagina 1 alles wat past (minst
   * belangrijke blok valt als eerste weg), op vervolgpagina's alleen de
   * contactkaart — zodat ook een los geprint vel compleet is.
   */
  const drawSide = (top: number, eerste: boolean) => {
    const ruimte = top - BOTTOM;
    let blokken = eerste ? zijBlokken() : zijBlokken().slice(photoImg ? 1 : 0, photoImg ? 2 : 1);
    // Past het niet, laat dan van achter naar voren blokken vallen; de
    // contactkaart (en de foto) blijven altijd staan.
    const vast = photoImg ? 2 : 1;
    while (blokken.length > vast && blokken.reduce((s, b) => s + b.hoogte, 0) > ruimte) {
      blokken = blokken.slice(0, -1);
    }
    let ky = top;
    for (const b of blokken) {
      b.teken(ky);
      ky -= b.hoogte;
    }
    // De haarlijn tussen de kolommen: één lijn van kop tot voet.
    vline(MAIN_X - GUTTER / 2, top + 4, BOTTOM - 2);
  };

  // ---- pagina-mechaniek -----------------------------------------------------

  /** Welke sectie doorloopt op de volgende pagina (dan komt er "(vervolg)" bij). */
  let vervolgTitel: string | null = null;

  const newPage = () => {
    pageCount += 1;
    if (!pass.dry) {
      page = pdf.addPage([W, H]);
      pages.push(page);
    }
    const top = pageCount === 1 ? drawHead1() : drawHead2();
    drawSide(top, pageCount === 1);
    y = top;
    // Een functie die zomaar bovenaan pagina 2 begint, leest als een losse
    // bijlage. Eén regel erboven zegt waar je bent.
    if (pageCount > 1 && vervolgTitel) {
      y -= TYPE.section;
      textTracked(
        `${vervolgTitel.toUpperCase()} (${L.vervolg.toUpperCase()})`,
        MAIN_X,
        y,
        TYPE.section,
        fonts.kop,
        MUTED,
        TYPE.section * TRACK,
        KOP,
      );
      line(MAIN_X, y - 4.5, RIGHT, 0.6, LINE);
      y -= titleGap();
    }
  };

  const ensure = (space: number) => {
    if (y - space < BOTTOM) newPage();
  };

  /** Sectie-overgang: één plek waar de lucht tussen blokken vandaan komt. */
  const gap = () => {
    gapUnits += 1;
    y -= SECTION_GAP * pass.density + pass.gapExtra;
  };

  /**
   * Sectiekop in de hoofdkolom. `firstBlockH` = de hoogte van het eerste item
   * eronder: een titel mag nooit als wees onderaan een pagina achterblijven.
   */
  const sectionTitle = (title: string, firstBlockH: number) => {
    gap();
    const headH = TYPE.section + titleGap();
    if (y - (headH + firstBlockH) < BOTTOM) newPage();
    y -= TYPE.section;
    textTracked(title.toUpperCase(), MAIN_X, y, TYPE.section, fonts.kop, INK, TYPE.section * TRACK, KOP);
    line(MAIN_X, y - 4.5, RIGHT, 0.6, LINE);
    y -= titleGap();
  };

  const paragraph = (
    s: string,
    size: number,
    color: ReturnType<typeof rgb>,
    leading: number,
    x = MAIN_X,
    width = MAIN_W,
    f: PDFFont = fonts.regular,
  ) => {
    for (const l of wrapText(s, f, size, width, uni)) {
      ensure(leading);
      text(l, x, y, size, f, color);
      y -= leading;
    }
  };

  // ---- de hoofdkolom --------------------------------------------------------

  /**
   * "Over Jan": drie à vier zinnen over wie hij is en wat hij kan. Staat
   * bovenaan omdat een opdrachtgever in tien seconden wil weten of hij verder
   * leest. NIET afkappen — kortCv() heeft de lengte al begrensd.
   */
  const drawSummary = () => {
    if (!doc.summary) return;
    const lead = leadLead();
    sectionTitle(doc.summaryLabel, lead * 2);
    for (const alinea of doc.summary.split(/\n\s*\n/)) {
      paragraph(alinea.replace(/\s+/g, " ").trim(), TYPE.lead, INK2, lead);
      y -= 4;
    }
    y += 4 + lead - TYPE.lead;
  };

  /** Certificaten: het poort-filter, dus vol breedte en boven de werkervaring. */
  const drawCertificates = () => {
    if (!doc.certificates.length) return;
    const rowH = (c: (typeof doc.certificates)[number]) => (c.issuer ? 11 + 10 + itemGap() : 11 + itemGap());
    sectionTitle(L.secties.certificates, rowH(doc.certificates[0]));

    doc.certificates.forEach((c, i) => {
      ensure(rowH(c));
      if (i > 0) line(MAIN_X, y + 10, RIGHT, 0.5, HAIR);
      const nameW = c.year ? MAIN_W - YEAR_W : MAIN_W;
      text(truncateText(c.name || "—", fonts.kop, TYPE.cert, nameW, uni), MAIN_X, y, TYPE.cert, fonts.kop, INK, KOP_ZWAAR);
      // Geldigheid is geen bijschrift maar de kern: een verlopen certificaat is
      // een afwijzing. Daarom in INK/bold, niet grijs weggemoffeld.
      if (c.year) textR(truncateText(c.year, fonts.bold, TYPE.period, YEAR_W - 8, uni), RIGHT, y, TYPE.period, fonts.bold, INK);
      y -= 11;
      if (c.issuer) {
        text(truncateText(c.issuer, fonts.regular, TYPE.certSub, MAIN_W, uni), MAIN_X, y, TYPE.certSub, fonts.regular, MUTED);
        y -= 10;
      }
      y -= itemGap();
    });
    y += itemGap() - 2;
  };

  /**
   * Hoogte van een volledig functieblok. Nodig omdat een functie liever in z'n
   * geheel naar de volgende pagina verhuist dan dat kop + één bullet onderaan
   * achterblijven en de rest omslaat — dat leest als een afgekapt CV.
   */
  const jobHeight = (job: (typeof doc.experience)[number]) => {
    let h = 11;
    if ([job.employer, job.location].filter(Boolean).length) h += 11;
    for (const b of job.bullets) {
      h += wrapText(b, fonts.regular, TYPE.bullet, MAIN_W - 12, uni).length * bulletLead();
    }
    return h;
  };

  /**
   * Een gat onderaan de pagina dat groter is dan dit (≈ vier regels) leest als
   * een fout; dan mag een functie wél breken, mits kop + twee bullets blijven
   * staan. Kleinere gaten zijn het waard om een functie heel te houden.
   */
  const GAT_GRENS = 56;

  const drawExperience = () => {
    if (!doc.experience.length) return;
    // Zoveel past er hoogstens op een vervolgpagina (slanke kop + vervolgtitel).
    const pageAvail = H - M - 40 - (TYPE.section + titleGap()) - BOTTOM;
    /** Wat een functieblok minimaal nodig heeft vóórdat het mag breken: kop,
     *  werkgeverregel en twee bullets — echte regels, dus inclusief afbreking. */
    const minHoogte = (job: (typeof doc.experience)[number]) => {
      let h = 11 + ([job.employer, job.location].filter(Boolean).length ? 11 : 0);
      for (const b of job.bullets.slice(0, 2)) {
        h += wrapText(b, fonts.regular, TYPE.bullet, MAIN_W - 12, uni).length * bulletLead();
      }
      return h;
    };

    /** Wat een functie nodig heeft om te mogen beginnen. Past het blok sowieso
     *  nooit op één pagina (heel lange bullet-lijst), dan mág het breken — maar
     *  nooit vóór de tweede bullet. */
    const need = (job: (typeof doc.experience)[number]) => {
      const h = jobHeight(job);
      return h <= pageAvail ? h : minHoogte(job);
    };

    sectionTitle(L.secties.experience, need(doc.experience[0]));
    vervolgTitel = L.secties.experience;

    for (const job of doc.experience) {
      const ruimte = y - BOTTOM;
      // Eerst de nette regel: een functie verhuist in z'n geheel. Alleen als dat
      // een gat van meer dan GAT_GRENS achterlaat, breken we hem toch.
      if (need(job) > ruimte && !(ruimte > GAT_GRENS && ruimte >= minHoogte(job))) newPage();
      const periodW = job.period
        ? fonts.bold.widthOfTextAtSize(sanitizePdfText(job.period, uni), TYPE.period) + 12
        : 0;
      text(
        truncateText(job.role || "—", fonts.kop, TYPE.role, MAIN_W - periodW, uni),
        MAIN_X,
        y,
        TYPE.role,
        fonts.kop,
        INK,
        KOP,
      );
      if (job.period) textR(job.period, RIGHT, y, TYPE.period, fonts.bold, MUTED);
      y -= 11;

      const sub = [job.employer, job.location].filter(Boolean).join("  ·  ");
      if (sub) {
        text(truncateText(sub, fonts.regular, TYPE.sub, MAIN_W, uni), MAIN_X, y, TYPE.sub, fonts.regular, MUTED);
        y -= 11;
      }

      for (const bullet of job.bullets) {
        const lines = wrapText(bullet, fonts.regular, TYPE.bullet, MAIN_W - 12, uni);
        const bl = bulletLead();
        ensure(bl * lines.length);
        lines.forEach((l, i) => {
          // Vierkant blokje i.p.v. een bullet-glyph: zelfde vormtaal als het
          // accentstuk onder de naam.
          if (i === 0) rect(MAIN_X + 0.5, y + 2, 2.6, 2.6, FAINT);
          text(l, MAIN_X + 12, y, TYPE.bullet, fonts.regular, INK2);
          y -= bl;
        });
      }
      y -= jobGap();
    }
    y += jobGap();
    vervolgTitel = null;

    // De oudere/kortere klussen op één regel (zie kortCv in cv-layout.ts).
    if (doc.earlierLine) {
      const lines = wrapText(doc.earlierLine, fonts.regular, TYPE.earlier, MAIN_W, uni);
      ensure(8 + lines.length * 11);
      y -= 8;
      line(MAIN_X, y + 4, RIGHT, 0.5, HAIR);
      for (const l of lines) {
        y -= 11;
        text(l, MAIN_X, y, TYPE.earlier, fonts.regular, MUTED);
      }
      y += 11 - TYPE.earlier;
    }
  };

  const drawEducation = () => {
    if (!doc.education.length) return;
    sectionTitle(L.secties.education, 11 + 10);
    for (const ed of doc.education) {
      ensure(11 + 10);
      const periodW = ed.period
        ? fonts.bold.widthOfTextAtSize(sanitizePdfText(ed.period, uni), TYPE.period) + 12
        : 0;
      text(
        truncateText(ed.degree || ed.school || "—", fonts.bold, 8.75, MAIN_W - periodW, uni),
        MAIN_X,
        y,
        8.75,
        fonts.bold,
        INK,
      );
      if (ed.period) textR(ed.period, RIGHT, y, TYPE.period, fonts.bold, MUTED);
      y -= 11;
      if (ed.degree && ed.school) {
        text(truncateText(ed.school, fonts.regular, 8, MAIN_W, uni), MAIN_X, y, 8, fonts.regular, MUTED);
        y -= 10;
      }
      y -= itemGap() - 3;
    }
    y += itemGap() - 3;
  };

  /** De hoofdkolom-secties; de zijkolom tekent zichzelf in `zijBlokken()`. */
  const tekenHoofd: Record<CvSectionKey, () => void> = {
    summary: drawSummary,
    certificates: drawCertificates,
    experience: drawExperience,
    education: drawEducation,
    skills: () => {},
    languages: () => {},
  };

  const layout = (p: Pass): LayoutResult => {
    pass = p;
    pageCount = 0;
    gapUnits = 0;
    newPage();
    for (const sectie of volgorde) {
      if (!ZIJ_SECTIES.includes(sectie)) tekenHoofd[sectie]();
    }
    return { pageCount, endY: y, gapUnits };
  };

  // ---- meetronden: paginavulling --------------------------------------------
  //
  // Twee kwalen met één mechanisme. Eerst meten op het basisritme, dan bijsturen:
  //
  //  - NET TE LANG: een CV dat 40pt tekortkomt, dumpt "Opleidingen" in z'n
  //    eentje op pagina 2. Dat leest als een fout, niet als een tweede pagina.
  //    Haal dan het ritme aan tot het wél past. Lukt het ook aangehaald niet,
  //    dan is het CV écht langer: laat het basisritme staan en breek gewoon.
  //  - VEEL TE KORT: één functie en twee certificaten laten de onderste helft
  //    leeg; dat oogt als een half ingevuld formulier. Verdeel de resthoogte dan
  //    over de sectie-overgangen.
  const base = layout({ dry: true, gapExtra: 0, density: 1 });
  let density = 1;
  if (base.pageCount > 1) {
    // Fijne trap i.p.v. grove stappen: pak de LOSSTE dichtheid die een pagina
    // scheelt. Een CV dat op 0,9 al past, hoeft niet op 0,6 geperst te worden.
    // Meetronden tekenen niets, dus extra passes kosten vrijwel niets.
    for (let d = 0.95; d >= 0.6 - 1e-9; d -= 0.05) {
      if (layout({ dry: true, gapExtra: 0, density: d }).pageCount < base.pageCount) {
        density = d;
        break;
      }
    }
  }

  let gapExtra = 0;
  if (base.pageCount === 1 && base.gapUnits > 0) {
    const slack = base.endY - BOTTOM;
    // 0,8x i.p.v. alles: de laatste sectie mag niet tegen de voetlijn plakken.
    // De bovengrens is een smaakgrens — meer dan ~40pt tussen twee secties leest
    // niet meer als ritme maar als een gat, en dan is wat leegte onderaan
    // eerlijker.
    let wens = Math.max(0, Math.min(32, (slack * 0.8) / base.gapUnits));
    // Opvullen mag nooit een pagina KOSTEN. Narekenen is de enige betrouwbare
    // check — terugschalen tot het weer past.
    for (let i = 0; i < 8 && wens > 0.5; i++) {
      if (layout({ dry: true, gapExtra: wens, density: 1 }).pageCount === 1) {
        gapExtra = wens;
        break;
      }
      wens *= 0.7;
    }
  }
  layout({ dry: false, gapExtra, density });

  // ---- voetregel ------------------------------------------------------------
  pages.forEach((p, i) => {
    p.drawLine({
      start: { x: M, y: FOOT_RULE },
      end: { x: RIGHT, y: FOOT_RULE },
      thickness: 0.6,
      color: LINE,
    });
    p.drawText(truncateText(doc.footerLine, fonts.regular, TYPE.foot, RIGHT - M - 90, uni), {
      x: M,
      y: FOOT_BASE,
      size: TYPE.foot,
      font: fonts.regular,
      color: MUTED,
    });
    const nr = paginaRegel(doc.taal, i + 1, pages.length);
    p.drawText(nr, {
      x: RIGHT - fonts.semibold.widthOfTextAtSize(nr, TYPE.foot),
      y: FOOT_BASE,
      size: TYPE.foot,
      font: fonts.semibold,
      color: MUTED,
    });
  });

  return pdf.save();
}

/** De eerste regel van het contactblok is "Naam · Functie" (zie cv-layout.ts). */
function contactNaam(doc: CvDoc): string {
  return (doc.contactLines[0] ?? "").split(" · ")[0] ?? "";
}
function contactRol(doc: CvDoc): string {
  return (doc.contactLines[0] ?? "").split(" · ")[1] ?? "";
}

/** Logo als PDF-image, of null als het ontbreekt/onleesbaar is (→ tekst-wordmark). */
async function embedLogo(pdf: PDFDocument, logo: CvPdfAssets["logo"]) {
  if (!logo || ![".png", ".jpg", ".jpeg"].includes(logo.ext)) return null;
  try {
    return logo.ext === ".png" ? await pdf.embedPng(logo.bytes) : await pdf.embedJpg(logo.bytes);
  } catch {
    return null;
  }
}

/**
 * De pasfoto. pdf-lib kent alleen PNG en JPEG; een webp of heic uit een telefoon
 * levert geen fout op maar gewoon geen foto — de zijkolom begint dan met de
 * contactkaart.
 */
async function embedPhoto(pdf: PDFDocument, photo: CvPdfOpties["photo"]) {
  if (!photo?.bytes?.length) return null;
  try {
    const png = photo.mime.includes("png");
    return png ? await pdf.embedPng(photo.bytes) : await pdf.embedJpg(photo.bytes);
  } catch {
    return null;
  }
}
