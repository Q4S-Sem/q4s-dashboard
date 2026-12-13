import { z } from "zod";
// Alleen het TYPE — `import type` verdwijnt bij het compileren, dus de browser
// (en de proxy) krijgen hier geen cv-extract/ai/prisma achteraan.
import type { CvSourceKind } from "./cv-extract";
import { cvProfileDataSchema } from "./cv-profile";
import { MAX_UPLOAD_BYTES } from "./upload-policy";

/**
 * PROEFMODUS "CV opmaak" — de regels achter de enige schrijf-uitzondering in v2.
 *
 * De eigenaar gaf op 2026-12-13 akkoord voor één smalle uitzondering op de
 * alleen-lezen-modus (zie ALLEEN_LEZEN in src/proxy.ts): een CV uploaden → door
 * de AI laten uitlezen → in de editor openen → PDF downloaden. Er gaat NIETS
 * naar de database en niets naar de objectopslag; het uitgelezen CV leeft in het
 * tabblad van de gebruiker (sessionStorage) en verdwijnt als hij dat sluit.
 *
 * Het échte CV gaat wél naar de AI-provider (Anthropic/Gemini) — ook dat is
 * expliciet goedgekeurd; het is dezelfde verwerking als bij de bestaande
 * CV-uitlezing (zie de AVG-notitie boven extractCvProfile in cv-extract.ts).
 *
 * Alles hier is pure logica zonder database, zodat de route, de proxy én de
 * browser dezelfde regels gebruiken.
 */

// ---------------------------------------------------------------------------
// De route
// ---------------------------------------------------------------------------

/** Het enige pad dat in v2 een POST mag ontvangen (naast /login). */
export const CV_PROEF_UITLEZEN_PAD = "/api/cv-opmaak/uitlezen";

/**
 * Is dit precies het proef-uitlees-verzoek? Exact pad én exact POST: een pad
 * eronder (`/uitlezen/opslaan`), een andere methode (PUT/DELETE) of een
 * afwijkende schrijfwijze valt er bewust buiten en wordt dus gewoon geblokkeerd.
 */
export function isProefUitlezenVerzoek(methode: string, pad: string): boolean {
  return methode === "POST" && pad === CV_PROEF_UITLEZEN_PAD;
}

/** Wat het veld in de FormData heet — route en browser moeten het eens zijn. */
export const CV_PROEF_VELD = "bestand";

// ---------------------------------------------------------------------------
// Het bestand
// ---------------------------------------------------------------------------

/** Voor het `accept`-attribuut van het bestandsveld; de server checkt opnieuw. */
export const CV_PROEF_ACCEPT = ".pdf,.docx,.png,.jpg,.jpeg,.webp,.gif";

export const CV_PROEF_MAX_MB = Math.floor(MAX_UPLOAD_BYTES / (1024 * 1024));

/**
 * Alleen de omvang — de browser kan dit al zeggen vóór hij een bestand van 40 MB
 * gaat uploaden. Null = in orde.
 */
export function proefGrootteFout(grootte: number): string | null {
  if (!Number.isFinite(grootte) || grootte <= 0) return "Dit bestand is leeg.";
  if (grootte > MAX_UPLOAD_BYTES) return `Dit bestand is te groot (max ${CV_PROEF_MAX_MB} MB).`;
  return null;
}

export type ProefBestandUitslag =
  | { ok: true; soort: CvSourceKind }
  | { ok: false; fout: string };

/**
 * Mag dit bestand uitgelezen worden? `soort` komt van resolveSourceKind()
 * (naam/mediatype met de magische bytes als terugval) — null betekent: dit is
 * geen CV-bestand.
 */
export function controleerProefBestand(bestand: {
  grootte: number;
  soort: CvSourceKind | null;
}): ProefBestandUitslag {
  const grootte = proefGrootteFout(bestand.grootte);
  if (grootte) return { ok: false, fout: grootte };
  if (!bestand.soort) {
    return {
      ok: false,
      fout: "Alleen PDF, Word (.docx) of een foto/scan van een CV kan uitgelezen worden.",
    };
  }
  return { ok: true, soort: bestand.soort };
}

// ---------------------------------------------------------------------------
// De AI-sleutels
//
// NOOIT .env lezen: of er een sleutel is, vertelt de bestaande code
// (isVisionConfigured / readyCvTextRoute in ai.ts, gevoed door ai-keys.ts —
// .env óf de in het dashboard opgeslagen sleutel). Hier staat alleen welke
// instelling er dan ontbreekt.
// ---------------------------------------------------------------------------

