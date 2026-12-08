import { test } from "node:test";
import assert from "node:assert/strict";
import {
  inWeergave, medewerkerStatus, docSignaal, vakantiePct, huidigeKlant, zoekTekst, naarCsv,
  type MedewerkerLijstRij,
} from "../src/lib/medewerkers-lijst";

const rij = (o: Partial<MedewerkerLijstRij> = {}): MedewerkerLijstRij => ({
  id: "m1", naam: "Sem de Snoo", jobTitle: "Recruiter", department: "RECRUITMENT",
  employmentType: "LOONDIENST", email: null, phone: null, actief: true, inDienst: null,
  uitDienst: null, urenPerWeek: 40, lopend: [], detacheringen: 0,
  docs: { totaal: 0, geldig: 0, bijna: 0, verlopen: 0 },
  vakantieTaken: 0, vakantieRecht: 25, bonusJaar: 0, beoordeling: null, laatsteActiviteit: null, ...o,
});
const werk = (klant: string | null, id = "p1") => ({ id, klant, functie: "QC-inspecteur", sinds: "2026-03-01" });

test("weergaven: aan het werk, beschikbaar, documenten en uit dienst", () => {
  const werkend = rij({ lopend: [werk("Hollandia")] });
  assert.equal(inWeergave(werkend, "werk"), true);
  assert.equal(inWeergave(werkend, "beschikbaar"), false);
  assert.equal(inWeergave(rij(), "beschikbaar"), true);
  // Uit dienst telt nooit als "aan het werk" of "beschikbaar".
  const uit = rij({ actief: false, lopend: [werk("Hollandia")] });
  assert.equal(inWeergave(uit, "werk"), false);
  assert.equal(inWeergave(uit, "beschikbaar"), false);
  assert.equal(inWeergave(uit, "uit"), true);
  assert.equal(inWeergave(rij({ docs: { totaal: 2, geldig: 1, bijna: 1, verlopen: 0 } }), "documenten"), true);
  assert.equal(inWeergave(rij({ docs: { totaal: 2, geldig: 2, bijna: 0, verlopen: 0 } }), "documenten"), false);
  assert.equal(inWeergave(rij(), "alle"), true);
});

test("status-pil", () => {
  assert.deepEqual(medewerkerStatus(rij()), { label: "In dienst", toon: "grijs" });
  assert.deepEqual(medewerkerStatus(rij({ actief: false })), { label: "Uit dienst", toon: "grijs" });
  assert.deepEqual(medewerkerStatus(rij({ lopend: [werk("A")] })), { label: "Gedetacheerd", toon: "groen" });
  assert.equal(medewerkerStatus(rij({ lopend: [werk("A"), werk("B", "p2")] })).label, "2× gedetacheerd");
});

test("documentsignaal: verlopen weegt het zwaarst", () => {
  assert.deepEqual(docSignaal({ totaal: 3, geldig: 1, bijna: 1, verlopen: 2 }), { label: "2 verlopen", toon: "rood" });
  assert.deepEqual(docSignaal({ totaal: 3, geldig: 2, bijna: 1, verlopen: 0 }), { label: "1 verloopt", toon: "amber" });
  assert.deepEqual(docSignaal({ totaal: 3, geldig: 2, bijna: 0, verlopen: 0 }), { label: "2 geldig", toon: "groen" });
  assert.deepEqual(docSignaal({ totaal: 1, geldig: 0, bijna: 0, verlopen: 0 }), { label: "1 stuk", toon: "grijs" });
  assert.deepEqual(docSignaal({ totaal: 0, geldig: 0, bijna: 0, verlopen: 0 }), { label: "Geen", toon: "grijs" });
});

test("vakantie-percentage loopt nooit boven 100 en deelt niet door nul", () => {
  assert.equal(vakantiePct(rij({ vakantieTaken: 5, vakantieRecht: 25 })), 20);
  assert.equal(vakantiePct(rij({ vakantieTaken: 30, vakantieRecht: 25 })), 100);
  assert.equal(vakantiePct(rij({ vakantieTaken: 3, vakantieRecht: 0 })), 0);
});

test("huidige klant: één naam, of de eerste met +n", () => {
  assert.equal(huidigeKlant(rij()), null);
  assert.equal(huidigeKlant(rij({ lopend: [werk("Hollandia")] })), "Hollandia");
  assert.equal(huidigeKlant(rij({ lopend: [werk("Hollandia"), werk("Hollandia", "p2")] })), "Hollandia");
  assert.equal(huidigeKlant(rij({ lopend: [werk("Hollandia"), werk("Coastal", "p2")] })), "Hollandia +1");
  assert.equal(huidigeKlant(rij({ lopend: [werk(null)] })), null);
});

test("zoeken kijkt ook naar afdeling en de klant waar iemand zit", () => {
  const t = zoekTekst(rij({ lopend: [werk("Hollandia Staalbouw")] }));
  assert.ok(t.includes("sem de snoo"));
  assert.ok(t.includes("recruitment"));
  assert.ok(t.includes("hollandia staalbouw"));
});

test("csv: kopregel met jaartal, bedragen met komma", () => {
  const csv = naarCsv([rij({ bonusJaar: 1500, beoordeling: 92.4, vakantieTaken: 12.5 })], 2026);
  const [kop, r] = csv.slice(1).split("\r\n");
  assert.ok(kop.includes('"Bonus 2026"'));
  assert.ok(r.startsWith('"Sem de Snoo";"Recruiter";"Recruitment";"Loondienst";"In dienst"'));
  assert.ok(r.includes('"1500,00"'));
  assert.ok(r.includes('"12,50"'));
  assert.ok(r.includes('"92%"'));
});
