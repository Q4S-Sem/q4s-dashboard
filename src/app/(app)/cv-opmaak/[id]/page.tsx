import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCompanySettings } from "@/lib/settings";
import { profileToData } from "@/lib/cv-doc";
import { cvWerkVan } from "@/lib/cv-layout";
import { cvTemplateFromSettings } from "@/lib/cv-template";
import { CV_ASSET_PADEN } from "@/lib/cv-assets";
import { CvEditor } from "./CvEditor";

/**
 * De editor: in het CV zélf werken en er daarna een PDF van maken.
 *
 * Deze pagina doet niets anders dan het profiel inladen en het beginpunt van de
 * editor klaarzetten; het bewerken zelf gebeurt in de browser en gaat pas de
 * database in als je op "Opslaan in map" klikt (zie CvEditor.tsx).
 *
 * Wat er naar de browser gaat, gaat bewust met de hand: alleen de velden die op
 * het CV terechtkomen. Niet het hele `CompanySettings`-record (daar zitten
 * mailserver-gegevens in) en van de kandidaat alleen de drie contactregels die
 * op een CV op naam sowieso al worden afgedrukt.
 */

export const metadata = { title: "CV opmaak — bewerken" };
export const dynamic = "force-dynamic";

export default async function CvEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ opgeslagen?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;

  const profile = await db.cvProfile.findUnique({
    where: { id },
    include: { candidate: true },
  });
  if (!profile) notFound();

  const settings = await getCompanySettings();
  const template = cvTemplateFromSettings(settings);

  const kandidaatNaam = profile.candidate
    ? `${profile.candidate.firstName} ${profile.candidate.lastName}`.trim()
    : null;

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <CvEditor
        opgeslagen={sp.opgeslagen === "1"}
        begin={cvWerkVan(profileToData(profile), profile.anonymize, template.showPhoto, template.sectionOrder)}
        profiel={{
          id: profile.id,
          bijgewerkt: profile.updatedAt.toISOString(),
          bron: profile.sourceOriginalName,
          kandidaatId: profile.candidateId,
          kandidaatNaam,
        }}
        afzender={{
          companyName: settings.companyName,
          address: settings.address,
          postalCode: settings.postalCode,
          city: settings.city,
          kvkNumber: settings.kvkNumber,
          website: settings.website,
        }}
        kandidaat={
          profile.candidate
            ? {
                email: profile.candidate.email,
                phone: profile.candidate.phone,
                linkedinUrl: profile.candidate.linkedinUrl,
              }
            : null
        }
        accent={template.accent}
        // Null = geen logo, en dan laat de PDF het ook weg (zie CvEditor).
        logoSrc={template.showLogo ? `/${CV_ASSET_PADEN.logo}` : null}
        fotoUrl={profile.candidate?.photoFileName ? `/api/kandidaat-foto/${profile.candidate.id}` : null}
      />
    </div>
  );
}