/** Waar de sleutels in het dashboard staan. */
export const AI_SLEUTELS_PAD = "/gebruikers/api-sleutels";
const SLEUTELS_HIER = `Instellingen → AI → API-sleutels (${AI_SLEUTELS_PAD})`;

export type AiSleutels = {
  /** PDF/afbeelding: Google Gemini of Anthropic Claude (isVisionConfigured). */
  vision: boolean;
  /** Word (.docx): OpenRouter, Gemini, Anthropic of een lokale Ollama (readyCvTextRoute). */
  tekst: boolean;
};

/**
 * Welke instelling ontbreekt om dít bestand uit te lezen — of null als het kan.
 * Zegt de naam van de sleutel én waar hij hoort, zodat de melding bruikbaar is
 * zonder dat iemand hoeft te raden.
 */
export function ontbrekendeAiSleutel(soort: CvSourceKind, sleutels: AiSleutels): string | null {
  if (soort === "docx") {
    if (sleutels.tekst) return null;
    return (
      "Om een Word-CV uit te lezen is een OpenRouter-, Google Gemini- of Anthropic Claude-sleutel nodig. " +
      `Zet die bij ${SLEUTELS_HIER}, of upload het CV als PDF.`
    );
  }
  if (sleutels.vision) return null;
  return (
    "Om een PDF of foto uit te lezen is een Google Gemini- of Anthropic Claude-sleutel nodig. " +
    `Zet die bij ${SLEUTELS_HIER}, of upload het CV als Word (.docx).`
  );
}

/**
 * De waarschuwing bóven de uploadzone: wat kan er met de sleutels die er nu
 * zijn? Null = alles kan, dan hoort er ook geen balk te staan.
 */
export function proefSleutelWaarschuwing(sleutels: AiSleutels): string | null {
  if (sleutels.vision && sleutels.tekst) return null;
  if (!sleutels.vision && !sleutels.tekst) {
    return `Er is nog geen AI-sleutel ingesteld, dus een CV kan niet uitgelezen worden. Zet er een bij ${SLEUTELS_HIER}.`;
  }
  if (!sleutels.vision) {
    return `Zonder Google Gemini- of Anthropic Claude-sleutel kunnen alleen Word-bestanden (.docx) uitgelezen worden. Zet er een bij ${SLEUTELS_HIER}.`;
  }
  return `Zonder OpenRouter-, Gemini- of Anthropic-sleutel voor tekst kan Word (.docx) niet uitgelezen worden; PDF en foto's wel.`;
}

// ---------------------------------------------------------------------------
// Het uitgelezen CV onderweg naar de editor
//
// Het resultaat gaat niet naar de database maar naar sessionStorage van dit ene
// tabblad. Dat is onbetrouwbare invoer (de gebruiker kan er zelf in), dus de
// editor leest het terug met hetzelfde Zod-schema als de AI-uitvoer.
// ---------------------------------------------------------------------------

export const CV_PROEF_SLEUTEL = "q4s:cv-opmaak:proef";

/** Melding die bij een proef-CV hoort — overal letterlijk dezelfde tekst. */
export const CV_PROEF_MELDING = "Proefmodus: niet bewaard — download de PDF";

export const proefCvSchema = z.object({
  /** Het uitgelezen profiel. */
  cv: cvProfileDataSchema,
  /** Bestandsnaam van het bron-CV, puur ter herkenning in de editor. */
  bron: z.string().nullish().transform((v) => (v ?? "").trim() || null),
  /** Wanneer het is uitgelezen (ISO) — de editor toont het als "bijgewerkt". */
  uitgelezen: z.string().nullish().transform((v) => (v ?? "").trim() || null),
});

export type ProefCv = z.infer<typeof proefCvSchema>;

/** sessionStorage-inhoud → een bruikbaar proef-CV, of null als er niets (goeds) staat. */
export function leesProefCv(raw: string | null | undefined): ProefCv | null {
  if (!raw) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = proefCvSchema.safeParse(json);
  if (!parsed.success) return null;
  // Een CV zonder naam én zonder werkervaring is geen uitlezing maar ruis.
  if (!parsed.data.cv.fullName && parsed.data.cv.experience.length === 0) return null;
  return parsed.data;
}
