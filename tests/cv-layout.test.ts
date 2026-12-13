import assert from "node:assert/strict";
import test from "node:test";
import {
  CV_CONTACT, CV_KORT, cvContactRegels, cvMappen, disciplineLabel, inMap, inWeergave, klusRegel,
  kortCv, maandLabel, maandSleutel, overKop, voornaam, zoekTekst, Q4S_CONTACT_PHONE,
  type CvRij,
} from "../src/lib/cv-layout";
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
