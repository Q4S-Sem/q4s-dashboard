import { db } from "@/lib/db";
import { getCompanySettings } from "@/lib/settings";
import { PaginaKop } from "@/components/ui/filter-tegels";
import { cardDefaultsFromVacancy, KAART_STIJLEN } from "@/lib/linkedin-card";
import { fotoNaam, verdeelFotos } from "@/lib/linkedin-foto";
import { LinkedInStudio, type StudioVacature } from "./LinkedInStudio";

export const metadata = { title: "LinkedIn-studio" };
export const dynamic = "force-dynamic";

export default async function LinkedInStudioPage({ searchParams }: { searchParams: Promise<{ vac?: string }> }) {
  const { vac } = await searchParams;
  const [vacancies, settings] = await Promise.all([
    // Alleen vacatures die echt online staan op q4s.nl.
    db.vacancy.findMany({
      where: { status: "PUBLISHED" },
      orderBy: { createdAt: "desc" },
      take: 150,
      select: {
        id: true, title: true, discipline: true, location: true, employmentType: true, salary: true,
        responsibilities: true, requirements: true, summary: true, slug: true, status: true,
        // Duur staat op de vacature in de pipeline (Deal.durationText), niet op de website-vacature.
        deals: { where: { durationText: { not: null } }, orderBy: { updatedAt: "desc" }, take: 1, select: { durationText: true } },
        socialPosts: {
          where: { platform: "LINKEDIN", status: "PUBLISHED" },
          orderBy: { publishedAt: "desc" },
          take: 1,
          select: { publishedAt: true },
        },
      },
    }),
    getCompanySettings(),
  ]);

  // Oudste eerst verdelen: een nieuwe vacature verandert de foto's van eerdere posts niet.
  const oudsteEerst = [...vacancies].reverse();
  const fotoNr = verdeelFotos(oudsteEerst.map((v) => ({ id: v.id, vakgebied: v.discipline ?? "", titel: v.title })));
  // De kaartstijl loopt gewoon rond, zodat de tijdlijn niet steeds hetzelfde beeld toont.
  const stijlNr = new Map(oudsteEerst.map((v, i) => [v.id, i % KAART_STIJLEN.length]));

  const vacatures: StudioVacature[] = vacancies.map((v) => ({
      id: v.id,
      title: v.title,
      discipline: v.discipline ?? "",
      location: v.location ?? "",
      employmentType: v.employmentType ?? "",
      salary: v.salary ?? "",
      responsibilities: v.responsibilities ?? "",
      requirements: v.requirements ?? "",
      summary: v.summary ?? "",
      slug: v.slug,
      status: v.status,
      card: {
        ...cardDefaultsFromVacancy({ ...v, durationText: v.deals[0]?.durationText }),
        foto: fotoNr.get(v.id) ?? 0,
        // Op naam vastgezet: na het vertalen van de titel blijft het dezelfde foto.
        fotoNaam: fotoNaam(v.discipline ?? "", v.title, fotoNr.get(v.id)),
        stijl: stijlNr.get(v.id) ?? 0,
      },
      gepostOp: v.socialPosts[0]?.publishedAt?.toISOString() ?? null,
    }));

  return (
    <div className="space-y-5">
      <PaginaKop titel="LinkedIn-studio" sub="Kies een vacature en loop de knoppen van links naar rechts af." />
      <LinkedInStudio
        vacatures={vacatures}
        preselectId={vac}
        ogBase="/website/linkedin-afbeelding/og"
        contact={{
          companyName: settings.companyName || "Q4S",
          contactName: "",
          contactEmail: "cv@q4s.nl",
          contactPhone: "+31 6 83859566",
        }}
      />
    </div>
  );
}
