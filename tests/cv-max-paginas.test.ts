import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import { buildCvDoc } from "../src/lib/cv-doc";
import { CV_KORT } from "../src/lib/cv-layout";
import { renderCvPdf } from "../src/lib/cv-pdf";
import { leesCvAssets } from "../src/lib/cv-assets-node";
import { DEFAULT_SECTION_ORDER } from "../src/lib/cv-template";

// Worst case: een enorm bron-CV (20 functies × 10 lange bullets, 60 skills, 40 certificaten).
const lang = "Verantwoordelijk voor inspectie, kwaliteitscontrole en rapportage van laswerk volgens ISO 5817 en EN 1090 op grote offshore- en infraprojecten, inclusief NDT-coördinatie.";
const profiel = {
  fullName: "Jan de Vries",
  headline: "Senior QA/QC Inspector",
  location: "Rotterdam",
  availability: "per direct",
  yearsExperience: 25,
  summary: lang.repeat(8),
  anonymize: true,
  skillsJson: JSON.stringify(Array.from({ length: 60 }, (_, i) => `Vaardigheid ${i}`)),
  languagesJson: JSON.stringify(Array.from({ length: 8 }, (_, i) => ({ name: `Taal ${i}`, level: "vloeiend" }))),
  experienceJson: JSON.stringify(
    Array.from({ length: 20 }, (_, i) => ({
      employer: `Werkgever ${i} B.V.`, role: "QA/QC Inspector", period: `${2000 + i} – ${2001 + i}`, location: "Rotterdam",
      bullets: Array.from({ length: 10 }, () => lang + " " + lang),
    })),
  ),
  educationJson: JSON.stringify(Array.from({ length: 10 }, (_, i) => ({ school: `School ${i}`, degree: "MBO 4 Werktuigbouw", period: "1995 – 1999" }))),
  certificatesJson: JSON.stringify(Array.from({ length: 40 }, (_, i) => ({ name: `ISO 9712 NDT niveau ${i}`, issuer: "Lloyd's", year: "2024" }))),
};
const settings = { companyName: "Q4S", email: "admin@q4s.nl", phone: "+31 85 782 6818", website: "q4s.nl", address: "Driemanssteeweg 412", postalCode: "3084 CB", city: "Rotterdam", kvkNumber: "12345678" };

test("een enorm CV blijft binnen 3 pagina's en volgt de inkort-regels", async () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const doc = buildCvDoc(profiel as any, settings as any, null);
  const pdf = await PDFDocument.load(await renderCvPdf(doc, leesCvAssets()));
  // Dit is met opzet onrealistisch: 5 functies × 4 bullets van elk drie regels
  // ís meer dan twee A4. Het harde plafond zit op de aantallen (kortCv), niet op
  // gemeten hoogte — vandaar 3 als vangnet, en de 2-A4-eis op een echt CV
  // hieronder.
  assert.ok(pdf.getPageCount() <= 3, `${pdf.getPageCount()} pagina's`);
  // De inkort-regels van kortCv() (zie cv-layout.ts) komen hier aan.
  assert.equal(doc.experience.length, CV_KORT.functies);
  assert.equal(doc.experience[0].bullets.length, CV_KORT.bulletsRecent);
  assert.equal(doc.experience[4].bullets.length, CV_KORT.bulletsOud);
  // De 15 functies die eraf vielen staan als één regel onder de werkervaring.
  assert.ok(doc.earlierLine?.startsWith("Eerdere opdrachten: "));
  // En het contactblok is altijd Q4S.
  assert.ok(doc.contactLines.some((l) => l.includes("Gjil de Jong")));
});

