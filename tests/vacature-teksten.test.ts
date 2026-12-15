import { test } from "node:test";
import assert from "node:assert/strict";
import { TEKST_SECTIES } from "../src/lib/online-flow";
import { LINKEDIN_MAX, buildLinkedinPost, postLength } from "../src/lib/linkedin-template";
import {
  KANALEN,
  gevuldeSecties,
  missendeSecties,
  postInput,
  regels,
  websiteSecties,
  websiteTekst,
  type VacatureTekst,
} from "../src/lib/vacature-teksten";

/** Een uitgewerkte vacature; per test laten we er iets weg. */
function tekst(extra: Partial<VacatureTekst> = {}): VacatureTekst {
  return {
    functie: "NDO Inspecteur Level 2",
    discipline: "NDO",
    plaats: "IJmuiden",
    dienstverband: "ZZP / Freelance",
    vergoeding: "€ 65–75 p/u",
    duur: "6 maanden",
    samenvatting: "Je inspecteert leidingwerk op een groot onderhoudsproject. Jij bepaalt of het veilig is.",
    werkzaamheden: "Inspecteren van leidingwerk\nRapporteren in het systeem\n- Afstemmen met de uitvoerder",
    eisen: "NDO Level 2 (UT/RT)\nVCA-VOL",
    pre: "Ervaring op terminals",
    slug: "ndo-inspecteur-level-2",
    ruweTekst: "Zoals binnengekomen…",
    ...extra,
  };
}

// --- Regels -----------------------------------------------------------------

test("regels haalt bullets en lege regels weg", () => {
  assert.deepEqual(regels("- een\n\n• twee\n  * drie  \n"), ["een", "twee", "drie"]);
  assert.deepEqual(regels(null), []);
  assert.deepEqual(regels("   "), []);
});

// --- De secties van de website ----------------------------------------------

test("de website heeft precies de drie secties die de flow aftelt, plus Pré", () => {
  const s = websiteSecties(tekst());
  assert.deepEqual(s.map((x) => x.titel), ["Over de functie", "Werkzaamheden", "Functie-eisen", "Pré"]);
  assert.equal(s.filter((x) => x.nodig).length, TEKST_SECTIES);
  assert.equal(s.find((x) => x.titel === "Pré")!.nodig, false);
});

test("gevuldeSecties telt alleen de nodige secties; Pré weegt niet mee", () => {
  assert.equal(gevuldeSecties(tekst()), TEKST_SECTIES);
  assert.equal(gevuldeSecties(tekst({ pre: "" })), TEKST_SECTIES);
  assert.equal(gevuldeSecties(tekst({ eisen: "" })), TEKST_SECTIES - 1);
  assert.equal(gevuldeSecties(tekst({ samenvatting: "", werkzaamheden: "", eisen: "" })), 0);
});

test("missendeSecties noemt wat er nog moet gebeuren", () => {
  assert.deepEqual(missendeSecties(tekst()), []);
  assert.deepEqual(missendeSecties(tekst({ samenvatting: "  ", eisen: "" })), ["Over de functie", "Functie-eisen"]);
});

// --- De tekst om te kopiëren ------------------------------------------------

test("websiteTekst zet functie, praktische regel en de secties onder elkaar", () => {
  const uit = websiteTekst(tekst());
  const blokken = uit.split("\n\n");
  assert.equal(blokken[0], "NDO Inspecteur Level 2");
  assert.equal(blokken[1], "IJmuiden · ZZP / Freelance · € 65–75 p/u · 6 maanden");
  // Eén regel = lopende tekst, meer regels = een opsomming met streepjes.
  assert.ok(uit.includes("Over de functie\nJe inspecteert"));
  assert.ok(uit.includes("Functie-eisen\n- NDO Level 2 (UT/RT)\n- VCA-VOL"));
  // Lege secties komen er niet in.
  assert.ok(!websiteTekst(tekst({ pre: "" })).includes("Pré"));
});

// --- De LinkedIn-variant ----------------------------------------------------

test("postInput vult het vaste LinkedIn-format met de vacature en Q4S-contact", () => {
  const inp = postInput(tekst(), "Q4S");
  assert.equal(inp.title, "NDO Inspecteur Level 2");
  assert.deepEqual(inp.requirements, ["NDO Level 2 (UT/RT)", "VCA-VOL"]);
  assert.equal(inp.responsibilities.length, 3);
  assert.equal(inp.applyUrl, "https://www.q4s.nl/nl/vacatures/ndo-inspecteur-level-2");
  // Zonder slug wijst de link naar het vacature-overzicht.
  assert.equal(postInput(tekst({ slug: null }), "Q4S").applyUrl, "https://www.q4s.nl/nl/vacatures");
  // "Wat bieden wij" blijft leeg: dan vult het format de vaste Q4S-punten in.
  assert.deepEqual(inp.offer, []);
  assert.equal(inp.contactEmail, "cv@q4s.nl");
  assert.equal(inp.companyName, "Q4S");
  assert.equal(postInput(tekst(), "").companyName, "Q4S");
});

test("de LinkedIn-variant is korter dan de limiet en noemt de functie", () => {
  const post = buildLinkedinPost(postInput(tekst(), "Q4S"));
  assert.ok(postLength(post) > 0);
  assert.ok(postLength(post) <= LINKEDIN_MAX);
  assert.ok(post.includes("IJmuiden"));
});

// --- De kanalen -------------------------------------------------------------

test("Instagram en TikTok openen alleen handmatig, zonder vacaturegegevens in de URL", () => {
  assert.deepEqual(KANALEN.map((k) => k.id), ["WEBSITE", "LINKEDIN", "INSTAGRAM", "TIKTOK"]);
  assert.deepEqual(KANALEN.filter((k) => "open" in k).map((k) => k.label), ["Instagram", "TikTok"]);
  assert.equal(KANALEN.find((k) => k.id === "LINKEDIN")!.max, LINKEDIN_MAX);
  assert.deepEqual(KANALEN.flatMap(k => "open" in k ? [k.open] : []), ["https://www.instagram.com/", "https://www.tiktok.com/tiktokstudio/upload"]);
  // De lange tekst op de website heeft geen tekenlimiet.
  assert.equal(KANALEN.find((k) => k.id === "WEBSITE")!.max, null);
});
