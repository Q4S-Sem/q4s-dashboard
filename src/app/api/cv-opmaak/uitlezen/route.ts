import { requireApiSession } from "@/lib/api-auth";
import { isVisionConfigured, readyCvTextRoute } from "@/lib/ai";
import { ensureAiKeysLoaded } from "@/lib/ai-keys";
import { zonderAiUsageLog } from "@/lib/ai-usage-scope";
import { CvExtractError, extractCvProfile, resolveSourceKind } from "@/lib/cv-extract";
import {
  CV_PROEF_VELD,
  controleerProefBestand,
  ontbrekendeAiSleutel,
} from "@/lib/cv-proef";
import { isMultipartUploadWithinLimit } from "@/lib/upload-policy";

/**
 * POST /api/cv-opmaak/uitlezen — een CV uitlezen ZONDER iets te bewaren.
 *
 * De enige schrijf-uitzondering in v2 (eigenaar akkoord 2026-12-13, zie
 * v2BlokkeertSchrijven in src/lib/proxy-auth.ts). Wat deze route doet:
 * bestand → bytes in het geheugen → de bestaande AI-uitlezing
 * ({@link extractCvProfile}) → het CV-JSON terug naar de browser, die het in
 * sessionStorage zet en de editor opent. Daarna is het weg.
 *
 * WAT HIER NIET GEBEURT, en waarom dat hier moet blijven staan:
 *  - geen `db.cvProfile`/`db.candidate`-schrijf (anders dan runCvIntakeShortlist,
 *    dat wél een profiel opslaat — die weg loopt hier bewust niet langs),
 *  - geen upload naar de objectopslag (het bestand wordt nooit weggeschreven),
 *  - geen audit- of verbruiksregel: `recordAiUsage()` is de enige DB-schrijf in
 *    de AI-laag en slaat zichzelf over binnen {@link zonderAiUsageLog}.
 *
 * Het CV zelf gaat wél naar de AI-provider (Anthropic/Gemini) — expliciet
 * goedgekeurd en dezelfde verwerking als de bestaande CV-uitlezing.
 */

export const dynamic = "force-dynamic";

type Fout = { ok: false; fout: string };

function fout(melding: string, status: number): Response {
  return Response.json({ ok: false, fout: melding } satisfies Fout, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(req: Request) {
  const gate = await requireApiSession();
  if (gate) return gate;

  // Grens vóór het parsen: anders leest Next eerst een verzoek van honderden MB
  // helemaal in voordat wij er iets van vinden.
  const lengte = Number(req.headers.get("content-length") ?? "0");
  if (req.headers.has("content-length") && !isMultipartUploadWithinLimit(lengte)) {
    return fout("Dit bestand is te groot.", 413);
  }

  let bestand: File | null = null;
  try {
    const fd = await req.formData();
    const waarde = fd.get(CV_PROEF_VELD);
    bestand = waarde instanceof File ? waarde : null;
  } catch {
    return fout("Het verzoek kon niet gelezen worden. Probeer het opnieuw.", 400);
  }
  if (!bestand) return fout("Geen bestand ontvangen.", 400);

  const naam = bestand.name;
  const mediatype = bestand.type;
  const bytes = Buffer.from(await bestand.arrayBuffer());
  const uitslag = controleerProefBestand({
    grootte: bytes.byteLength,
    soort: resolveSourceKind(bytes, naam, mediatype),
  });
  if (!uitslag.ok) return fout(uitslag.fout, 415);

  // Serverless: een sleutel die via het dashboard is toegevoegd staat nog niet in
  // de env van een warme instance. Dit is een DB-LEESACTIE (findMany), geen schrijf.
  await ensureAiKeysLoaded();
  const ontbreekt = ontbrekendeAiSleutel(uitslag.soort, {
    vision: isVisionConfigured(),
    tekst: readyCvTextRoute() !== null,
  });
  if (ontbreekt) return fout(ontbreekt, 503);

  try {
    const cv = await zonderAiUsageLog(() => extractCvProfile(bytes, naam, mediatype));
    return Response.json(
      { ok: true, cv, bron: naam, uitgelezen: new Date().toISOString() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (cause) {
    // CvExtractError draagt een melding die de recruiter mag zien (welk formaat,
    // welke sleutel); al het andere is een storing en blijft een algemene tekst.
    if (cause instanceof CvExtractError) return fout(cause.message, 422);
    // Alleen de melding in het logboek, niet het hele antwoord van de provider:
    // daar kan CV-tekst in zitten en die hoort nergens bewaard te worden.
    console.error(
      "CV-proefuitlezing mislukt:",
      cause instanceof Error ? cause.message : "onbekende fout",
    );
    return fout("Het CV kon niet uitgelezen worden. Probeer het opnieuw.", 502);
  }
}
