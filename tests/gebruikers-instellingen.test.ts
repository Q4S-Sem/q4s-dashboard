import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  blijftZonderBeheerder,
  isActieveBeheerder,
  GEEN_BEHEERDER_OVER,
} from "../src/app/(app)/gebruikers/laatste-beheerder";
import { v2BlokkeertSchrijven } from "../src/lib/proxy-auth";
import { productie } from "../src/lib/livegang";

// De Instellingen-hub (gebruikers) draait weer echt: team aanmaken/bewerken,
// rechten, wachtwoorden en de API-sleutel vervangen/testen. Deze test bewaakt de
// grenzen die daarbij hoorden — niet de opmaak.

const GEBRUIKERS = join(__dirname, "..", "src", "app", "(app)", "gebruikers");
const lees = (...p: string[]) => readFileSync(join(GEBRUIKERS, ...p), "utf8");

// ---------------------------------------------------------------------------
// Laatste beheerder
// ---------------------------------------------------------------------------

test("alleen een actieve ADMIN telt als beheerder", () => {
  assert.equal(isActieveBeheerder("ADMIN", true), true);
  assert.equal(isActieveBeheerder("ADMIN", false), false);
  assert.equal(isActieveBeheerder("GEBRUIKER", true), false);
  assert.equal(isActieveBeheerder("GEBRUIKER", false), false);
});

test("de laatste beheerder kan zichzelf niet degraderen, uitzetten of verwijderen", () => {
  const enige = ["sem"];
  assert.equal(blijftZonderBeheerder(enige, "sem", { role: "GEBRUIKER", active: true }), true);
  assert.equal(blijftZonderBeheerder(enige, "sem", { role: "ADMIN", active: false }), true);
  assert.equal(blijftZonderBeheerder(enige, "sem", { role: "GEBRUIKER", active: false }), true);
  assert.equal(blijftZonderBeheerder(enige, "sem", null), true);
  // Beheerder blijven mag altijd — naam, functie of rechten wijzigen raakt dit niet.
  assert.equal(blijftZonderBeheerder(enige, "sem", { role: "ADMIN", active: true }), false);
});

test("met een tweede beheerder mag er één weg", () => {
  const twee = ["sem", "kim"];
  for (const na of [
    { role: "GEBRUIKER", active: true },
    { role: "ADMIN", active: false },
    null,
  ] as const) {
    assert.equal(blijftZonderBeheerder(twee, "sem", na), false);
    assert.equal(blijftZonderBeheerder(twee, "kim", na), false);
  }
});

test("een gewone gebruiker raakt de beheerdersgrens niet", () => {
  // Niet-beheerder bewerken of verwijderen mag, ook als er maar één beheerder is.
  assert.equal(blijftZonderBeheerder(["sem"], "jan", { role: "GEBRUIKER", active: false }), false);
  assert.equal(blijftZonderBeheerder(["sem"], "jan", null), false);
  // Geen enkele beheerder in de database: er valt niets te beschermen.
  assert.equal(blijftZonderBeheerder([], "jan", { role: "GEBRUIKER", active: true }), false);
  assert.equal(blijftZonderBeheerder([], "jan", null), false);
});

test("createUser kent geen beheerdersgrens, updateUser en deleteUser wel", () => {
  const src = lees("actions.ts");
  const update = src.slice(src.indexOf("export async function updateUser"), src.indexOf("export async function deleteUser"));
  const remove = src.slice(src.indexOf("export async function deleteUser"));
  assert.match(update, /blijftZonderBeheerder\(await actieveBeheerderIds\(tx\), id, \{ role: parsed\.data\.role, active \}\)/);
  assert.match(update, /return \{ error: GEEN_BEHEERDER_OVER \}/);
  assert.match(remove, /blijftZonderBeheerder\(await actieveBeheerderIds\(tx\), id, null\)/);
  // De grens staat vóór de schrijfactie, niet erna.
  assert.ok(remove.indexOf("blijftZonderBeheerder") < remove.indexOf("tx.appUser.delete"));
  for (const action of [update, remove]) assert.match(action, /isolationLevel: "Serializable"/);
  assert.match(update, /pw && \(await currentUser\(\)\)\?\.id === id/);
  assert.ok(GEEN_BEHEERDER_OVER.length > 0);
});

// ---------------------------------------------------------------------------
// Serverrechten: elke schrijfactie blijft achter vereisBeheerder()
// ---------------------------------------------------------------------------

