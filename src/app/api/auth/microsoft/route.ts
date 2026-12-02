import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { microsoftAuthorizeUrl, microsoftConfig } from "@/lib/microsoft-login";

// Start van "Inloggen met Microsoft": state-cookie (tegen CSRF) en door naar Microsoft.
export async function GET(request: NextRequest) {
  const cfg = microsoftConfig();
  if (!cfg) return NextResponse.redirect(new URL("/login?fout=niet-ingesteld", request.url));
  const state = randomBytes(24).toString("base64url");
  const redirectUri = new URL("/api/auth/microsoft/callback", request.url).toString();
  const res = NextResponse.redirect(microsoftAuthorizeUrl(cfg, redirectUri, state));
  res.cookies.set("q4s_ms_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth/microsoft",
    maxAge: 600,
  });
  return res;
}
