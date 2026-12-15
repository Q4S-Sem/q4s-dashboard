import { notFound } from "next/navigation";
import { getCompanySettings } from "@/lib/settings";
import { getVacatureDossier } from "../data";
import { Teksten } from "./Teksten";

// Geen eigen `metadata`: de titel van het dossier (de functie) komt uit de
// layout en blijft zo op elk tabblad staan.
export const dynamic = "force-dynamic";

export default async function VacatureTekstPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ bewaard?: string; fout?: string }>;
}) {
  const { id } = await params;
  const [d, settings, sp] = await Promise.all([
    getVacatureDossier(id),
    getCompanySettings(),
    searchParams,
  ]);
  if (!d) notFound();

  return (
    <Teksten
      tekst={d.werkTekst}
      bedrijf={settings.companyName || "Q4S"}
      vacatureId={d.vacatureId}
      dossierId={d.id}
      gepubliceerd={d.websiteStatus === "PUBLISHED"}
      klaargezet={d.linkedinTekst}
      bewaard={sp.bewaard === "1"}
      fout={
        sp.fout === "weg"
          ? "Deze vacature bestaat niet meer — de post is niet bewaard."
          : null
      }
    />
  );
}
