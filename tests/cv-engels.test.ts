import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { GEEN_CV_ASSETS } from "../src/lib/cv-assets";
import { cvDocVan, cvFileName } from "../src/lib/cv-doc";
import {
  cvOpslaanData, cvWerkVan, eerdereRegel, nederlandseTeksten, overKop, wisselTaal,
} from "../src/lib/cv-layout";
import { renderCvPdf } from "../src/lib/cv-pdf";
import { anoniemNoot, cvLabels, isCvTaal, paginaRegel } from "../src/lib/cv-taal";
import type { CvProfileData } from "../src/lib/cv-profile";

// ---------------------------------------------------------------------------
// HET ENGELSE CV. De knop in de rail van de editor deed eerst niets (een
// `NogNiet`); nu zet hij élk vast woord van het document om en parkeert hij de
// taal die je verlaat. Deze test bewaakt de twee beloften die daarbij horen:
//
//  1. ENGELS IS ÉCHT ENGELS — tot in de PDF. Niet alleen de sectiekoppen, ook
//     "Available:", "Earlier assignments" en de paginaregel.
//  2. NEDERLANDS RAAKT NOOIT KWIJT. Omschakelen bewaart de Nederlandse teksten,
//     en "Opslaan in map" schrijft ze ook ná een Engelse bewerkronde weg — want
//     model CvProfile heeft geen taalkolom (zie cv-layout.ts).
// ---------------------------------------------------------------------------

const AFZENDER = {
  companyName: "Q4S",
  address: "Driemanssteeweg 412",
  postalCode: "3084 CB",
  city: "Rotterdam",
  kvkNumber: "86742193",
  website: "q4s.nl",
};

const SAMENVATTING =
  "Tomasz is senior QA/QC-inspecteur met achttien jaar ervaring in staalbouw en offshore. " +
  "Hij controleert laswerk volgens ISO 5817 en stuurt NDO-ploegen aan.";

/** Zeven functies: vijf op het vel, twee eronder als "Eerdere opdrachten". */
function functie(i: number) {
  return {
    employer: `Werkgever ${i} B.V.`,
    role: "QA/QC Inspecteur",
    period: `${2008 + i} – ${2010 + i}`,
    location: "Rotterdam",
    bullets: ["Visuele inspectie van lasverbindingen volgens ISO 5817 klasse B."],
  };
}

const DATA: CvProfileData = {
  fullName: "Tomasz Nowak",
  headline: "Senior QA/QC Inspecteur",
  location: "Rotterdam",
  availability: "per direct",
  summary: SAMENVATTING,
  yearsExperience: 18,
  skills: ["Lasinspectie", "ISO 5817", "EN 1090-2"],
  languages: [{ name: "Nederlands", level: "vloeiend" }],
  experience: Array.from({ length: 7 }, (_, i) => functie(i)),
  education: [{ school: "ROC Rijnmond", degree: "MBO 4 Werktuigbouw", period: "1995 – 1999" }],
  certificates: [{ name: "VCA VOL", issuer: "Besacc-VCA", year: "geldig t/m 2029" }],
};

// --- De taaltabel -----------------------------------------------------------

test("elke vaste tekst van het CV heeft een Engelse tegenhanger", () => {
  const nl = cvLabels("nl");
  const en = cvLabels("en");

  assert.equal(en.secties.experience, "Work experience");
  assert.equal(en.secties.certificates, "Certifications");
  assert.equal(en.secties.education, "Education");
  assert.equal(en.secties.skills, "Skills");
  assert.equal(en.secties.languages, "Languages");
  assert.equal(en.beschikbaar, "Available");
  assert.equal(en.contact, "Your contact");

  // Geen enkel label mag per ongeluk Nederlands blijven staan.
  for (const sleutel of Object.keys(en.secties) as (keyof typeof en.secties)[]) {
    assert.notEqual(en.secties[sleutel], nl.secties[sleutel], `sectie ${sleutel} is niet vertaald`);
  }
  for (const sleutel of ["profiel", "vervolg", "kandidaat", "contact", "over", "overAnoniem",
    "beschikbaar", "jaarErvaring", "eerdere", "pagina", "paginaVan"] as const) {
    assert.notEqual(en[sleutel], nl[sleutel], `label ${sleutel} is niet vertaald`);
  }

  assert.equal(paginaRegel("en", 2, 3), "Page 2 of 3");
  assert.equal(paginaRegel("nl", 2, 3), "Pagina 2 van 3");
  assert.ok(anoniemNoot("en", "Q4S").startsWith("This CV has been anonymised."));
  assert.ok(anoniemNoot("en", "Q4S").includes("Q4S"));

  // Onzin uit een oude link of een halve state levert het Nederlandse CV op.
  assert.equal(cvLabels(null), nl);
  assert.equal(cvLabels("de" as never), nl);
  assert.equal(isCvTaal("en"), true);
  assert.equal(isCvTaal("de"), false);

  assert.equal(overKop("Tomasz Nowak", false, "en"), "About Tomasz");
  assert.equal(overKop("Tomasz N.", true, "en"), "About the candidate");
  assert.equal(overKop("Tomasz Nowak", false), "Over Tomasz");
});

