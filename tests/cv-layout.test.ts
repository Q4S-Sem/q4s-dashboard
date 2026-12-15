import assert from "node:assert/strict";
import test from "node:test";
import {
  CV_CONTACT, CV_KORT, cvContactRegels, cvMappen, cvOpslaanData, cvWerkVan, disciplineLabel, eerdereRegel,
  inMap, inWeergave, inZijkolom, klusRegel, kortCv, LEGE_FUNCTIE, maandLabel, maandSleutel,
  naIndex, overKop, sectieAan, sectieAantal, toonAlleFuncties, toonFunctie, verbergFunctie,
  verschuif, verschuifSectie, vervang, voornaam, weggelatenSecties, wisselSectie, zoekTekst,
  zonder, Q4S_CONTACT_PHONE,
  type CvRij, type CvWerk,
} from "../src/lib/cv-layout";
import { cvDocVan } from "../src/lib/cv-doc";
import { DEFAULT_SECTION_ORDER } from "../src/lib/cv-template";
import type { CvProfileData } from "../src/lib/cv-profile";

// --- Het vaste contactblok -------------------------------------------------

test("het contactblok op het CV is Gjil, met beide e-mailadressen", () => {
  const regels = cvContactRegels();
  assert.equal(regels[0], "Gjil de Jong · Recruiter");
  assert.ok(regels.includes("+31 6 83859566"));
  assert.ok(regels.includes("gjil.dejong@q4s.nl"));
  assert.ok(regels.includes("info@q4s.nl"));
  assert.ok(regels.includes("q4s.nl"));
  // Eén bron: de vacatureposts halen hetzelfde nummer hiervandaan.
  assert.equal(Q4S_CONTACT_PHONE, CV_CONTACT.telefoon);
});

// --- Korter: maximaal 5 functies, de rest op één regel ----------------------

function functie(i: number, bullets = 6) {
  return {
    employer: `Werkgever ${i}`,
    role: "QA/QC Inspector",
    period: `${2000 + i} – ${2001 + i}`,
    location: "Rotterdam",
    bullets: Array.from({ length: bullets }, (_, b) => `Taak ${i}.${b}`),
  };
}

const groot: CvProfileData = {
  fullName: "Jan de Vries",
  headline: "Senior QA/QC Inspector",
  location: "Rotterdam",
  availability: "per direct",
  summary: "Zin. ".repeat(400),
  yearsExperience: 25,
  skills: Array.from({ length: 40 }, (_, i) => `Vaardigheid ${i}`),
  languages: Array.from({ length: 9 }, (_, i) => ({ name: `Taal ${i}`, level: "vloeiend" })),
  experience: Array.from({ length: 12 }, (_, i) => functie(i)),
  education: Array.from({ length: 8 }, (_, i) => ({ school: `School ${i}`, degree: "MBO 4", period: "1995 – 1999" })),
  certificates: Array.from({ length: 30 }, (_, i) => ({ name: `ISO 9712 niveau ${i}`, issuer: "Lloyd's", year: "2024" })),
};

test("een lang bron-CV wordt teruggebracht tot wat op twee A4 past", () => {
  const { data, verborgen, eerdereOpdrachten } = kortCv(groot);

  assert.equal(data.experience.length, CV_KORT.functies);
  assert.equal(verborgen.length, 12 - CV_KORT.functies);
  // De twee nieuwste functies mogen vier bullets, de rest drie.
  assert.equal(data.experience[0].bullets.length, CV_KORT.bulletsRecent);
  assert.equal(data.experience[1].bullets.length, CV_KORT.bulletsRecent);
  assert.equal(data.experience[2].bullets.length, CV_KORT.bulletsOud);
  assert.equal(data.experience[4].bullets.length, CV_KORT.bulletsOud);

  assert.equal(data.skills.length, CV_KORT.skills);
  assert.equal(data.languages.length, CV_KORT.talen);
  assert.equal(data.education.length, CV_KORT.opleidingen);
  assert.equal(data.certificates.length, CV_KORT.certificaten);
  assert.ok(data.summary.length <= CV_KORT.samenvatting);
  assert.ok(data.summary.endsWith("…"));

  // Nieuwste eerst blijft nieuwste eerst: de eerste functie is niet verschoven.
  assert.equal(data.experience[0].employer, "Werkgever 0");
  assert.equal(verborgen[0].employer, `Werkgever ${CV_KORT.functies}`);

  // Wat eraf valt komt als één regel terug, niet als zeven losse blokken.
  assert.ok(eerdereOpdrachten?.startsWith("Eerdere opdrachten: "));
  assert.equal(eerdereOpdrachten?.split(" · ").length, CV_KORT.eerdere);
  assert.ok(eerdereOpdrachten?.includes("QA/QC Inspector bij Werkgever 5 (2005 – 2006)"));
});