test("elke server action in de gebruikers-hub eist eerst een beheerder", () => {
  for (const bestand of [["actions.ts"], ["api-sleutels", "actions.ts"]]) {
    const src = lees(...bestand);
    const naam = bestand.join("/");
    assert.match(src, /^"use server";/, naam);
    // Eén poort per geëxporteerde actie: een nieuwe actie zonder check valt op.
    const acties = [...src.matchAll(/export async function (\w+)/g)].map((m) => m[1]);
    const poorten = src.match(/await vereisBeheerder\(\)/g) ?? [];
    assert.ok(acties.length > 0, naam);
    assert.equal(poorten.length, acties.length, `${naam}: ${acties.join(", ")}`);
  }
});

test("de pagina's van Team & toegang en de API-sleutels gaan door de beheerder-poort", () => {
  for (const bestand of [["page.tsx"], ["nieuw", "page.tsx"], ["[id]", "bewerken", "page.tsx"], ["api-sleutels", "page.tsx"]]) {
    assert.match(lees(...bestand), /await beheerder\(\)/, bestand.join("/"));
  }
  // Toegangsrechten hergebruikt de gebruikerspagina (en dus dezelfde poort).
  assert.match(lees("rechten", "page.tsx"), /export \{ default \} from "\.\.\/page"/);
  // Persoonlijke pagina's mogen door iedereen die ingelogd is.
  assert.match(lees("beveiliging", "page.tsx"), /await eigenAccount\(\)/);
});

test("de beheerder-poort stuurt een gewone gebruiker weg in plaats van hem door te laten", () => {
  const toegang = lees("toegang.ts");
  assert.match(toegang, /user\.role !== "ADMIN"/);
  assert.match(toegang, /redirect\("\/gebruikers\/profiel"\)/);
  assert.match(toegang, /if \(!user\) redirect\("\/login"\)/);
});

// ---------------------------------------------------------------------------
// De knoppen doen het weer (geen proefversie-rem meer)
// ---------------------------------------------------------------------------

test("het gebruikersformulier verzendt weer: geen preventDefault, geen uitgezette knop of veld", () => {
  const src = lees("GebruikerForm.tsx");
  assert.match(src, /<form data-no-persist action=\{formAction\}>/);
  assert.doesNotMatch(src, /onSubmit/);
  assert.doesNotMatch(src, /proefversie/i);
  // De verzendknop staat aan; alleen SubmitButton's eigen pending-stand mag remmen.
  assert.match(src, /<SubmitButton pendingLabel="Opslaan…">\{submitLabel\}<\/SubmitButton>/);
  assert.doesNotMatch(src, /<SubmitButton[^>]*\sdisabled/);
  // Het wachtwoordveld van een collega is weer in te vullen.
  assert.match(src, /name="password"\s+type="password"\s+autoComplete="new-password"/);
  assert.doesNotMatch(src, /type="password"\s+disabled/);
});

test("de proefversie-teksten zijn uit de gebruikersschermen verdwenen", () => {
  for (const bestand of [
    ["Team.tsx"],
    ["GebruikerForm.tsx"],
    ["nieuw", "page.tsx"],
    ["[id]", "bewerken", "page.tsx"],
    ["beveiliging", "page.tsx"],
    ["api-sleutels", "page.tsx"],
  ]) {
    const src = lees(...bestand);
    assert.doesNotMatch(src, /proefversie/i, bestand.join("/"));
    assert.doesNotMatch(src, /uitgeschakeld/i, bestand.join("/"));
    assert.doesNotMatch(src, /wijzigingen worden niet opgeslagen/i, bestand.join("/"));
  }
});

test("Team bewerkt en maakt weer aan via de echte server actions", () => {
  const src = lees("Team.tsx");
  assert.match(src, /import \{ createUser, updateUser \} from "\.\/actions"/);
  assert.match(src, /action=\{person \? updateUser : createUser\}/);
  // Het zijpaneel sluit zodra de ververste lijst binnenkomt.
  assert.match(src, /useEffect\(\(\) => \{ dialog\.current\?\.close\(\); \}, \[users\]\)/);
});

// ---------------------------------------------------------------------------
// Eigen wachtwoord: bestaande twee-stappen-flow, nooit een los wachtwoordveld
// ---------------------------------------------------------------------------

test("je eigen wachtwoord loopt via de bevestigingscode, niet via het gebruikersformulier", () => {
  const form = lees("GebruikerForm.tsx");
  // Bij je eigen account geen direct wachtwoordveld, maar de weg naar Beveiliging.
  assert.match(form, /isSelf \?/);
  assert.match(form, /href="\/gebruikers\/beveiliging"/);

  const pagina = lees("beveiliging", "page.tsx");
  assert.match(pagina, /import \{ PasswordForm \} from "\.\.\/PasswordForm"/);
  assert.match(pagina, /<PasswordForm email=\{me\.email\}\/>/);
  // Alleen je eigen adres — nooit een e-mailadres uit de URL of het formulier.
  assert.doesNotMatch(pagina, /searchParams|params/);

  // Tweestapsverificatie blijft wat het was: er is geen actie voor.
  assert.match(pagina, /Tweestapsverificatie: "Niet beschikbaar in dit dashboard"/);
});

