import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import fontkit from "@pdf-lib/fontkit";
import { PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { buildCvDoc } from "../src/lib/cv-doc";
import {
  CV_ASSET_PADEN,
  GEEN_CV_ASSETS,
  type CvFontBytes,
  type CvPdfAssets,
} from "../src/lib/cv-assets";
import { leesCvAssets } from "../src/lib/cv-assets-node";
import { embedCvFonts } from "../src/lib/cv-fonts";
import { renderCvPdf } from "../src/lib/cv-pdf";
import { leesHuisstijlFont, leesHuisstijlFonts } from "../src/lib/cv-systeemfonts";

/**
 * DE TERUGVAL OP EEN MACHINE ZÓNDER DE HUISSTIJLFONTS.
 *
 * Het CV staat sinds 2026-12-13 in Bahnschrift (koppen) + Segoe UI (tekst).
 * Dat zijn Microsoft-fonts: ze staan niet in de repo en worden tijdens het
 * draaien uit `C:/Windows/Fonts` gelezen. Op Vercel/Linux bestaan ze niet — en
 * dáár gaat deze test over. Er mag dan nooit iets breken; het CV rolt uit in
 * Inter, precies zoals vóór die datum.
 *
 * Deze test draait daarom op élk platform: de "fonts ontbreken"-kant altijd, de
 * "fonts zijn er"-kant alleen waar ze echt staan.
 */

const settings = {
  companyName: "Q4S",
  email: "admin@q4s.nl",
  phone: "+31 85 782 6818",
  website: "q4s.nl",
  address: "Driemanssteeweg 412",
  postalCode: "3084 CB",
  city: "Rotterdam",
  kvkNumber: "12345678",
};

const profiel = {
  // Poolse diakrieten: juist dáárvoor wordt er een echt lettertype ingesloten.
  // Precies de naam die destijds misging — mét de kleine 'w' die uit het
  // ingesloten font verdween (zie de test onderaan dit bestand).
  fullName: "Michał Wiśniewski",
  headline: "QA/QC Inspecteur · Lassen & NDO",
  location: "Rotterdam",
  availability: "per direct",
  yearsExperience: 11,
  anonymize: false,
  summary: "Michał is QA/QC-inspecteur met elf jaar ervaring in staalbouw en offshore.",
  skillsJson: JSON.stringify(["ISO 5817", "EN 1090", "PT / MT"]),
  languagesJson: JSON.stringify([{ name: "Pools", level: "moedertaal" }]),
  experienceJson: JSON.stringify([
    {
      employer: "Noordkaap Staalbouw",
      role: "QA/QC Inspecteur",
      period: "2021 – heden",
      location: "Vlissingen",
      bullets: ["Visuele en NDO-inspectie van lasverbindingen volgens ISO 5817 klasse B."],
    },
  ]),
  educationJson: JSON.stringify([{ school: "ROC Zeeland", degree: "MBO 4", period: "2010 – 2014" }]),
  certificatesJson: JSON.stringify([{ name: "VCA VOL", issuer: "Besacc-VCA", year: "2029" }]),
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const doc = buildCvDoc(profiel as any, settings as any, null);

/**
 * De terugval-assets, rechtstreeks uit `public/fonts/` — precies wat
 * `leesCvAssets()` opbouwt zodra de huisstijlfonts ontbreken. Niet via
 * `leesCvAssets()` zelf, want op een Windows-werkplek geeft die juist wél de
 * huisstijl terug.
 */
function interAssets(): CvPdfAssets {
  const lees = (bestand: string) =>
    new Uint8Array(fs.readFileSync(path.join(process.cwd(), "public", ...bestand.split("/"))));
  const p = CV_ASSET_PADEN.fonts;
  const fonts: CvFontBytes = {
    regular: lees(p.regular),
    semibold: lees(p.semibold),
    bold: lees(p.bold),
    kop: null,
  };
  return { fonts, logo: leesCvAssets().logo };
}

test("zonder de huisstijlfonts op de machine valt alles terug op Inter", async () => {
  // Een map waar ze gegarandeerd niet staan: dat is Vercel/Linux, nagebootst.
  assert.equal(leesHuisstijlFonts(os.tmpdir()), null);
  assert.equal(leesHuisstijlFont("kop", os.tmpdir()), null);

  // En dan rolt er gewoon een CV uit, met de accenten intact.
  const bytes = await renderCvPdf(doc, interAssets());
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 1);
  const namen = await ingeslotenFonts(bytes);
  assert.ok(namen.some((n) => n.includes("Inter")), `Inter hoort ingesloten te zijn: ${namen}`);
  assert.ok(!namen.some((n) => n.includes("Bahnschrift")), `geen huisstijlfont verwacht: ${namen}`);
});

test("zonder kop-font gaan de koppen in bold — en worden ze niet aangezet", async () => {
  const pdf = await PDFDocument.create();
  const fonts = await embedCvFonts(pdf, interAssets().fonts);
  assert.equal(fonts.huisstijl, false);
  assert.equal(fonts.kop, fonts.bold);
  // Inter Bold ís al vet; daar hoort geen omlijning overheen.
  assert.equal(fonts.kopAanzet, 0);
  assert.equal(fonts.kopZwaarAanzet, 0);
  assert.equal(fonts.embedded, true);
});

test("zonder enig lettertype blijft Helvetica over, en nog steeds een PDF", async () => {
  const pdf = await PDFDocument.create();
  const fonts = await embedCvFonts(pdf, null);
  assert.equal(fonts.embedded, false);
  assert.equal(fonts.huisstijl, false);

  const bytes = await renderCvPdf(doc, GEEN_CV_ASSETS);
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
});

test("staan de huisstijlfonts er wél, dan zitten ze ook écht in de PDF", async (t) => {
  const huisstijl = leesHuisstijlFonts();
  if (!huisstijl) {
    t.skip("geen Bahnschrift/Segoe UI op deze machine — dat is precies de terugval hierboven");
    return;
  }

  const pdf = await PDFDocument.create();
  const fonts = await embedCvFonts(pdf, huisstijl);
  assert.equal(fonts.huisstijl, true);
  assert.notEqual(fonts.kop, fonts.bold);
  // De koppen worden aangezet omdat Bahnschrift maar één gewicht in het bestand
  // heeft; zonder dat staan ze te licht (zie AANZET in cv-fonts.ts).
  assert.ok(fonts.kopAanzet > 0 && fonts.kopZwaarAanzet > fonts.kopAanzet);

  const bytes = await renderCvPdf(doc, { ...leesCvAssets(), fonts: huisstijl });
  const namen = await ingeslotenFonts(bytes);
  assert.ok(namen.some((n) => n.includes("Segoe")), `lopende tekst ontbreekt: ${namen.join(", ")}`);
  assert.ok(namen.some((n) => n.includes("Bahnschrift")), `koppen ontbreken: ${namen.join(", ")}`);
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
});

/**
 * De reden dat de koppen worden aangezet in plaats van uit de gewichtsas van
 * Bahnschrift gesneden: @pdf-lib/fontkit sloopt daarbij gliefen (zie AANZET in
 * cv-fonts.ts). Deze test bewaakt dat het ingesloten font gewoon héél is — want
 * dát was wat er misging: de 'w' van Wiśniewski verdween.
 */
test("elke letter van een Poolse naam staat heel in het ingesloten font", async (t) => {
  const huisstijl = leesHuisstijlFonts();
  if (!huisstijl) {
    t.skip("geen Bahnschrift/Segoe UI op deze machine");
    return;
  }
  const bytes = await renderCvPdf(doc, { ...leesCvAssets(), fonts: huisstijl });
  const bron = fontkit.create(Buffer.from(huisstijl.kop!));

  for (const sub of await ingeslotenTtfs(bytes)) {
    for (let gid = 0; gid < sub.numGlyphs; gid++) {
      const { minX, maxX, minY, maxY } = sub.getGlyph(gid).path.bbox;
      if (!Number.isFinite(minX)) continue; // lege glief (spatie)
      assert.ok(
        Math.abs(minX) < bron.unitsPerEm * 2 && Math.abs(maxX) < bron.unitsPerEm * 2 &&
          Math.abs(minY) < bron.unitsPerEm * 2 && Math.abs(maxY) < bron.unitsPerEm * 2,
        `glief ${gid} loopt uit de band: ${JSON.stringify({ minX, maxX, minY, maxY })}`,
      );
    }
  }

  // En de 'w' zelf: even breed in de subset als in het bronbestand.
  const w = bron.layout("w").glyphs[0];
  const subsets = await ingeslotenTtfs(bytes);
  const breedtes = subsets.flatMap((s) =>
    Array.from({ length: s.numGlyphs }, (_, g) => s.getGlyph(g).path.bbox.maxX),
  );
  assert.ok(
    breedtes.some((b) => Math.abs(b - w.path.bbox.maxX) < 2),
    "de 'w' komt niet in volle breedte voor in de ingesloten fonts",
  );
});

/**
 * De namen van de lettertypen die écht in de PDF zitten.
 *
 * Een naam alleen zegt niets — die mag ook naar een font op de computer van de
 * lezer verwijzen. Daarom wordt hier gezocht naar de font-beschrijvingen mét een
 * `/FontFile2`: dat ís het ingesloten .ttf. Zoeken in de ruwe bytes werkt niet,
 * want pdf-lib stopt de objecten gecomprimeerd in object streams.
 */
async function ingeslotenFonts(bytes: Uint8Array): Promise<string[]> {
  const pdf = await PDFDocument.load(bytes);
  const namen = new Set<string>();
  for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict)) continue;
    if (!obj.get(PDFName.of("FontFile2"))) continue;
    const naam = obj.get(PDFName.of("FontName"));
    if (naam) namen.add(naam.toString());
  }
  return [...namen];
}

/**
 * Dezelfde ingesloten .ttf's, maar dan uitgepakt en gelezen — zodat de gliefen
 * zelf nagelopen kunnen worden. De `/FontFile2` staat Flate-gecomprimeerd in de
 * PDF; `decodePDFRawStream` pakt hem uit, fontkit leest de bytes terug.
 */
async function ingeslotenTtfs(bytes: Uint8Array): Promise<fontkit.Font[]> {
  const pdf = await PDFDocument.load(bytes);
  const fonts: fontkit.Font[] = [];
  for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict)) continue;
    const verwijzing = obj.get(PDFName.of("FontFile2"));
    if (!verwijzing) continue;
    const stream = pdf.context.lookup(verwijzing);
    if (!(stream instanceof PDFRawStream)) continue;
    fonts.push(fontkit.create(Buffer.from(decodePDFRawStream(stream).decode())));
  }
  return fonts;
}