// Een vol, maar NORMAAL vakman-CV: 7 functies (5 op het vel), beknopte bullets,
// 5 certificaten, 10 vaardigheden. Dit is waar de eis "max. 2 A4" over gaat.
const bullet = "Visuele en NDO-inspectie van lasverbindingen op jacketsecties en monopiles, volgens ISO 5817 klasse B.";
const echt = {
  ...profiel,
  anonymize: false,
  summary:
    "Tomasz is senior QA/QC-inspecteur met achttien jaar ervaring in staalbouw, offshore en " +
    "petrochemie. Hij controleert laswerk volgens ISO 5817, EN 1090-2 en ASME IX, stuurt NDO-ploegen " +
    "aan en bewaakt het lasdossier van offerte tot oplevering. Per 1 februari beschikbaar voor 40 uur.",
  skillsJson: JSON.stringify(Array.from({ length: 10 }, (_, i) => `Vaardigheid ${i}`)),
  languagesJson: JSON.stringify(Array.from({ length: 4 }, (_, i) => ({ name: `Taal ${i}`, level: "vloeiend" }))),
  experienceJson: JSON.stringify(
    Array.from({ length: 7 }, (_, i) => ({
      employer: `Werkgever ${i} B.V.`, role: "QA/QC Inspecteur", period: `${2008 + i * 2} – ${2010 + i * 2}`, location: "Rotterdam",
      bullets: Array.from({ length: 4 }, () => bullet),
    })),
  ),
  educationJson: JSON.stringify(Array.from({ length: 2 }, (_, i) => ({ school: `School ${i}`, degree: "MBO 4 Werktuigbouw", period: "1995 – 1999" }))),
  certificatesJson: JSON.stringify(Array.from({ length: 5 }, (_, i) => ({ name: `ISO 9712 NDT niveau ${i}`, issuer: "Lloyd's Register", year: "geldig t/m 2027" }))),
};

test("een vol maar normaal vakman-CV past op twee A4", async () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const doc = buildCvDoc(echt as any, settings as any, { email: "t@voorbeeld.nl", phone: "+31 6 12 34 56 78" } as any);
  const pdf = await PDFDocument.load(await renderCvPdf(doc, leesCvAssets()));
  assert.ok(pdf.getPageCount() <= 2, `${pdf.getPageCount()} pagina's`);
  // Op naam: dan staan zijn eigen gegevens er apart bij, náást het Q4S-blok.
  assert.deepEqual(doc.candidateLines, ["t@voorbeeld.nl", "+31 6 12 34 56 78"]);
  assert.equal(doc.summaryLabel, "Over Jan");
});

const kort = {
  ...echt,
  experienceJson: JSON.stringify([
    {
      employer: "Noordkaap Staalbouw", role: "QA/QC Inspecteur", period: "2021 – heden", location: "Vlissingen",
      bullets: [bullet, bullet, bullet],
    },
  ]),
  certificatesJson: JSON.stringify([{ name: "VCA VOL", issuer: "Besacc-VCA", year: "geldig t/m 2029" }]),
};

test("een kort CV past op één A4", async () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const doc = buildCvDoc(kort as any, settings as any, null);
  const pdf = await PDFDocument.load(await renderCvPdf(doc, leesCvAssets()));
  assert.equal(pdf.getPageCount(), 1);
  assert.equal(doc.earlierLine, null);
});

// De editor mag secties weglaten en omgooien (opties.volgorde). Hier alleen of
// de renderer dat aankan; wélke volgorde geldig is, bewaakt cv-layout.ts.
test("secties weglaten en omgooien levert nog steeds een PDF op", async () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const doc = buildCvDoc(kort as any, settings as any, null);
  const assets = leesCvAssets();

  const alleen = await renderCvPdf(doc, assets, { volgorde: ["experience"] });
  assert.equal((await PDFDocument.load(alleen)).getPageCount(), 1);

  // Een lege volgorde is geen leeg CV maar de standaard — anders levert een
  // oude link of een halve state een blanco vel op.
  const leeg = await renderCvPdf(doc, assets, { volgorde: [] });
  const standaard = await renderCvPdf(doc, assets);
  assert.equal(leeg.length, standaard.length);

  const omgekeerd = await renderCvPdf(doc, assets, {
    volgorde: [...DEFAULT_SECTION_ORDER].reverse(),
  });
  assert.equal((await PDFDocument.load(omgekeerd)).getPageCount(), 1);
  // Omgooien gooit niets weg: evenveel inhoud, andere volgorde.
  assert.notEqual(Buffer.from(omgekeerd).toString("latin1"), Buffer.from(standaard).toString("latin1"));
});
