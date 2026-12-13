import { getCompanySettings } from "@/lib/settings";
import { cvTemplateFromSettings } from "@/lib/cv-template";
import { CV_ASSET_PADEN } from "@/lib/cv-assets";
import { ProefCvEditor } from "./ProefCvEditor";

/**
 * Een net uitgelezen CV, nog nergens opgeslagen.
 *
 * `/cv-opmaak` stuurt hierheen nadat POST /api/cv-opmaak/uitlezen het CV heeft
 * uitgelezen; het resultaat staat in sessionStorage van dát tabblad (zie
 * src/lib/cv-proef.ts). Deze pagina haalt alleen de vormgeving op — de inhoud
 * komt uit de browser en gaat ook niet terug naar de server.
 *
 * Net als bij `[id]/page.tsx` gaat er met de hand een smalle selectie naar de
 * browser: de velden die op het CV terechtkomen, niet het hele settings-record.
 */

export const metadata = { title: "CV opmaak — nieuw CV" };
export const dynamic = "force-dynamic";

export default async function NieuwCvPage() {
  const settings = await getCompanySettings();
  const template = cvTemplateFromSettings(settings);

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      <ProefCvEditor
        secties={template.sectionOrder}
        afzender={{
          companyName: settings.companyName,
          address: settings.address,
          postalCode: settings.postalCode,
          city: settings.city,
          kvkNumber: settings.kvkNumber,
          website: settings.website,
        }}
        accent={template.accent}
        logoSrc={template.showLogo ? `/${CV_ASSET_PADEN.logo}` : null}
      />
    </div>
  );
}
