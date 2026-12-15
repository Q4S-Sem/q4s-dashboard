import assert from "node:assert/strict";
import test from "node:test";
import { createHmac } from "node:crypto";
import { isOpenbaar, userIdUitCookie, v2BlokkeertSchrijven } from "../src/lib/proxy-auth";
import { CV_PROEF_UITLEZEN_PAD } from "../src/lib/cv-proef";

test("openbare pagina's vs dashboard", () => {
  for (const p of ["/login", "/vacature/las-inspecteur", "/v/abc", "/vakproef/x", "/talentpool", "/wachtwoord-vergeten"]) assert.ok(isOpenbaar(p), p);
  for (const p of ["/", "/facturatie/verkoop/1/pdf", "/vacatures", "/vakproefjes", "/loginx", "/socials/cv-generator/1/pdf"]) assert.ok(!isOpenbaar(p), p);
});

test("v2 blijft alleen-lezen, op expliciet toegestane uitzonderingen na", () => {
  assert.equal(v2BlokkeertSchrijven("POST", "/api/recruiter-aandeel"), false);
  assert.equal(v2BlokkeertSchrijven("PUT", "/api/recruiter-aandeel"), true);
  assert.equal(v2BlokkeertSchrijven("POST", "/api/recruiter-aandeel/extra"), true);
  assert.equal(v2BlokkeertSchrijven("POST", "/api/portaal-bewerken"), false);
  // Deze POST mag erdoor: het CV wordt in het geheugen uitgelezen en nergens bewaard.
  assert.equal(v2BlokkeertSchrijven("POST", CV_PROEF_UITLEZEN_PAD), false);
  // Lezen en inloggen konden al.
  assert.equal(v2BlokkeertSchrijven("GET", "/kandidaten"), false);
  assert.equal(v2BlokkeertSchrijven("HEAD", "/cv-opmaak/1/pdf"), false);
  assert.equal(v2BlokkeertSchrijven("POST", "/login"), false);
  // Al het andere schrijven geeft nog steeds 403: server actions, andere API's,
  // een pad onder of naast de uitzondering, en een andere methode erop.
  for (const [m, p] of [
    ["POST", "/api/portaal-bewerken/"],
    ["POST", "/gebruikers/wachtwoorden"],
    ["PUT", "/api/portaal-bewerken"],
    ["DELETE", "/api/portaal-bewerken"],
    ["POST", "/kandidaten/nieuw"],
    ["POST", "/cv-opmaak"],
    ["POST", "/cv-opmaak/1"],
    ["POST", "/api/cv-opmaak"],
    ["POST", "/api/cv-opmaak/uitlezen/opslaan"],
    ["POST", "/api/cv-opmaak/uitlezen/"],
    ["POST", "/api/contracten/concept"],
    ["POST", "/api/cv/123"],
    ["PUT", "/api/cv-opmaak/uitlezen"],
    ["DELETE", "/api/cv-opmaak/uitlezen"],
    ["DELETE", "/klanten/1"],
    ["PATCH", "/facturatie/verkoop/1"],
    ["POST", "/login/nieuw"],
    ["POST", "/"],
  ] as const) {
    assert.equal(v2BlokkeertSchrijven(m, p), true, `${m} ${p} hoort geblokkeerd te blijven`);
  }
});

test("sessie-cookie: alleen een geldige handtekening telt", () => {
  const sig = createHmac("sha256", "geheim").update("user1").digest("base64url");
  assert.equal(userIdUitCookie(`user1.${sig}`, "geheim"), "user1");
  assert.equal(userIdUitCookie(`user2.${sig}`, "geheim"), null);
  assert.equal(userIdUitCookie(`user1.${sig}`, "ander"), null);
  assert.equal(userIdUitCookie(undefined, "geheim"), null);
  assert.equal(userIdUitCookie(`user1.${sig}`, null), null);
});
test("chat opens only its own POST endpoint",()=>{
  assert.equal(v2BlokkeertSchrijven("POST","/api/assistent"),false);
  assert.equal(v2BlokkeertSchrijven("POST","/api/assistent/extra"),true);
  assert.equal(v2BlokkeertSchrijven("PUT","/api/assistent"),true);
});