test("een kort CV wordt niet ingekort en krijgt geen regel Eerdere opdrachten", () => {
  const klein: CvProfileData = { ...groot, summary: "Kort.", experience: [functie(0, 2)], skills: ["Lassen"] };
  const { data, verborgen, eerdereOpdrachten } = kortCv(klein);
  assert.equal(data.experience.length, 1);
  assert.equal(data.experience[0].bullets.length, 2);
  assert.deepEqual(verborgen, []);
  assert.equal(eerdereOpdrachten, null);
  assert.equal(data.summary, "Kort.");
});

test("een te lange bullet wordt op een woordgrens afgekapt", () => {
  const lang = "woord ".repeat(80).trim();
  const { data } = kortCv({ ...groot, experience: [{ ...functie(0, 1), bullets: [lang] }] });
  const b = data.experience[0].bullets[0];
  assert.ok(b.length <= CV_KORT.bulletTekens);
  assert.ok(b.endsWith("…"));
  assert.ok(!b.includes("wo…"), "niet middenin een woord afkappen");
});

test("klusRegel vat één opdracht samen, ook zonder periode", () => {
  assert.equal(klusRegel(functie(3, 0)), "QA/QC Inspector bij Werkgever 3 (2003 – 2004)");
  assert.equal(klusRegel({ ...functie(3, 0), period: "" }), "QA/QC Inspector bij Werkgever 3");
  assert.equal(klusRegel({ employer: "", role: "", period: "", location: "", bullets: [] }), "Opdracht");
});

// --- De editor: lijstjes, functies en secties -------------------------------

const AFZENDER = {
  companyName: "Q4S",
  address: "Driemanssteeweg 412",
  postalCode: "3084 CB",
  city: "Rotterdam",
  kvkNumber: "86742193",
  website: "q4s.nl",
};

/** Het beginpunt van de editor voor het grote bron-CV hierboven. */
function werk(over: Partial<CvWerk> = {}): CvWerk {
  return { ...cvWerkVan(groot, true, true), ...over };
}

test("verschuif, zonder, naIndex en vervang laten het origineel met rust", () => {
  const bron = ["a", "b", "c"];

  assert.deepEqual(verschuif(bron, 0, 1), ["b", "a", "c"]);
  assert.deepEqual(verschuif(bron, 2, -1), ["a", "c", "b"]);
  // Aan de rand gebeurt er niets — de knop staat er wel, maar doet niets.
  assert.deepEqual(verschuif(bron, 0, -1), ["a", "b", "c"]);
  assert.deepEqual(verschuif(bron, 2, 1), ["a", "b", "c"]);
  assert.deepEqual(verschuif(bron, 9, 1), ["a", "b", "c"]);

  assert.deepEqual(zonder(bron, 1), ["a", "c"]);
  assert.deepEqual(naIndex(bron, 0, "x"), ["a", "x", "b", "c"]);
  assert.deepEqual(naIndex(bron, -1, "x"), ["x", "a", "b", "c"]);
  assert.deepEqual(naIndex(bron, 99, "x"), ["a", "b", "c", "x"]);
  assert.deepEqual(vervang(bron, 1, "x"), ["a", "x", "c"]);

  // Ctrl+Z leunt erop dat niets ter plekke wordt gewijzigd.
  assert.deepEqual(bron, ["a", "b", "c"]);
});

test("de editor begint met het ingekorte CV en de rest apart", () => {
  const w = werk();
  assert.equal(w.data.experience.length, CV_KORT.functies);
  assert.equal(w.verborgen.length, 12 - CV_KORT.functies);
  assert.deepEqual(w.secties, DEFAULT_SECTION_ORDER);
  assert.equal(w.anoniem, true);
  assert.equal(w.foto, true);
});

