// ---------------------------------------------------------------------------
// Inloggen met het Microsoft-werkaccount (Entra ID, OpenID Connect code flow).
// Hergebruikt de bestaande app-registratie (MS_TENANT_ID / MS_CLIENT_ID /
// MS_CLIENT_SECRET, ook gebruikt voor OneDrive en mail). Alleen accounts uit
// de eigen tenant komen erin, en alleen als er een actieve AppUser met dat
// e-mailadres bestaat: Microsoft bewijst wie je bent, het dashboard bepaalt
// nog steeds wat je mag.
//
// Het id_token komt rechtstreeks van Microsoft's token-endpoint over TLS (server
// naar server, met clientgeheim). Volgens OIDC Core §3.1.3.7 mag de handtekening
// dan overgeslagen worden; we controleren wél tenant, app (aud) en verloop.
// ---------------------------------------------------------------------------

export type MicrosoftConfig = { tenantId: string; clientId: string };

export function microsoftConfig(): (MicrosoftConfig & { clientSecret: string }) | null {
  const tenantId = process.env.MS_TENANT_ID?.trim();
  const clientId = process.env.MS_CLIENT_ID?.trim();
  const clientSecret = process.env.MS_CLIENT_SECRET?.trim();
  if (!tenantId || !clientId || !clientSecret) return null;
  return { tenantId, clientId, clientSecret };
}

const base = (tenantId: string) => `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0`;

export function microsoftAuthorizeUrl(cfg: MicrosoftConfig, redirectUri: string, state: string): string {
  const u = new URL(`${base(cfg.tenantId)}/authorize`);
  u.searchParams.set("client_id", cfg.clientId);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("response_mode", "query");
  u.searchParams.set("scope", "openid profile email");
  u.searchParams.set("state", state);
  u.searchParams.set("prompt", "select_account");
  return u.toString();
}

/** Code inwisselen bij Microsoft; geeft het id_token terug of null. */
export async function wisselCodeIn(
  cfg: MicrosoftConfig & { clientSecret: string },
  code: string,
  redirectUri: string,
): Promise<string | null> {
  const res = await fetch(`${base(cfg.tenantId)}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      scope: "openid profile email",
    }),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const json = (await res.json().catch(() => null)) as { id_token?: unknown } | null;
  return typeof json?.id_token === "string" ? json.id_token : null;
}

/** E-mailadres uit het id_token, alleen als tenant, app en verloop kloppen. */
export function emailUitIdToken(idToken: string, cfg: MicrosoftConfig, nowSec = Math.floor(Date.now() / 1000)): string | null {
  const deel = idToken.split(".")[1];
  if (!deel) return null;
  let c: Record<string, unknown>;
  try {
    c = JSON.parse(Buffer.from(deel, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (c.tid !== cfg.tenantId || c.aud !== cfg.clientId) return null;
  if (typeof c.exp !== "number" || c.exp < nowSec) return null;
  const mail = [c.preferred_username, c.email, c.upn].find((v) => typeof v === "string" && v.includes("@"));
  return typeof mail === "string" ? mail.trim().toLowerCase() : null;
}
