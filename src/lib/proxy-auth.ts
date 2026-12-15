import { createHmac, timingSafeEqual } from "node:crypto";
import { isProefUitlezenVerzoek } from "./cv-proef";

// ---------------------------------------------------------------------------
// Toegang op de rand (proxy): alles behalve de openbare pagina's vraagt een
// geldige sessie-cookie. Zonder deze poort konden server actions en de PDF-
// routes in (app) (facturen, CV's, evaluaties) zonder login worden aangeroepen:
// de login-check in (app)/layout.tsx draait pas NA een action en geldt niet
// voor route handlers.
// ---------------------------------------------------------------------------

/** Pagina's die zonder login moeten werken (inloggen, sollicitaties, vakproef…). */
const OPENBAAR = ["/login", "/talentpool", "/v/", "/vacature", "/vakproef", "/wachtwoord-herstellen", "/wachtwoord-vergeten"];

export function isOpenbaar(pad: string): boolean {
  return OPENBAAR.some((p) => pad === p || pad.startsWith(p.endsWith("/") ? p : `${p}/`));
}

/**
 * Zet v2 dit verzoek met een 403 buiten de deur? v2 draait op dezelfde database
 * als het live dashboard en mag tot de overstap niets wijzigen: alles behalve
 * lezen en inloggen gaat eruit (zie ALLEEN_LEZEN in src/proxy.ts).
 *
 * EIGENAAR AKKOORD 2026-12-13 — CV-proef: POST
 * /api/cv-opmaak/uitlezen. Die route leest een geüpload CV in het geheugen uit
 * en geeft het JSON terug; hij schrijft niets in de database en niets in de
 * objectopslag (zie src/lib/cv-proef.ts). Exact dat pad en exact POST: al het
 * andere schrijven blijft dicht.
 */
export function v2BlokkeertSchrijven(methode: string, pad: string): boolean {
  if (methode === "GET" || methode === "HEAD") return false;
  if (pad === "/login") return false;
  // Eigenaar akkoord 2026-12-13: uitsluitend bestaande portaallink en kluiswachtwoord.
  if (methode === "POST" && pad === "/api/portaal-bewerken") return false;
  // Eigenaar akkoord 2026-12-14: eigen aandeel en vrije plaatsingen koppelen; beheerder mag meekijken.
  if (methode === "POST" && pad === "/api/recruiter-aandeel") return false;
  if (methode === "POST" && pad === "/api/evaluatie-opslaan") return false;
  if (methode === "POST" && pad === "/api/assistent") return false;
  if (methode === "POST" && pad === "/api/audit/jaarmap") return false;
  return !isProefUitlezenVerzoek(methode, pad);
}

/** userId uit de cookie "<userId>.<hmac>", of null als hij niet klopt. */
export function userIdUitCookie(token: string | undefined, secret: string | null): string | null {
  if (!token || !secret) return null;
  const i = token.lastIndexOf(".");
  if (i < 1) return null;
  const userId = token.slice(0, i);
  const a = Buffer.from(token.slice(i + 1));
  const b = Buffer.from(createHmac("sha256", secret).update(userId).digest("base64url"));
  return a.length === b.length && timingSafeEqual(a, b) ? userId : null;
}
