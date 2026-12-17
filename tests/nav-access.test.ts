import { test } from "node:test";
import assert from "node:assert/strict";
import { mobieleRoutes, HUBS, canAccessPath, hubForPath, migrateAccessHrefs, navTree, visibleItems } from "../src/components/nav";

test("personal settings always available, management denied even with legacy grants", () => {
  const hub = hubForPath("/gebruikers")!;
  const personal = ["profiel", "beveiliging", "meldingen", "handtekening"].map(p => `/gebruikers/${p}`);
  for (const grants of [[], ["/gebruikers", "/gebruikers/api-sleutels"]]) {
    const employee = { role: "GEBRUIKER", allowedHubs: grants, allowedPages: grants };
    assert.deepEqual(visibleItems(hub, employee).map(i => i.href), personal);
    for (const href of personal) assert.ok(canAccessPath(href, employee));
    for (const path of ["api-sleutels", "wachtwoorden", "tokenverbruik", "nieuw", "abc/bewerken", "rechten", "bedrijf", "koppelingen"]) {
      assert.equal(canAccessPath(`/gebruikers/${path}`, employee), false);
    }
  }
  assert.equal(visibleItems(hub, {role:"ADMIN",allowedHubs:[],allowedPages:[]}).length, 11);
});

const user = (pages: string[]) => ({ role: "GEBRUIKER", allowedHubs: ["/facturatie"], allowedPages: pages });

test("mobiele snelkoppelingen volgen pagina- en hubrechten", () => {
  assert.deepEqual(mobieleRoutes(null), { home: "/dashboard", personeel: "/plaatsingen", facturatie: "/facturatie" });
  assert.deepEqual(mobieleRoutes(user(["/facturatie/inkoop"])), { home: null, personeel: null, facturatie: "/facturatie/inkoop" });
  assert.equal(mobieleRoutes({role:"GEBRUIKER", allowedHubs:["/klanten"], allowedPages:["/medewerkers"]}).personeel, "/medewerkers");
});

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

// --- Recruitment is één platte flow (geen sectie "WNS+Deta vast" meer) ------

const recruitment = () => HUBS.find((h) => h.href === "/recruitment")!;

test("het Recruitment-menu is de flow van binnen tot geplaatst, zonder secties", () => {
  const menu = recruitment().items.filter((it) => !it.hidden);
  assert.deepEqual(
    menu.map((it) => it.label),
    ["Overzicht", "Beoordelen", "Talentpool", "Pipeline", "Geplaatst"],
  );
  // Geen enkel menu-item hoort nog in een sectie: het is één rij.
  assert.deepEqual(menu.filter((it) => it.section), []);
  // De /vast-routes bestaan nog wél (bij deze werkplek), alleen niet in het menu.
  const verborgen = recruitment().items.filter((it) => it.hidden).map((it) => it.href);
  for (const href of ["/vast", "/vast/alle", "/vast/pipeline"]) assert.ok(verborgen.includes(href), href);
});

test("de /vast-routes houden hun werkplek en hun zijbalk", () => {
  assert.equal(hubForPath("/vast")?.label, "Recruitment");
  assert.equal(hubForPath("/vast/alle")?.label, "Recruitment");
  assert.equal(hubForPath("/vast/pipeline")?.label, "Recruitment");
});

test("bewaarde rechten op het spoor vast verhuizen naar het scherm waar dat werk nu gebeurt", () => {
  assert.deepEqual(migrateAccessHrefs(["/vast"]), ["/kandidaten"]);
  assert.deepEqual(migrateAccessHrefs(["/vast/alle"]), ["/kandidaten/alle"]);
  assert.deepEqual(migrateAccessHrefs(["/vast/pipeline"]), ["/crm"]);
  // Dubbel recht (project én vast) blijft één pagina, niet twee.
  assert.deepEqual(migrateAccessHrefs(["/kandidaten", "/vast"]), ["/kandidaten"]);
  const u = { role: "GEBRUIKER", allowedHubs: ["/recruitment"], allowedPages: migrateAccessHrefs(["/vast"]) };
  assert.equal(canAccessPath("/kandidaten", u), true);
  assert.equal(canAccessPath("/kandidaten/alle", u), false);
});

