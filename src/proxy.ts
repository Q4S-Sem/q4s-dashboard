import { productie } from "@/lib/livegang";
import { canAccessPath } from "@/components/nav";
import { userById } from "@/lib/session";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isAuthRequired, sessionSigningSecret } from "@/lib/auth-policy";
import { isOpenbaar, userIdUitCookie, v2BlokkeertSchrijven } from "@/lib/proxy-auth";

/**
 * Proxy (voorheen middleware):
 *  1. Zet het pad in `x-pathname`, zodat (app)/layout.tsx de paginarechten kan afdwingen.
 *  2. Poort: buiten de openbare pagina's is een geldige sessie verplicht. Dat
 *     dekt ook server actions (die draaien vóór de layout-check) en de
 *     PDF-/download-routes onder (app). Schrijfacties (POST) checken daarbij of
 *     de gebruiker nog actief is; lezen leunt op de cookie + de layout.
 */
// Production uses the existing authenticated actions. Local and preview stay protected.
const ALLEEN_LEZEN = !productie(process.env.VERCEL_ENV);

export async function proxy(request: NextRequest) {
  const pad = request.nextUrl.pathname;
  const lezen = request.method === "GET" || request.method === "HEAD";
  if (ALLEEN_LEZEN && v2BlokkeertSchrijven(request.method, pad)) {
    return new NextResponse("Nieuw dashboard (v2) is alleen-lezen", { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  if (pad.startsWith("/api")) return NextResponse.next();
  if (isAuthRequired() && !isOpenbaar(pad)) {
    const userId = userIdUitCookie(request.cookies.get("q4s_session")?.value, sessionSigningSecret());
    if (!userId) {
      if (!lezen) return new NextResponse("Niet ingelogd", { status: 401, headers: { "Cache-Control": "no-store" } });
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (!lezen) {
      const user = await userById(userId);
      if (!user || !canAccessPath(pad,user)) return new NextResponse("Geen toegang", {status:403});
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pad);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  // Alles behalve statische bestanden. API-routes alleen voor de v2-schrijfblokkade; die hebben hun eigen auth.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.[\\w]+$).*)"],
};