test("een weggelaten functie is terug te zetten en komt onderaan", () => {
  const w = werk();
  const na = toonFunctie(w, 0);
  assert.equal(na.data.experience.length, CV_KORT.functies + 1);
  assert.equal(na.verborgen.length, w.verborgen.length - 1);
  // Onderaan: de weggelaten functies zijn per definitie de oudste.
  assert.equal(na.data.experience.at(-1)?.employer, `Werkgever ${CV_KORT.functies}`);
  // En de regel "Eerdere opdrachten" volgt vanzelf — hij wordt afgeleid.
  assert.ok(!eerdereRegel(na.verborgen)?.includes(`Werkgever ${CV_KORT.functies} `));
  assert.equal(toonFunctie(w, 99), w);
});

test("een functie weghalen gooit hem niet weg maar verbergt hem", () => {
  const w = werk();
  const na = verbergFunctie(w, 0);
  assert.equal(na.data.experience.length, CV_KORT.functies - 1);
  assert.equal(na.verborgen[0].employer, "Werkgever 0");
  // Heen en weer: het CV is weer precies wat het was.
  assert.deepEqual(toonFunctie(na, 0).data.experience.map((e) => e.employer).sort(),
    w.data.experience.map((e) => e.employer).sort());
  assert.equal(verbergFunctie(w, 99), w);
});

test("alles tonen zet elke verborgen functie terug", () => {
  const w = werk();
  const na = toonAlleFuncties(w);
  assert.deepEqual(na.verborgen, []);
  assert.equal(na.data.experience.length, 12);
  assert.equal(eerdereRegel(na.verborgen), null);
});

// --- Opslaan in map --------------------------------------------------------

test("opslaan houdt de verborgen functies vast — een CV mag geen werkervaring kwijtraken", () => {
  const w = werk();
  // Het vel toont er vijf; het profiel telt er twaalf.
  assert.equal(w.data.experience.length, CV_KORT.functies);
  assert.equal(cvOpslaanData(w).experience.length, 12);

  // Ook wat de gebruiker zelf wegklikte blijft in de map staan: verbergen is
  // "niet op dit CV", niet "weg uit het dossier".
  const metHandWeg = verbergFunctie(w, 0);
  const bewaard = cvOpslaanData(metHandWeg).experience.map((e) => e.employer);
  assert.ok(bewaard.includes("Werkgever 0"));
  assert.equal(bewaard.length, 12);

  // De oudste staan achteraan, dus de volgorde van het bron-CV blijft staan.
  assert.equal(cvOpslaanData(w).experience[0].employer, "Werkgever 0");
  assert.equal(cvOpslaanData(w).experience.at(-1)?.employer, "Werkgever 11");
});

test("opslaan laat het vel zelf met rust", () => {
  // Een sectie uitzetten hoort bij dít vel: in de map verandert er niets aan de
  // inhoud, want CvProfile heeft geen kolom voor de volgorde.
  const w = werk();
  const zonderCert = wisselSectie(w, "certificates");
  assert.deepEqual(cvOpslaanData(zonderCert).certificates, cvOpslaanData(w).certificates);
  // En de werkkopie blijft onaangeroerd — opslaan is geen bewerking.
  assert.equal(w.data.experience.length, CV_KORT.functies);
  assert.equal(w.verborgen.length, 12 - CV_KORT.functies);
});

test("een sectie uitzetten en terugzetten houdt de eigen volgorde aan", () => {
  const w = werk();
  const zonderCert = wisselSectie(w, "certificates");
  assert.equal(sectieAan(zonderCert, "certificates"), false);
  assert.deepEqual(weggelatenSecties(zonderCert).map((s) => s.key), ["certificates"]);

  // Terug op zijn eigen plek — niet onderaan achter Talen.
  assert.deepEqual(wisselSectie(zonderCert, "certificates").secties, DEFAULT_SECTION_ORDER);

  // Ook als er intussen van alles is verschoven blijft hij vóór werkervaring.
  const geschud = { ...w, secties: ["experience", "summary", "education", "skills", "languages"] as CvWerk["secties"] };
  assert.deepEqual(wisselSectie(geschud, "certificates").secties,
    ["experience", "summary", "certificates", "education", "skills", "languages"]);
});