test("Geplaatst is een eigen Recruitment-pagina met eigen rechten", () => {
  const path = "/recruitment/geplaatst";
  assert.equal(recruitment().items.find(i => i.label === "Geplaatst")?.href, path);
  assert.equal(hubForPath(path)?.label, "Recruitment");
  assert.equal(hubForPath("/plaatsingen")?.label, "Gegevens");
  const u = { role:"GEBRUIKER", allowedHubs:["/recruitment"], allowedPages:["/kandidaten"] };
  assert.equal(canAccessPath(path, u), false);
  assert.equal(canAccessPath(path, {...u, allowedPages:[path]}), true);
  assert.ok(navTree().find(h=>h.href==="/recruitment")?.items.some(i=>i.href===path));
});

test("de vacature-pagina's horen bij Online, de rest van CRM bij Recruitment", () => {
  assert.equal(hubForPath("/online")?.label, "Online");
  assert.equal(hubForPath("/online/vacatures")?.label, "Online");
  assert.equal(hubForPath("/online/vacatures/abc/match")?.label, "Online");
  assert.equal(hubForPath("/vacatures/abc")?.label, "Online");
  assert.equal(hubForPath("/website?tab=gereed".split("?")[0])?.label, "Online");
  assert.equal(hubForPath("/crm")?.label, "Recruitment");
  assert.equal(hubForPath("/kandidaten")?.label, "Recruitment");
});

test("CV opmaak is één pagina; de oude twee rechten verhuizen mee", () => {
  // De werkplek heet nu "CV opmaak" en woont op /cv-opmaak.
  assert.equal(hubForPath("/cv-opmaak")?.label, "CV opmaak");
  assert.equal(hubForPath("/cv-opmaak/abc123")?.label, "CV opmaak");
  // De binnengekomen CV's horen er nog bij (hidden), ook al ligt dat pad onder
  // /website — dat is van de werkplek Online.
  assert.equal(hubForPath("/website/cv-inbox")?.label, "CV opmaak");
  assert.equal(hubForPath("/website/cv-inbox/importeren")?.label, "CV opmaak");
  assert.equal(hubForPath("/website")?.label, "Online");

  // Bewaarde rechten op de CV-generator én op de inbox wijzen naar de ene pagina.
  assert.deepEqual(migrateAccessHrefs(["/socials/cv-generator"]), ["/cv-opmaak"]);
  assert.deepEqual(migrateAccessHrefs(["/website/cv-inbox"]), ["/cv-opmaak"]);
  assert.deepEqual(
    migrateAccessHrefs(["/socials/cv-generator", "/website/cv-inbox"]),
    ["/cv-opmaak"],
  );

  // En met dat gemigreerde recht kom je ook echt op de pagina.
  const u = {
    role: "GEBRUIKER",
    allowedHubs: migrateAccessHrefs(["/socials/cv-generator"]),
    allowedPages: migrateAccessHrefs(["/website/cv-inbox"]),
  };
  assert.equal(canAccessPath("/cv-opmaak", u), true);
  assert.equal(canAccessPath("/cv-opmaak/abc123/pdf", u), true);

  // Eén menu-item: de twee oude pagina's zijn er niet meer om los aan te vinken.
  const cv = navTree().find((h) => h.href === "/cv-opmaak");
  assert.deepEqual(cv?.items.map((i) => i.href), ["/cv-opmaak"]);
});
test("evaluation editor requires hub access, sibling list stays restricted",()=>{
  const u={role:"GEBRUIKER",allowedHubs:["/evaluaties"],allowedPages:["/evaluaties/vcu"]};
  assert.equal(canAccessPath("/evaluaties/nieuw",u),true);
  assert.equal(canAccessPath("/evaluaties/demo/bewerken",u),true);
  assert.equal(canAccessPath("/evaluaties/inlener",u),false);
  assert.equal(canAccessPath("/evaluaties/nieuw",{...u,allowedHubs:[],allowedPages:[]}),false);
});