// --- Omschakelen zonder iets kwijt te raken ---------------------------------

test("omschakelen naar Engels bewaart de Nederlandse teksten", () => {
  const nl = cvWerkVan(DATA, false, false);
  assert.equal(nl.taal, "nl");
  assert.equal(nl.anderetaal, null);

  // Dezelfde taal kiezen is geen bewerking (anders vult Ctrl+Z zich met niets).
  assert.equal(wisselTaal(nl, "nl"), nl);

  // De eerste keer Engels: de Nederlandse teksten als beginpunt, als KOPIE.
  const en = wisselTaal(nl, "en");
  assert.equal(en.taal, "en");
  assert.equal(en.data.summary, SAMENVATTING);
  assert.notEqual(en.data.skills, nl.data.skills);
  assert.notEqual(en.data.experience[0], nl.data.experience[0]);
  assert.equal(en.anderetaal?.data, nl.data);

  // Het Engelse CV omtypen raakt de Nederlandse versie niet.
  const engels = {
    ...en,
    data: {
      ...en.data,
      summary: "Tomasz is a senior QA/QC inspector with eighteen years of experience.",
      headline: "Senior QA/QC Inspector",
    },
  };
  const terug = wisselTaal(engels, "nl");
  assert.equal(terug.taal, "nl");
  assert.equal(terug.data.summary, SAMENVATTING);
  assert.equal(nederlandseTeksten(terug).data.summary, SAMENVATTING);

  // En het Engelse werk staat er ná het heen-en-weer nog steeds.
  const weerEngels = wisselTaal(terug, "en");
  assert.ok(weerEngels.data.summary.startsWith("Tomasz is a senior QA/QC inspector"));
});

test("opslaan in de map legt het NEDERLANDSE CV vast, ook vanuit het Engels", () => {
  const nl = cvWerkVan(DATA, false, false);
  const engels = wisselTaal(nl, "en");
  const omgetypt = {
    ...engels,
    data: { ...engels.data, summary: "English summary.", fullName: "Tomasz Nowak" },
  };

  // Wat de database in gaat is het Nederlandse CV — een Engelse versie kan er
  // niet náást bewaard worden, en overschrijven zou onomkeerbaar zijn.
  const opgeslagen = cvOpslaanData(omgetypt);
  assert.equal(opgeslagen.summary, SAMENVATTING);
  // Mét de verborgen functies, net als vanuit het Nederlands (CV_KORT-regels).
  assert.equal(opgeslagen.experience.length, DATA.experience.length);
  assert.deepEqual(opgeslagen.experience.map((e) => e.employer), DATA.experience.map((e) => e.employer));
  // Vanuit het Nederlands verandert er niets aan het bestaande gedrag.
  assert.deepEqual(cvOpslaanData(nl), opgeslagen);
});

test("de regel met eerdere opdrachten volgt de taal, de klussen zelf niet", () => {
  const { verborgen } = cvWerkVan(DATA, false, false);
  assert.ok(verborgen.length > 0);
  assert.ok(eerdereRegel(verborgen, "en")?.startsWith("Earlier assignments: "));
  assert.ok(eerdereRegel(verborgen)?.startsWith("Eerdere opdrachten: "));
  // De namen van de werkgevers blijven staan zoals ze op het bron-CV staan.
  assert.ok(eerdereRegel(verborgen, "en")?.includes(verborgen[0].employer));
  assert.equal(eerdereRegel([], "en"), null);
});

// --- Het document zelf ------------------------------------------------------

function docVan(taal: "nl" | "en", anoniem = false) {
  const werk = cvWerkVan(DATA, anoniem, false, undefined, taal);
  return cvDocVan(
    { data: werk.data, verborgen: werk.verborgen, anonymize: anoniem, taal },
    AFZENDER,
    null,
  );
}