test("het wachtwoordformulier blijft op de ingelogde gebruiker zelf werken", () => {
  const acties = lees("password-actions.ts");
  assert.match(acties, /^"use server";/);
  // Beide stappen halen de gebruiker uit de sessie; geen id uit het formulier.
  for (const fn of ["requestPasswordChange", "confirmPasswordCode"]) {
    const body = acties.slice(acties.indexOf(`export async function ${fn}`));
    assert.match(body.slice(0, 400), /const user = await currentUser\(\);\s*\n\s*if \(!user\) return \{ error: "Je bent niet ingelogd\." \};/, fn);
  }
  assert.doesNotMatch(acties, /formData\.get\("(id|userId|email)"\)/);
  // Stap 1 eist het huidige wachtwoord; stap 2 de code uit de mail.
  assert.match(acties, /Vul je huidige wachtwoord in/);
  assert.match(acties, /startPasswordChange\(user\.id, current, next\)/);
  assert.match(acties, /confirmPasswordChange\(user\.id, code\)/);
});

test("zonder mailserver belooft Beveiliging geen code die niet aankomt", () => {
  const pagina = lees("beveiliging", "page.tsx");
  assert.match(pagina, /isEmailConfigured/);
  assert.match(pagina, /\{mail\s*\?\s*<PasswordForm email=\{me\.email\}\/>/);
});

// ---------------------------------------------------------------------------
// API-sleutels: vervangen + testen aan, sleutel blijft afgeschermd
// ---------------------------------------------------------------------------

test("de API-sleutel is te vervangen, te wissen en te testen", () => {
  const src = lees("api-sleutels", "page.tsx");
  assert.match(src, /import \{ saveAiKey, clearAiKey \} from "\.\/actions"/);
  assert.match(src, /<form action=\{saveAiKey\}/);
  assert.match(src, /action=\{clearAiKey\}/);
  assert.match(src, /<TestConnectionButton provider=\{s\.provider\} configured=\{s\.configured\}\/>/);
  // Wissen alleen bij een sleutel uit het dashboard: een serversleutel blijft staan.
  assert.match(src, /s\.source === "dashboard" && [\s\S]*?clearAiKey/);
});

test("de opgeslagen sleutel komt nooit in de pagina terecht", () => {
  const src = lees("api-sleutels", "page.tsx");
  // Geen gemaskeerde of volledige sleutel renderen, en het veld start altijd leeg.
  assert.doesNotMatch(src, /s\.masked/);
  assert.doesNotMatch(src, /<Input\b[^>]*\b(defaultValue|value)=/);
  assert.match(src, /action=\{saveAiKey\} data-no-persist/);
  assert.doesNotMatch(src, /process\.env/);
  // Het invoerveld verbergt wat je typt en wordt niet door de browser bewaard.
  assert.match(src, /name="apiKey" type="password" autoComplete="off"/);
});

test("de verbindingstest geeft nooit de sleutel terug en crasht niet als schrijven uitstaat", () => {
  const knop = lees("api-sleutels", "TestConnectionButton.tsx");
  assert.match(knop, /try \{[\s\S]*await testAiConnection\(provider\)[\s\S]*\} catch \{/);
  assert.match(knop, /setResult\(\{ ok: false, message:/);

  const acties = lees("api-sleutels", "actions.ts");
  // Alleen een bekende provider mag de test in.
  assert.match(acties, /if \(!\(PROVIDERS as string\[\]\)\.includes\(provider\)\)/);
  assert.match(acties, /return testProviderConnection\(provider as AiProviderKey\)/);
});

// ---------------------------------------------------------------------------
// Buiten de Vercel-productieomgeving schrijft niets — ook deze knoppen niet
// ---------------------------------------------------------------------------

test("preview en lokaal blijven alleen-lezen voor de gebruikers-hub", () => {
  for (const pad of ["/gebruikers", "/gebruikers/nieuw", "/gebruikers/rechten", "/gebruikers/api-sleutels", "/gebruikers/beveiliging"]) {
    assert.equal(v2BlokkeertSchrijven("POST", pad), true, pad);
    assert.equal(v2BlokkeertSchrijven("GET", pad), false, pad);
  }
  // Die blokkade hangt aan de omgeving, niet aan een losse schakelaar.
  const proxy = readFileSync(join(__dirname, "..", "src", "proxy.ts"), "utf8");
  assert.match(proxy, /const ALLEEN_LEZEN = !productie\(process\.env\.VERCEL_ENV\)/);
  assert.equal(productie("preview"), false);
  assert.equal(productie("production"), true);
});
