import assert from "node:assert/strict";
import test from "node:test";
import {
  CV_PROEF_MAX_MB, CV_PROEF_SLEUTEL, controleerProefBestand, isProefUitlezenVerzoek,
  leesProefCv, ontbrekendeAiSleutel, proefGrootteFout, proefSleutelWaarschuwing,
  type ProefBestandUitslag,
} from "../src/lib/cv-proef";
import { MAX_UPLOAD_BYTES } from "../src/lib/upload-policy";

// --- De uitzondering op de alleen-lezen-blokkade (eigenaar akkoord 2026-12-13) ---

test("alleen POST op precies /api/cv-opmaak/uitlezen is de uitzondering", () => {
  assert.ok(isProefUitlezenVerzoek("POST", "/api/cv-opmaak/uitlezen"));
  // Niet: een ander pad, een pad eronder, een andere methode, andere schrijfwijze.
  for (const [m, p] of [
    ["GET", "/api/cv-opmaak/uitlezen"],
    ["PUT", "/api/cv-opmaak/uitlezen"],
    ["DELETE", "/api/cv-opmaak/uitlezen"],
    ["post", "/api/cv-opmaak/uitlezen"],
    ["POST", "/api/cv-opmaak/uitlezen/"],
    ["POST", "/api/cv-opmaak/uitlezen/opslaan"],
    ["POST", "/api/cv-opmaak/Uitlezen"],
    ["POST", "/api/cv-opmaak/uitlezenx"],
    ["POST", "/cv-opmaak/uitlezen"],
  ] as const) {
    assert.ok(!isProefUitlezenVerzoek(m, p), `${m} ${p}`);
  }
});

// --- Welk bestand mag erin? -------------------------------------------------

/** De melding uit een afgekeurde uitslag (of "" als hij juist is goedgekeurd). */
function afkeuring(uitslag: ProefBestandUitslag): string {
  return uitslag.ok ? "" : uitslag.fout;
}

test("bestandscontrole: soort en grootte", () => {
  assert.deepEqual(controleerProefBestand({ grootte: 1000, soort: "pdf" }), { ok: true, soort: "pdf" });
  assert.deepEqual(controleerProefBestand({ grootte: 1000, soort: "docx" }), { ok: true, soort: "docx" });
  assert.deepEqual(controleerProefBestand({ grootte: MAX_UPLOAD_BYTES, soort: "image" }), {
    ok: true,
    soort: "image",
  });

  assert.match(afkeuring(controleerProefBestand({ grootte: 0, soort: "pdf" })), /leeg/i);
  assert.match(afkeuring(controleerProefBestand({ grootte: -1, soort: "pdf" })), /leeg/i);
  assert.match(afkeuring(controleerProefBestand({ grootte: NaN, soort: "pdf" })), /leeg/i);
  assert.match(
    afkeuring(controleerProefBestand({ grootte: MAX_UPLOAD_BYTES + 1, soort: "pdf" })),
    new RegExp(`${CV_PROEF_MAX_MB} MB`),
  );
  // Onbekend formaat (.doc, .zip, een losse tekstfile): resolveSourceKind geeft null.
  assert.match(afkeuring(controleerProefBestand({ grootte: 1000, soort: null })), /PDF, Word/);

  // De browser checkt alvast de omvang, zonder het bestandstype te kennen.
  assert.equal(proefGrootteFout(1000), null);
  assert.match(proefGrootteFout(MAX_UPLOAD_BYTES + 1) ?? "", /te groot/);
  assert.match(proefGrootteFout(0) ?? "", /leeg/);
});

// --- Zonder AI-sleutel: welke instelling ontbreekt? -------------------------

test("de melding noemt de sleutel én waar hij hoort", () => {
  const geen = { vision: false, tekst: false };
  const alles = { vision: true, tekst: true };

  assert.equal(ontbrekendeAiSleutel("pdf", alles), null);
  assert.equal(ontbrekendeAiSleutel("docx", alles), null);

  const pdf = ontbrekendeAiSleutel("pdf", geen) ?? "";
  assert.match(pdf, /Gemini/);
  assert.match(pdf, /Anthropic/);
  assert.match(pdf, /api-sleutels/);
  // Een PDF kan ook met alleen een vision-sleutel; de tekstroute doet er niet toe.
  assert.equal(ontbrekendeAiSleutel("pdf", { vision: true, tekst: false }), null);
  assert.equal(ontbrekendeAiSleutel("image", { vision: true, tekst: false }), null);

  const docx = ontbrekendeAiSleutel("docx", { vision: true, tekst: false }) ?? "";
  assert.match(docx, /Word/);
  assert.match(docx, /OpenRouter/);
  assert.match(docx, /api-sleutels/);
  assert.equal(ontbrekendeAiSleutel("docx", { vision: false, tekst: true }), null);
});

test("de waarschuwing boven de uploadzone past bij wat er ingesteld is", () => {
  assert.equal(proefSleutelWaarschuwing({ vision: true, tekst: true }), null);
  assert.match(proefSleutelWaarschuwing({ vision: false, tekst: false }) ?? "", /nog geen AI-sleutel/);
  assert.match(proefSleutelWaarschuwing({ vision: false, tekst: true }) ?? "", /alleen Word/);
  assert.match(proefSleutelWaarschuwing({ vision: true, tekst: false }) ?? "", /Word \(\.docx\) niet/);
});

// --- Het uitgelezen CV onderweg naar de editor ------------------------------

const CV = {
  fullName: "Jan de Vries",
  headline: "QA/QC Inspector",
  location: "Rotterdam",
  availability: "per direct",
  summary: "Hij werkt al 12 jaar in de staalbouw.",
  yearsExperience: 12,
  skills: ["ASME IX"],
  languages: [{ name: "Nederlands", level: "moedertaal" }],
  experience: [{ employer: "Mammoet", role: "Inspecteur", period: "2019 – heden", location: "Schiedam", bullets: ["Lasnaden gekeurd"] }],
  education: [],
  certificates: [],
};

test("sessionStorage → proef-CV, en rommel wordt netjes niets", () => {
  const goed = leesProefCv(JSON.stringify({ cv: CV, bron: "cv-jan.pdf", uitgelezen: "2026-12-13T10:00:00.000Z" }));
  assert.equal(goed?.cv.fullName, "Jan de Vries");
  assert.equal(goed?.bron, "cv-jan.pdf");
  assert.equal(goed?.uitgelezen, "2026-12-13T10:00:00.000Z");
  assert.equal(goed?.cv.experience.length, 1);

  // Bron/datum mogen ontbreken — dan is het null, niet een lege string.
  const kaal = leesProefCv(JSON.stringify({ cv: CV }));
  assert.equal(kaal?.bron, null);
  assert.equal(kaal?.uitgelezen, null);

  for (const raw of [
    null,
    undefined,
    "",
    "geen json",
    "{}",
    JSON.stringify({ cv: { fullName: 42 } }),
    // Niets uitgelezen (geen naam én geen ervaring) is geen bruikbaar CV.
    JSON.stringify({ cv: { ...CV, fullName: "", experience: [] } }),
  ]) {
    assert.equal(leesProefCv(raw), null, String(raw));
  }

  // Eén sleutel, zodat de pagina en de editor niet langs elkaar heen praten.
  assert.equal(CV_PROEF_SLEUTEL, "q4s:cv-opmaak:proef");
});
