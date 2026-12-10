import { test } from "node:test";
import assert from "node:assert/strict";
import { canAccessPath, hubForPath, migrateAccessHrefs } from "../src/components/nav";

const user = (pages: string[]) => ({ role: "GEBRUIKER", allowedHubs: ["/facturatie"], allowedPages: pages });

test("root-item van een hub geeft geen toegang tot zusterpagina's", () => {
  const u = user(["/facturatie"]);
  assert.equal(canAccessPath("/facturatie", u), true);
  assert.equal(canAccessPath("/facturatie/abc/2026-W40", u), true); // dossier valt onder Week verwerken
  assert.equal(canAccessPath("/facturatie/verkoop", u), false);
  assert.equal(canAccessPath("/facturatie/inkoop/xyz", u), false);
});

test("expliciete subpagina geeft alleen die pagina", () => {
  const u = user(["/facturatie/verkoop"]);
  assert.equal(canAccessPath("/facturatie/verkoop/123", u), true);
  assert.equal(canAccessPath("/facturatie", u), false);
});

test("oude facturatie-rechten worden vertaald, niet verruimd", () => {
  assert.deepEqual(migrateAccessHrefs(["/verwerken/nieuw"]), ["/facturatie"]);
  assert.deepEqual(migrateAccessHrefs(["/facturen", "/verzenden"]), ["/facturatie/verkoop"]);
  const u = user(migrateAccessHrefs(["/facturen"]));
  assert.equal(canAccessPath("/facturatie/verkoop", u), true);
  assert.equal(canAccessPath("/facturatie/inkoop", u), false);
});

// --- De werkplek Socials heet nu Online (/online) ---------------------------

test("een bewaard recht op /socials werkt op /online", () => {
  assert.deepEqual(migrateAccessHrefs(["/socials"]), ["/online"]);
  const u = { role: "GEBRUIKER", allowedHubs: migrateAccessHrefs(["/socials"]), allowedPages: [] };
  assert.equal(canAccessPath("/online", u), true);
  // Geen enkele pagina los aangevinkt = de hele werkplek, dus ook de vacatures
  // die uit Recruitment naar Online zijn verhuisd.
  assert.equal(canAccessPath("/online/vacatures", u), true);
  assert.equal(canAccessPath("/website", u), true);
  assert.equal(canAccessPath("/vacatures", u), true);
  // En niet de rest van Recruitment.
  assert.equal(canAccessPath("/kandidaten/alle", u), false);
});

test("het recht op de pagina Website blijft op /website staan", () => {
  // Deze map geldt ook voor allowedPages (src/lib/session.ts): "/website" is
  // sinds de verhuizing een gewoon menu-item en mag dus niet omgeleid worden.
  assert.deepEqual(migrateAccessHrefs(["/website"]), ["/website"]);
  const u = { role: "GEBRUIKER", allowedHubs: ["/online"], allowedPages: ["/website"] };
  assert.equal(canAccessPath("/website", u), true);
  assert.equal(canAccessPath("/website/vacatures/abc/sollicitaties", u), true);
  assert.equal(canAccessPath("/online", u), false);
});

test("een bewaard recht op /crm/vacatures werkt op /online/vacatures", () => {
  assert.deepEqual(migrateAccessHrefs(["/crm/vacatures"]), ["/online/vacatures"]);
  const u = { role: "GEBRUIKER", allowedHubs: ["/online"], allowedPages: migrateAccessHrefs(["/crm/vacatures"]) };
  assert.equal(canAccessPath("/online/vacatures", u), true);
  assert.equal(canAccessPath("/online/vacatures/abc/match", u), true);
  // Eén pagina expliciet = alleen die pagina, niet de rest van de werkplek.
  assert.equal(canAccessPath("/online", u), false);
  assert.equal(canAccessPath("/website", u), false);
  // En zeker niet de pipeline, die bij Recruitment bleef.
  assert.equal(canAccessPath("/crm", u), false);
});

// --- De agenda is één pagina (takenlijst + verlof als zijpaneel) ------------

test("bewaarde rechten op /agenda/taken en /agenda/afwezigheid wijzen naar /agenda", () => {
  assert.deepEqual(migrateAccessHrefs(["/agenda/taken"]), ["/agenda"]);
  assert.deepEqual(migrateAccessHrefs(["/agenda/taken", "/agenda/afwezigheid"]), ["/agenda"]);
  const u = {
    role: "GEBRUIKER",
    allowedHubs: migrateAccessHrefs(["/agenda"]),
    allowedPages: migrateAccessHrefs(["/agenda/afwezigheid"]),
  };
  // De enige pagina van de werkplek is de agenda zelf, dus die mag hij openen…
  assert.equal(canAccessPath("/agenda", u), true);
  // …inclusief de dagplanning en het dossier van een afspraak.
  assert.equal(canAccessPath("/agenda/dag/2026-12-10", u), true);
  assert.equal(canAccessPath("/agenda/abc", u), true);
  // En niet een andere werkplek.
  assert.equal(canAccessPath("/facturatie", u), false);
});

test("de oude agenda-adressen horen nog bij de werkplek Agenda", () => {
  assert.equal(hubForPath("/agenda")?.label, "Agenda");
  assert.equal(hubForPath("/agenda/taken")?.label, "Agenda");
  assert.equal(hubForPath("/agenda/afwezigheid")?.label, "Agenda");
  assert.equal(hubForPath("/agenda/dag/2026-12-10")?.label, "Agenda");
});

test("de vacature-pagina's horen bij Online, de rest van CRM bij Recruitment", () => {
  assert.equal(hubForPath("/online")?.label, "Online");
  assert.equal(hubForPath("/online/vacatures")?.label, "Online");
  assert.equal(hubForPath("/online/vacatures/abc/match")?.label, "Online");
  assert.equal(hubForPath("/vacatures/abc")?.label, "Online");
  assert.equal(hubForPath("/website?tab=gereed".split("?")[0])?.label, "Online");
  assert.equal(hubForPath("/crm")?.label, "Recruitment");
  assert.equal(hubForPath("/kandidaten")?.label, "Recruitment");
  // Blijft een eigen werkplek, ook al ligt het pad onder /socials.
  assert.equal(hubForPath("/socials/cv-generator")?.label, "CV's");
});
