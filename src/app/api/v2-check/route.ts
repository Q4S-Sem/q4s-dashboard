import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { productionAuthError } from "@/lib/auth-policy";

// v2-diagnose: welke instellingen zijn er op deze omgeving? Alleen ja/nee,
// nooit een waarde. Weghalen bij livegang van v2.
export const dynamic = "force-dynamic";

export async function GET() {
  const heeft = (k: string) => Boolean(process.env[k]?.trim());
  let database = "niet bereikbaar";
  try {
    await db.appUser.count();
    database = "ok";
  } catch {
    /* blijft "niet bereikbaar" */
  }
  return NextResponse.json(
    {
      omgeving: process.env.VERCEL_ENV ?? "lokaal",
      branch: process.env.VERCEL_GIT_COMMIT_REF ?? null,
      AUTH_SECRET: heeft("AUTH_SECRET"),
      inloggen_met_wachtwoord: productionAuthError() ? "uit: AUTH_SECRET ontbreekt" : "ok",
      DATABASE_URL: heeft("DATABASE_URL"),
      database,
      MS_TENANT_ID: heeft("MS_TENANT_ID"),
      MS_CLIENT_ID: heeft("MS_CLIENT_ID"),
      MS_CLIENT_SECRET: heeft("MS_CLIENT_SECRET"),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
