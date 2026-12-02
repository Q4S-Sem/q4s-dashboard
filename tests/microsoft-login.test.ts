import { test } from "node:test";
import assert from "node:assert/strict";
import { microsoftAuthorizeUrl, emailUitIdToken } from "../src/lib/microsoft-login";

const cfg = { tenantId: "tenant-1", clientId: "client-1" };
const tok = (claims: Record<string, unknown>) =>
  `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.y`;
const nu = 1_800_000_000;
const geldig = { tid: "tenant-1", aud: "client-1", exp: nu + 600, preferred_username: "Sem@Q4S.nl" };

test("authorize-URL: tenant, client, redirect, state en scopes", () => {
  const u = new URL(microsoftAuthorizeUrl(cfg, "https://v2.example/api/auth/microsoft/callback", "abc"));
  assert.equal(u.origin + u.pathname, "https://login.microsoftonline.com/tenant-1/oauth2/v2.0/authorize");
  assert.equal(u.searchParams.get("client_id"), "client-1");
  assert.equal(u.searchParams.get("response_type"), "code");
  assert.equal(u.searchParams.get("redirect_uri"), "https://v2.example/api/auth/microsoft/callback");
  assert.equal(u.searchParams.get("state"), "abc");
  assert.match(u.searchParams.get("scope") ?? "", /openid/);
});

test("id-token: geeft e-mail (kleine letters) alleen bij eigen tenant, eigen app en niet verlopen", () => {
  assert.equal(emailUitIdToken(tok(geldig), cfg, nu), "sem@q4s.nl");
  assert.equal(emailUitIdToken(tok({ ...geldig, preferred_username: undefined, email: "A@q4s.nl" }), cfg, nu), "a@q4s.nl");
  assert.equal(emailUitIdToken(tok({ ...geldig, tid: "ander-bedrijf" }), cfg, nu), null);
  assert.equal(emailUitIdToken(tok({ ...geldig, aud: "andere-app" }), cfg, nu), null);
  assert.equal(emailUitIdToken(tok({ ...geldig, exp: nu - 1 }), cfg, nu), null);
  assert.equal(emailUitIdToken(tok({ ...geldig, preferred_username: "geen-mail" }), cfg, nu), null);
  assert.equal(emailUitIdToken("onzin", cfg, nu), null);
});