test("een Engels CV krijgt Engelse koppen, meta-regel en bestandsnaam", () => {
  const en = docVan("en");
  const nl = docVan("nl");

  assert.equal(en.taal, "en");
  assert.equal(en.summaryLabel, "About Tomasz");
  assert.equal(en.contactLabel, "Your contact");
  assert.ok(en.metaLine.includes("Available: per direct"));
  assert.ok(en.metaLine.includes("18 years of experience"));
  assert.ok(en.earlierLine?.startsWith("Earlier assignments: "));
  assert.equal(en.labels.secties.experience, "Work experience");

  assert.equal(nl.summaryLabel, "Over Tomasz");
  assert.ok(nl.metaLine.includes("Beschikbaar: per direct"));
  assert.ok(nl.metaLine.includes("18 jaar ervaring"));

  // Het contactblok is in beide talen dat van Q4S.
  assert.deepEqual(en.contactLines, nl.contactLines);

  // Twee downloads van dezelfde kandidaat mogen elkaar niet overschrijven.
  assert.equal(cvFileName(en, "pdf"), "Q4S-CV-Tomasz-Nowak-EN.pdf");
  assert.equal(cvFileName(nl, "pdf"), "Q4S-CV-Tomasz-Nowak.pdf");
  assert.equal(cvFileName(en, "docx"), "Q4S-CV-Tomasz-Nowak-EN.docx");
});

test("de anonimiseer-noot staat in de taal van het CV, en alleen op een anoniem CV", () => {
  const anoniemEn = docVan("en", true);
  const anoniemNl = docVan("nl", true);

  assert.equal(anoniemEn.displayName, "Tomasz N.");
  assert.equal(anoniemEn.summaryLabel, "About the candidate");
  assert.ok(anoniemEn.anonymNote?.startsWith("This CV has been anonymised."));
  assert.ok(anoniemNl.anonymNote?.startsWith("Dit CV is geanonimiseerd."));
  assert.equal(docVan("en").anonymNote, null);
  assert.equal(docVan("nl").anonymNote, null);
});

// --- En zo komt het op papier -----------------------------------------------

// Read compressed content streams, joining the individually drawn capitals.
async function pdfTekst(bytes: Uint8Array) {
  const pdf = await PDFDocument.load(bytes);
  return pdf.context.enumerateIndirectObjects().flatMap(([, obj]) => {
    if (!(obj instanceof PDFRawStream)) return [];
    const stream = Buffer.from(decodePDFRawStream(obj).decode()).toString("latin1");
    return Array.from(stream.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g), m => Buffer.from(m[1], "hex").toString("latin1"));
  }).join("");
}

test("de PDF rolt er in de gekozen taal uit", async () => {
  const nlBytes = await renderCvPdf(docVan("nl"), GEEN_CV_ASSETS);
  const enBytes = await renderCvPdf(docVan("en"), GEEN_CV_ASSETS);

  const nl = await pdfTekst(nlBytes);
  // Faalt deze, dan is de rest hieronder niet te vertrouwen: pdf-lib schrijft de
  // tekst dan anders weg (bv. gecomprimeerde content streams).
  assert.ok(nl.includes("KANDIDAATPROFIEL"), "kon de tekst niet uit de PDF lezen");
  assert.ok(nl.includes("WERKERVARING"));
  assert.ok(nl.includes("Beschikbaar: per direct"));
  assert.ok(nl.includes("Eerdere opdrachten: "));
  assert.ok(nl.includes("Pagina 1 van "));

  const en = await pdfTekst(enBytes);
  assert.ok(en.includes("CANDIDATE PROFILE"));
  assert.ok(en.includes("WORK EXPERIENCE"));
  assert.ok(en.includes("CERTIFICATIONS"));
  assert.ok(en.includes("EDUCATION"));
  assert.ok(en.includes("Available: per direct"));
  assert.ok(en.includes("18 years of experience"));
  assert.ok(en.includes("Earlier assignments: "));
  assert.ok(en.includes("Page 1 of "));

  // Geen half-vertaald document: geen Nederlands woord blijft op het Engelse CV
  // staan (en andersom).
  for (const woord of ["KANDIDAATPROFIEL", "WERKERVARING", "OPLEIDINGEN", "CERTIFICATEN",
    "Beschikbaar", "Eerdere opdrachten", "Pagina 1 van"]) {
    assert.ok(!en.includes(woord), `“${woord}” staat nog op het Engelse CV`);
  }
  for (const woord of ["CANDIDATE PROFILE", "WORK EXPERIENCE", "Available:", "Page 1 of"]) {
    assert.ok(!nl.includes(woord), `“${woord}” staat op het Nederlandse CV`);
  }

  // De inhoud blijft dezelfde: alleen de vaste woorden wisselen.
  assert.ok(en.includes("Werkgever 0 B.V."));
  assert.equal((await PDFDocument.load(enBytes)).getPageCount(), 1);
  assert.equal((await PDFDocument.load(nlBytes)).getPageCount(), 1);
});
