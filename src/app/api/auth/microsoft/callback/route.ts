import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { setSession } from "@/lib/session";
import { productionAuthError } from "@/lib/auth-policy";
import { emailUitIdToken, microsoftConfig, wisselCodeIn } from "@/lib/microsoft-login";

const naarLogin = (request: NextRequest, fout: string) => {
  const res = NextResponse.redirect(new URL(`/login?fout=${fout}`, request.url));
  res.cookies.delete({ name: "q4s_ms_state", path: "/api/auth/microsoft" });
  return res;
};

// Terugkomst van Microsoft: state checken, code inwisselen, account koppelen op e-mail.
export async function GET(request: NextRequest) {
  const cfg = microsoftConfig();
  if (!cfg) return naarLogin(request, "niet-ingesteld");
  if (productionAuthError()) return naarLogin(request, "sessie");

  const sp = request.nextUrl.searchParams;
  const state = sp.get("state") ?? "";
  const verwacht = request.cookies.get("q4s_ms_state")?.value ?? "";
  const a = Buffer.from(state);
  const b = Buffer.from(verwacht);
  if (!verwacht || a.length !== b.length || !timingSafeEqual(a, b)) return naarLogin(request, "verlopen");

  const code = sp.get("code");
  if (!code) return naarLogin(request, sp.get("error") === "access_denied" ? "geweigerd" : "microsoft");

  const redirectUri = new URL("/api/auth/microsoft/callback", request.url).toString();
  const idToken = await wisselCodeIn(cfg, code, redirectUri);
  const email = idToken ? emailUitIdToken(idToken, cfg) : null;
  if (!email) return naarLogin(request, "microsoft");

  const user = await db.appUser.findUnique({ where: { email } });
  if (!user || !user.active) return naarLogin(request, "geen-toegang");

  await db.appUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await setSession(user.id);
  const res = NextResponse.redirect(new URL("/", request.url));
  res.cookies.delete({ name: "q4s_ms_state", path: "/api/auth/microsoft" });
  return res;
}
