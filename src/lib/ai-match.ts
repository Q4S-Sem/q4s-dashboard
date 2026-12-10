import "server-only";
import { db } from "./db";
import { aiJSON, readyPersonalDataTextProvider } from "./ai";
import { labelFor, DISCIPLINES, CANDIDATE_RATINGS } from "./domain";
import { MATCH_DREMPEL, regelScore, type MatchUitkomst, type MatchVacature } from "./match-regels";

// ---------------------------------------------------------------------------
// Kandidaat <-> vacature matching voor de Bedrijfswerkruimte.
//
// Twee lagen:
//  1. AI-ranking (personalData-safe: Anthropic of lokale Ollama, NOOIT DeepSeek)
//     — leest de vacature-eisen + de kandidaatprofielen en geeft een 0..100 score
//     met een korte Nederlandse onderbouwing.
//  2. Gratis, deterministische fallback (discipline + trefwoord- + regio-overlap)
//     zodat de knop OOK werkt zonder AVG-veilige AI-sleutel.
//
// De uitkomst wordt in VacancyMatch bewaard (score 0..1) zodat de kaart de laatste
// ranking toont zonder opnieuw te hoeven draaien.
// ---------------------------------------------------------------------------

export type CandidateMatch = MatchUitkomst;

/** De vacaturevelden waarop gescoord wordt — zie src/lib/match-regels.ts. */
type VacancyRow = MatchVacature;

type CandidateRow = {
  id: string;
  firstName: string;
  lastName: string;
  discipline: string | null;
  headline: string | null;
  location: string | null;
  rating: string;
  experienceSummary: string | null;
};

