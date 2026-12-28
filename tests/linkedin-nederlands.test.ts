import assert from "node:assert/strict";
import test from "node:test";
import { belangrijksteEisen, boldize, buildLinkedinPost, eenFunctie, eisKort, functieTitel, hookOpties, plaatsZin, vergoedingTekst } from "../src/lib/linkedin-template";

test("LinkedIn-post: kloppend Nederlands rond de functietitel en vergoeding", () => {
  assert.equal(functieTitel("Mechanical/ Hydraulic Inspectors"), "Mechanical/Hydraulic Inspectors");
  assert.equal(functieTitel("Voorman / NDO"), "Voorman NDO");
  assert.equal(eenFunctie("Mechanical/ Hydraulic Inspectors"), "Mechanical/Hydraulic Inspector");
  assert.equal(eenFunctie("Lassers"), "Lasser");
  assert.equal(eenFunctie("Quality Manager (CSA)"), "Quality Manager (CSA)");
  assert.equal(eenFunctie("NDO Documentatie"), "NDO Documentatie-specialist");
  assert.equal(functieTitel("Integrity Engineer / NDT Inspecteur"), "Integrity Engineer/NDT Inspecteur");
  assert.equal(plaatsZin("Regio Rotterdam"), "in de regio Rotterdam");
  assert.equal(plaatsZin("Noordzee"), "op de Noordzee");
  assert.equal(eisKort("Je bent in het bezit van een VCA VOL certificaat."), "VCA VOL-certificaat");
  assert.equal(vergoedingTekst("Marktconform p/u"), "marktconform per uur");
  const hooks = hookOpties({
    title: "Construction Manager", discipline: "", location: "Duitsland", employmentType: "", salary: "",
    responsibilities: [], requirements: [], profile: "", offer: [], summary: "", applyUrl: "",
    companyName: "Q4S", contactName: "", contactEmail: "", contactPhone: "",
  });
  assert.equal(hooks[0], "We zoeken een Construction Manager in Duitsland.");
});

test("LinkedIn-kaart: Duration is de projectduur, nooit de vergoeding", async () => {
  const { cardDefaultsFromVacancy } = await import("../src/lib/linkedin-card");
  assert.equal(cardDefaultsFromVacancy({ title: "X", salary: "Marktconform per uur", durationText: "3 maanden" }).duration, "3 maanden");
  assert.equal(cardDefaultsFromVacancy({ title: "X", salary: "Marktconform per uur" }).duration, "");
});

test("kopieertekst: opening, kopjes en certificaten zijn vet; wervende vulling valt weg", () => {
  const post = buildLinkedinPost({
    title: "QC Coördinator", discipline: "QA_QC", location: "Regio Rotterdam", employmentType: "LOONDIENST", salary: "indicatie van het uurtarief",
    summary: "Je speelt een cruciale rol in deze uitdagende functie. Je keurt lassen in de werkplaats.",
    responsibilities: ["Lassen keuren."], requirements: ["Je hebt minimaal 5 jaar ervaring.", "Teamspeler", "Rijbewijs B", "Flexibel", "Je bent in het bezit van een VCA VOL certificaat."],
    profile: "", offer: [], applyUrl: "", companyName: "Q4S", contactName: "", contactEmail: "", contactPhone: "",
  });
  assert.ok(post.startsWith(boldize("We zoeken een QC Coördinator in de regio Rotterdam.")));
  // Een letter met accent wordt ook vet (letter + los accentteken), niet half mager.
  assert.ok(!post.split("\n")[0].includes("ö"));
  for (const kop of ["Wat ga je doen?", "Wat neem je mee?", "Wat krijg je ervoor terug?", "VCA VOL", "5 jaar"]) assert.ok(post.includes(boldize(kop)), kop);
  assert.ok(post.includes("Je keurt lassen in de werkplaats.") && !post.includes("cruciale"));
  assert.ok(post.includes("· Loondienst") && !post.includes("indicatie"));
});

test("certificaten onderaan de eisen vallen niet weg", () => {
  assert.deepEqual(belangrijksteEisen(["a", "b", "c", "d", "e", "VCA VOL", "ISO 9712 niveau 2"]), ["a", "b", "c", "VCA VOL", "ISO 9712 niveau 2"]);
});