test("een sectie schuift alleen binnen zijn eigen kolom", () => {
  const w = werk();
  assert.equal(inZijkolom("skills"), true);
  assert.equal(inZijkolom("certificates"), false);

  // Hoofdkolom: Certificaten omhoog wisselt met de profieltekst.
  assert.deepEqual(verschuifSectie(w, "certificates", -1).secties,
    ["certificates", "summary", "experience", "education", "skills", "languages"]);

  // Zijkolom: Talen omhoog wisselt met Vaardigheden en springt NIET tussen de
  // hoofdkolom-secties (daar zou hij domweg verdwijnen).
  assert.deepEqual(verschuifSectie(w, "languages", -1).secties,
    ["summary", "certificates", "experience", "education", "languages", "skills"]);

  // Bovenaan de eigen kolom gebeurt er niets.
  assert.equal(verschuifSectie(w, "summary", -1), w);
  assert.equal(verschuifSectie(w, "skills", -1), w);
});

test("sectieAantal telt wat er in een sectie staat", () => {
  const w = werk();
  assert.equal(sectieAantal(w, "experience"), CV_KORT.functies);
  assert.equal(sectieAantal(w, "certificates"), CV_KORT.certificaten);
  assert.equal(sectieAantal(w, "skills"), CV_KORT.skills);
  assert.equal(sectieAantal(w, "languages"), CV_KORT.talen);
  assert.equal(sectieAantal(w, "summary"), 1);
  assert.equal(sectieAantal({ ...w, data: { ...w.data, summary: "   " } }, "summary"), 0);
});

test("een lege functie erbij is een echt leeg blok met één bullet", () => {
  const w = werk();
  const na = { ...w, data: { ...w.data, experience: naIndex(w.data.experience, 0, LEGE_FUNCTIE) } };
  assert.equal(na.data.experience.length, CV_KORT.functies + 1);
  assert.deepEqual(na.data.experience[1], { employer: "", role: "", period: "", location: "", bullets: [""] });
});

test("het CV uit de editor wordt NIET opnieuw ingekort", () => {
  // Dit is de kern: wat je in de editor terugzet, moet ook in de download staan.
  const alles = toonAlleFuncties(werk());
  const doc = cvDocVan({ data: alles.data, verborgen: alles.verborgen, anonymize: false }, AFZENDER);
  assert.equal(doc.experience.length, 12);
  assert.equal(doc.earlierLine, null);
  // En andersom: wat verborgen blijft, komt als één regel terug.
  const w = werk();
  const weinig = cvDocVan({ data: w.data, verborgen: w.verborgen, anonymize: false }, AFZENDER);
  assert.equal(weinig.experience.length, CV_KORT.functies);
  assert.ok(weinig.earlierLine?.startsWith("Eerdere opdrachten: "));
});

test("een anoniem CV uit de editor schrobt de naam en de contactgegevens", () => {
  const w = werk();
  const vuil = {
    ...w.data,
    summary: "Bel hem op 06 12345678 of mail jan@voorbeeld.nl.",
  };
  const doc = cvDocVan({ data: vuil, verborgen: [], anonymize: true }, AFZENDER, {
    email: "jan@voorbeeld.nl",
    phone: "+31 6 12345678",
  });
  assert.equal(doc.displayName, "Jan V.");
  assert.equal(doc.summaryLabel, "Over de kandidaat");
  assert.deepEqual(doc.candidateLines, []);
  assert.ok(!doc.summary.includes("jan@voorbeeld.nl"));
  assert.ok(!doc.summary.includes("12345678"));
  // Het contactblok blijft hoe dan ook dat van Q4S.
  assert.ok(doc.contactLines.some((l) => l.includes(CV_CONTACT.naam)));
});

// --- De profieltekst bovenaan ----------------------------------------------

test("de kop boven de profieltekst noemt de voornaam, behalve bij anoniem", () => {
  assert.equal(voornaam("Jan de Vries"), "Jan");
  assert.equal(overKop("Jan de Vries", false), "Over Jan");
  assert.equal(overKop("Jan D.", true), "Over de kandidaat");
  assert.equal(overKop("", false), "Over de kandidaat");
});

// --- Lijst: weergaven, zoeken en mappen ------------------------------------

const NU = new Date("2026-12-13T12:00:00.000Z");

function rij(over: Partial<CvRij> = {}): CvRij {
  return {
    id: "a",
    naam: "Jan D.",
    volledigeNaam: "Jan de Vries",
    functie: "QA/QC Inspector",
    kandidaatId: "k1",
    kandidaatNaam: "Jan de Vries",
    discipline: "QA_QC",
    anoniem: true,
    bijgewerkt: "2026-12-11T09:00:00.000Z",
    bron: "cv-jan.pdf",
    functies: 4,
    certificaten: 3,
    ...over,
  };
}

