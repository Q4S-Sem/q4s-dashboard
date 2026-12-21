import { db } from "@/lib/db";
import { corsHeaders } from "@/lib/public-api";
import { clientIp, rateLimited } from "@/lib/ratelimit";
import { leesInschrijving } from "@/lib/nieuwsbrief";

/**
 * Publiek inschrijfpunt voor vacature-alerts en de nieuwsbrief (footer q4s.nl).
 *
 *   POST /api/public/nieuwsbrief   (JSON of form-data)
 *   velden: email, alerts, nieuwsbrief, [_gotcha honeypot]
 *
 * Schrijft alleen een NewsletterSubscriber weg (upsert op e-mail); opnieuw
 * aanmelden zet de keuzes bij en heft een eerdere uitschrijving op.
 * De website controleert Turnstile; hier: honeypot, validatie en rate-limit.
 */

export const runtime = "nodejs";

export async function OPTIONS(req: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

export async function POST(req: Request) {
  const headers = { "content-type": "application/json", ...corsHeaders(req) };
  const ip = await clientIp();
  if (rateLimited(`public-newsletter:${ip}`, 5, 60_000)) {
    return new Response(JSON.stringify({ ok: false, error: "te veel pogingen" }), { status: 429, headers });
  }
  let input: Record<string, unknown> = {};
  try {
    input = (req.headers.get("content-type") ?? "").includes("application/json")
      ? await req.json()
      : Object.fromEntries((await req.formData()).entries());
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "ongeldige aanvraag" }), { status: 400, headers });
  }
  const r = leesInschrijving(input);
  if (!r.ok) {
    // Honeypot: doe alsof het gelukt is, zodat bots niets leren.
    const spam = r.fout === "spam";
    return new Response(JSON.stringify(spam ? { ok: true } : { ok: false, error: r.fout }), { status: spam ? 200 : 400, headers });
  }
  await db.newsletterSubscriber.upsert({
    where: { email: r.email },
    create: { email: r.email, alerts: r.alerts, newsletter: r.newsletter },
    update: { alerts: r.alerts, newsletter: r.newsletter, unsubscribedAt: null },
  });
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
}
