import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isAuthRequired, sessionSigningSecret } from "@/lib/auth-policy";
import { isOpenbaar, userIdUitCookie, v2BlokkeertSchrijven } from "@/lib/proxy-auth";
import { db } from "@/lib/db";

/**
 * Proxy (voorheen middleware):
 *  1. Zet het pad in `x-pathname`, zodat (app)/layout.tsx de paginarechten kan afdwingen.
 *  2. Poort: buiten de openbare pagina's is een geldige sessie verplicht. Dat
 *     dekt ook server actions (die draaien vóór de layout-check) en de
 *     PDF-/download-routes onder (app). Schrijfacties (POST) checken daarbij of
 *     de gebruiker nog actief is; lezen leunt op de cookie + de layout.
 */
// v2 = het nieuwe dashboard naast het live dashboard, op dezelfde database.
// Alleen lezen + inloggen, behalve de onderstaande expliciete uitzonderingen.
// Eigenaar akkoord 2026-12-14: POST /api/assistent (alleen lezen en concepten, zonder verbruikslog).
// Eigenaar akkoord 2026-12-14: POST /api/recruiter-aandeel (eigen aandeel of vrije plaatsing koppelen, beheerder mag wisselen).
// Pas weghalen als v2 het live dashboard vervangt.
//
// Eigenaar akkoord 2026-12-13: POST /api/portaal-bewerken (beheerder, alleen url/passwordEnc).
// Eigenaar akkoord 2026-12-13: POST /api/cv-opmaak/uitlezen —
// een CV uitlezen in het geheugen voor de proefmodus van "CV opmaak". Die route
// schrijft niets in de database en niets in de objectopslag; zie
// v2BlokkeertSchrijven() in src/lib/proxy-auth.ts voor de precieze grens.
const ALLEEN_LEZEN = true;

export async function proxy(request: NextRequest) {
  const pad = request.nextUrl.pathname;
  const lezen = request.method === "GET" || request.method === "HEAD";
  if (ALLEEN_LEZEN && v2BlokkeertSchrijven(request.method, pad)) {
    return new NextResponse("Nieuw dashboard (v2) is alleen-lezen", { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  if (pad.startsWith("/api")) return NextResponse.next();
  if (isAuthRequired() && !isOpenbaar(pad)) {
    const userId = userIdUitCookie(request.cookies.get("q4s_session")?.value, sessionSigningSecret());
    const actief = userId && (lezen || (await nogActief(userId)));
    if (!actief) {
      if (!lezen) return new NextResponse("Niet ingelogd", { status: 401, headers: { "Cache-Control": "no-store" } });
      return NextResponse.redirect(new URL("/login", request.url));
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pad);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

/** Gedeactiveerde gebruiker mag niets meer wijzigen. Kan de database even niet,
 *  dan niet het hele dashboard blokkeren: de cookie is al geldig ondertekend. */
async function nogActief(userId: string): Promise<boolean> {
  try {
    return Boolean((await db.appUser.findUnique({ where: { id: userId }, select: { active: true } }))?.active);
  } catch {
    return true;
  }
}

export const config = {
  // Alles behalve statische bestanden. API-routes alleen voor de v2-schrijfblokkade; die hebben hun eigen auth.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.[\\w]+$).*)"],
};
