import { db } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { isVisionConfigured, readyCvTextRoute } from "@/lib/ai";
import { anonymizeName } from "@/lib/cv-doc";
import { parseSection, cvCertificateSchema, cvExperienceSchema } from "@/lib/cv-profile";
import { isCvWeergave, type CvRij, type CvWeergave } from "@/lib/cv-layout";
import { CvOpmaak, type KandidaatBron } from "./CvOpmaak";

/**
 * CV opmaak — ÉÉN pagina (eigenaar, 2026-12-13): bovenaan een CV erin zetten,
 * daaronder alles wat al is opgemaakt, in mappen.
 *
 * Een CV hier neerleggen wordt uitgelezen zonder iets te bewaren en opent in de
 * editor op `/cv-opmaak/nieuw` (eigenaar akkoord 2026-12-13; zie src/lib/cv-proef.ts
 * en src/app/api/cv-opmaak/uitlezen/route.ts). "Opmaken" bij een kandidaat slaat
 * wél een profiel op — dat hoort bij die kandidaat te blijven staan.
 *
 * De oude twee pagina's (CV-generator + Inkomende CV's) zijn hierin opgegaan:
 * de binnengekomen CV's zijn geen eigen scherm meer maar een bron bij het
 * uploaden (zie `KandidaatBron` hieronder). Oude adressen sturen door
 * (next.config.ts) en de bewaarde rechten verhuizen mee (LEGACY_HREFS).
 */

export const metadata = { title: "CV opmaak" };
export const dynamic = "force-dynamic";

/** Zoveel kandidaten gaan mee naar de kiezer; meer dan dit zoek je niet in een lijst. */
const MAX_BRONNEN = 400;

export default async function CvOpmaakPage({
  searchParams,
}: {
  searchParams: Promise<{ map?: string; q?: string; weergave?: string; fout?: string }>;
}) {
  const sp = await searchParams;

  // Alleen de id, en alleen om de eigen mappen in de browser per gebruiker te
  // scheiden (zie cv-mappen.ts). Null in de open dev-modus — dan heeft die
  // browser maar één gebruiker.
  const [ingelogd, profiles, kandidaten] = await Promise.all([
    currentUser(),
    db.cvProfile.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        candidate: { select: { id: true, firstName: true, lastName: true, discipline: true } },
      },
    }),
    // Alleen kandidaten met een CV in het dossier: zonder bronbestand valt er
    // hier niets op te maken.
    db.candidate.findMany({
      where: { cvFileName: { not: null } },
      orderBy: { createdAt: "desc" },
      take: MAX_BRONNEN,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        headline: true,
        discipline: true,
        source: true,
        createdAt: true,
        cvOriginalName: true,
        cvProfile: { select: { id: true } },
      },
    }),
  ]);

  const rijen: CvRij[] = profiles.map((p) => {
    const volledigeNaam = p.fullName;
    return {
      id: p.id,
      naam: p.anonymize ? anonymizeName(volledigeNaam) : volledigeNaam,
      volledigeNaam,
      functie: p.headline,
      kandidaatId: p.candidate?.id ?? null,
      kandidaatNaam: p.candidate ? `${p.candidate.firstName} ${p.candidate.lastName}`.trim() : null,
      discipline: p.candidate?.discipline ?? null,
      anoniem: p.anonymize,
      bijgewerkt: p.updatedAt.toISOString(),
      bron: p.sourceOriginalName,
      functies: parseSection(p.experienceJson, cvExperienceSchema).length,
      certificaten: parseSection(p.certificatesJson, cvCertificateSchema).length,
    };
  });

  const bronnen: KandidaatBron[] = kandidaten.map((k) => ({
    id: k.id,
    naam: `${k.firstName} ${k.lastName}`.trim(),
    functie: k.headline,
    discipline: k.discipline,
    // WEBSITE/EMAIL = binnengekomen via de sollicitatiepagina of cv@q4s.nl; dat
    // was de oude pagina "Inkomende CV's", nu een filter in de kiezer.
    binnengekomen: k.source === "WEBSITE" || k.source === "EMAIL",
    binnen: k.createdAt.toISOString(),
    bestand: k.cvOriginalName,
    profielId: k.cvProfile?.id ?? null,
  }));

  // Welke sleutels er zijn, bepaalt wat de uploadzone aankan: PDF/foto gaan via
  // de vision-provider, Word (.docx) via de AVG-veilige tekstroute. Dit komt uit
  // ai.ts/ai-keys.ts (.env óf de in het dashboard opgeslagen sleutel) — nooit uit
  // een .env-bestand dat we zelf openen.
  const sleutels = { vision: isVisionConfigured(), tekst: readyCvTextRoute() !== null };

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <CvOpmaak
        rijen={rijen}
        bronnen={bronnen}
        nu={new Date().toISOString()}
        sleutels={sleutels}
        beginMap={sp.map?.trim() || "alle"}
        beginZoek={sp.q?.trim() || ""}
        beginWeergave={isCvWeergave(sp.weergave) ? (sp.weergave as CvWeergave) : "alle"}
        gebruiker={ingelogd?.id ?? null}
        // De codes komen uit `profileFromCandidateCv` ("Opmaken" bij een kandidaat).
        fout={
          sp.fout === "geen-cv"
            ? "Bij deze kandidaat staat geen CV in het dossier — upload het hierboven."
            : sp.fout === "cv-bestand"
              ? "Het CV-bestand van deze kandidaat is niet te openen. Upload het opnieuw bij de kandidaat."
              : sp.fout === "uitlezen"
                ? "Dit CV is niet uit te lezen. Probeer het hierboven met het bestand zelf, of vul het CV met de hand."
                : null
        }
      />
    </div>
  );
}