/** AI-ranking (AVG-veilig). Gooit als er geen personalData-provider is. */
async function aiRank(v: VacancyRow, candidates: CandidateRow[]): Promise<CandidateMatch[]> {
  const provider = readyPersonalDataTextProvider();
  if (!provider) throw new Error("no-personal-data-provider");

  const vacancyBlock = [
    `Titel: ${v.title}`,
    v.discipline ? `Discipline: ${labelFor(DISCIPLINES, v.discipline)}` : null,
    v.location ? `Locatie: ${v.location}` : null,
    v.summary ? `Samenvatting: ${v.summary}` : null,
    v.requirements ? `Functie-eisen:\n${v.requirements}` : null,
    !v.requirements && v.rawText ? `Vacaturetekst:\n${v.rawText.slice(0, 2000)}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const candidateBlock = candidates
    .map((c) => {
      const parts = [
        `id: ${c.id}`,
        `naam: ${c.firstName} ${c.lastName}`,
        c.discipline ? `discipline: ${labelFor(DISCIPLINES, c.discipline)}` : null,
        c.headline ? `functie: ${c.headline}` : null,
        c.location ? `locatie: ${c.location}` : null,
        `beoordeling: ${labelFor(CANDIDATE_RATINGS, c.rating)}`,
        c.experienceSummary ? `ervaring: ${c.experienceSummary.slice(0, 600)}` : null,
      ].filter(Boolean);
      return `- ${parts.join(" | ")}`;
    })
    .join("\n");

  const schema = {
    type: "object",
    additionalProperties: false,
    properties: {
      matches: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            id: { type: "string" },
            score: { type: "number", description: "0-100 hoe goed de kandidaat past" },
            reason: { type: "string", description: "korte Nederlandse onderbouwing, max 1 zin" },
          },
          required: ["id", "score", "reason"],
        },
      },
    },
    required: ["matches"],
  };

  const result = await aiJSON<{ matches: { id: string; score: number; reason: string }[] }>({
    system:
      "Je bent een recruitment-matcher voor Q4S, een technisch detacheringsbureau in de staalbouw/industrie. " +
      "Beoordeel per kandidaat hoe goed die past bij de vacature op basis van discipline, ervaring, functie en regio. " +
      "Geef een score 0-100 en een korte Nederlandse onderbouwing. Wees kritisch: alleen echt passende kandidaten scoren hoog.",
    prompt: `VACATURE:\n${vacancyBlock}\n\nKANDIDATEN:\n${candidateBlock}\n\nGeef voor ELKE kandidaat een score en reden.`,
    schema,
    schemaName: "candidate_matches",
    personalData: true,
    provider,
    maxTokens: 2000,
  });

  const byId = new Map(candidates.map((c) => [c.id, c]));
  return result.matches
    .filter((m) => byId.has(m.id))
    .map((m) => ({
      candidateId: m.id,
      score: Math.max(0, Math.min(1, Math.round(m.score) / 100)),
      reason: m.reason?.trim() || "AI-match",
    }));
}

/**
 * Rangschik de talentpool tegen één vacature. Probeert AI (AVG-veilig); valt bij
 * geen sleutel of fout terug op de gratis regel-score. Bewaart de top in
 * VacancyMatch en geeft de gerangschikte lijst terug (hoogste score eerst).
 */
export async function matchVacancy(
  vacancyId: string,
): Promise<{ matches: CandidateMatch[]; usedAI: boolean }> {
  const vacancy = await db.vacancy.findUnique({
    where: { id: vacancyId },
    select: {
      id: true, title: true, rawText: true, discipline: true, location: true,
      requirements: true, summary: true,
    },
  });
  if (!vacancy) return { matches: [], usedAI: false };

  const candidates = await loadCandidatesForVacancy(vacancy.discipline);
  if (candidates.length === 0) return { matches: [], usedAI: false };

  let matches: CandidateMatch[] = [];
  let usedAI = false;
  try {
    matches = await aiRank(vacancy, candidates);
    // Een leeg AI-antwoord is géén geslaagde ranking — val terug op de regels.
    usedAI = matches.length > 0;
  } catch {
    matches = [];
  }
  if (matches.length === 0) {
    matches = candidates.map((c) => regelScore(vacancy, c));
    usedAI = false;
  }

  matches.sort((a, b) => b.score - a.score);

  // Bewaar de matches met een zinvolle score (de matchdrempel) zodat de kaart de ranking
  // toont zonder opnieuw te draaien; oude matches voor deze vacature opschonen.
  // Dat opschonen gebeurt ALLEEN als er echt een ranking uit is gekomen: leverden
  // zowel de AI als de regelscore niets op, dan is de bestaande lijst beter dan
  // een lege lijst en blijft hij staan.
  if (matches.length > 0) {
    const keep = matches.filter((m) => m.score >= MATCH_DREMPEL);
    await db.$transaction([
      db.vacancyMatch.deleteMany({ where: { vacancyId } }),
      ...keep.map((m) =>
        db.vacancyMatch.create({
          data: { vacancyId, candidateId: m.candidateId, score: m.score, reason: m.reason },
        }),
      ),
    ]);
  }
  await db.vacancy.update({ where: { id: vacancyId }, data: { lastMatchedAt: new Date() } });

  return { matches, usedAI };
}

/**
 * De kandidaten die tegen deze vacature worden gerangschikt. Staat er een
 * discipline op de vacature, dan wordt daar eerst op voorgeselecteerd — anders
 * vulde een willekeurige greep van 200 rijen (zonder sortering) het AI-prompt met
 * mensen uit een heel ander vakgebied. Levert die voorselectie niemand op, dan
 * alsnog de hele talentpool; in beide gevallen de laatst bijgewerkte eerst.
 */
async function loadCandidatesForVacancy(discipline: string | null): Promise<CandidateRow[]> {
  const query = {
    select: {
      id: true, firstName: true, lastName: true, discipline: true,
      headline: true, location: true, rating: true, experienceSummary: true,
    },
    orderBy: { updatedAt: "desc" },
    take: 200,
  } as const;
  // Niet-inzetbare kandidaten niet voorstellen.
  const base = { rating: { not: "NIET_MEER" } };

  if (discipline) {
    const sameDiscipline = await db.candidate.findMany({ where: { ...base, discipline }, ...query });
    if (sameDiscipline.length > 0) return sameDiscipline;
  }
  return db.candidate.findMany({ where: base, ...query });
}

/**
 * Rangschik de talentpool tegen één CRM-vacature (Deal). Zelfde AI-logica als
 * matchVacancy maar leest de velden van de Deal. Persisteert NIET (deals hebben
 * geen VacancyMatch-tabel) — geeft de gerangschikte lijst live terug zodat de
 * recruiter meteen de beste kandidaat kan koppelen.
 */
export async function matchDealCandidates(
  dealId: string,
): Promise<{ matches: CandidateMatch[]; usedAI: boolean }> {
  const deal = await db.deal.findUnique({
    where: { id: dealId },
    select: {
      id: true, title: true, discipline: true, location: true,
      requirements: true, responsibilities: true, niceToHave: true,
      certificates: true, experienceText: true,
    },
  });
  if (!deal) return { matches: [], usedAI: false };

  // Bouw een VacancyRow uit de deal-velden (hergebruik van dezelfde ranking).
  const v: VacancyRow = {
    id: deal.id,
    title: deal.title,
    discipline: deal.discipline,
    location: deal.location,
    requirements: [deal.requirements, deal.certificates, deal.experienceText]
      .filter(Boolean)
      .join("\n") || null,
    summary: [deal.responsibilities, deal.niceToHave].filter(Boolean).join("\n") || null,
    rawText: [deal.title, deal.responsibilities, deal.requirements]
      .filter(Boolean)
      .join("\n"),
  };

  const candidates = await db.candidate.findMany({
    where: { rating: { not: "NIET_MEER" } },
    select: {
      id: true, firstName: true, lastName: true, discipline: true,
      headline: true, location: true, rating: true, experienceSummary: true,
    },
    take: 200,
  });
  if (candidates.length === 0) return { matches: [], usedAI: false };

  let matches: CandidateMatch[];
  let usedAI = false;
  try {
    matches = await aiRank(v, candidates);
    usedAI = true;
  } catch {
    matches = candidates.map((c) => regelScore(v, c));
  }
  matches.sort((a, b) => b.score - a.score);
  return { matches, usedAI };
}
