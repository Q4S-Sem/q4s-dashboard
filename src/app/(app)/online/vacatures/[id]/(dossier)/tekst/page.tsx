import { notFound } from "next/navigation";
import { getCompanySettings } from "@/lib/settings";
import { getVacatureDossier } from "../data";
import { Teksten } from "./Teksten";

// Geen eigen `metadata`: de titel van het dossier (de functie) komt uit de
// layout en blijft zo op elk tabblad staan.
export const dynamic = "force-dynamic";

export default async function VacatureTekstPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [d, settings] = await Promise.all([getVacatureDossier(id), getCompanySettings()]);
  if (!d) notFound();

  return (
    <Teksten
      tekst={d.werkTekst}
      bedrijf={settings.companyName || "Q4S"}
      vacatureId={d.vacatureId}
      gepubliceerd={d.websiteStatus === "PUBLISHED"}
      klaargezet={d.linkedinTekst}
    />
  );
}