test("de weergaven splitsen anoniem, op naam en deze week", () => {
  const anoniem = rij();
  const opNaam = rij({ id: "b", anoniem: false });
  const oud = rij({ id: "c", bijgewerkt: "2026-10-01T09:00:00.000Z" });

  assert.equal(inWeergave(anoniem, "alle", NU), true);
  assert.equal(inWeergave(anoniem, "anoniem", NU), true);
  assert.equal(inWeergave(anoniem, "opnaam", NU), false);
  assert.equal(inWeergave(opNaam, "opnaam", NU), true);
  assert.equal(inWeergave(anoniem, "week", NU), true);
  assert.equal(inWeergave(oud, "week", NU), false);
});

test("zoeken vindt ook de volledige naam van een geanonimiseerd CV", () => {
  const t = zoekTekst(rij());
  assert.ok(t.includes("jan de vries"));
  assert.ok(t.includes("qa/qc"));
  assert.ok(t.includes("cv-jan.pdf"));
});

test("disciplineLabel valt terug op de code zelf", () => {
  assert.equal(disciplineLabel("QA_QC"), "QA/QC");
  assert.equal(disciplineLabel("ONBEKEND"), "ONBEKEND");
  assert.equal(disciplineLabel(null), "");
});

test("de mappen worden uit de gegevens afgeleid, zonder lege mappen", () => {
  const rijen = [
    rij({ id: "a", discipline: "QA_QC" }),
    rij({ id: "b", discipline: "LASSEN", anoniem: false }),
    rij({ id: "c", discipline: null, kandidaatId: null, kandidaatNaam: null, bijgewerkt: "2026-11-02T09:00:00.000Z" }),
  ];
  const groepen = cvMappen(rijen);
  const kop = (k: string) => groepen.find((g) => g.kop === k)?.mappen ?? [];

  assert.deepEqual(kop("Alles"), [{ id: "alle", label: "Alle CV's", aantal: 3 }]);
  // Volgorde van DISCIPLINES, dus QA/QC vóór Lassen — en geen lege vakgebieden.
  assert.deepEqual(kop("Vakgebied").map((m) => m.label), ["QA/QC", "Lassen / Welding"]);
  assert.deepEqual(kop("Vakgebied").map((m) => m.aantal), [1, 1]);
  // Maanden nieuwste eerst.
  assert.deepEqual(kop("Bijgewerkt").map((m) => m.label), ["december 2026", "november 2026"]);
  assert.deepEqual(kop("Bijzonder"), [
    { id: "anoniem", label: "Anoniem", aantal: 2 },
    { id: "los", label: "Zonder kandidaat", aantal: 1 },
  ]);

  // Er is geen map "Concept / Goedgekeurd": CvProfile kent geen status-veld.
  assert.equal(groepen.some((g) => g.mappen.some((m) => /concept|goedgekeurd/i.test(m.label))), false);
});

test("cvMappen laat een lege groep helemaal weg", () => {
  assert.deepEqual(cvMappen([]).map((g) => g.kop), ["Alles"]);
});

test("inMap filtert op vakgebied, maand, anoniem en zonder kandidaat", () => {
  const r = rij();
  assert.equal(inMap(r, "alle"), true);
  assert.equal(inMap(r, "vak:QA_QC"), true);
  assert.equal(inMap(r, "vak:LASSEN"), false);
  assert.equal(inMap(r, "maand:2026-12"), true);
  assert.equal(inMap(r, "maand:2026-11"), false);
  assert.equal(inMap(r, "anoniem"), true);
  assert.equal(inMap(r, "los"), false);
  assert.equal(inMap(rij({ kandidaatId: null }), "los"), true);
  // Een map-id uit een oude link mag nooit een leeg scherm geven.
  assert.equal(inMap(r, "verzonnen"), true);
});

test("maanden krijgen een Nederlands label", () => {
  assert.equal(maandSleutel("2026-03-09T12:00:00.000Z"), "2026-03");
  assert.equal(maandLabel("2026-03"), "maart 2026");
  assert.equal(maandLabel("onzin"), "onzin");
});
