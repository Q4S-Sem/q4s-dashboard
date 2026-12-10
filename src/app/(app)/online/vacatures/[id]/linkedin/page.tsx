import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { BackLink } from "@/components/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { cardDefaultsFromDeal } from "@/lib/linkedin-card";
import { LinkedInEditor } from "./LinkedInEditor";

export const metadata = { title: "LinkedIn-afbeelding" };
export const dynamic = "force-dynamic";

export default async function LinkedInImagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const deal = await db.deal.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      company: true,
      discipline: true,
      location: true,
      employmentType: true,
      hoursPerWeek: true,
      durationText: true,
      responsibilities: true,
      expectedCloseDate: true,
    },
  });
  if (!deal) notFound();

  // Elke vacature een eigen startfoto (vast per vacature), niet allemaal foto 0.
  const defaults = { ...cardDefaultsFromDeal(deal), foto: [...deal.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 0) };

  return (
    <div className="space-y-6">
      <BackLink href={`/online/vacatures/${deal.id}/social`}>Terug naar de vacature</BackLink>
      <PageHeader
        title="LinkedIn-afbeelding"
        description="Automatisch gevuld vanuit de vacature, in de vaste Q4S-huisstijl en het LinkedIn-formaat (1080×1350). Pas de tekst aan en download de afbeelding."
      />
      <LinkedInEditor dealId={deal.id} initial={defaults} ogBase={`/online/vacatures/${deal.id}/linkedin/og`} />
    </div>
  );
}
