import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { DealDetail } from "@/app/(app)/crm/deals/DealDetail";

export const metadata = { title: "Vacature" };
export const dynamic = "force-dynamic";

/**
 * De vacature zelf. De lijst stuurt hier zowel vacature-deals als website-
 * vacatures naartoe (een losse Vacancy heeft geen deal), dus we zoeken eerst de
 * deal en anders de website-vacature.
 */
export default async function VacatureDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const deal = await db.deal.findUnique({ where: { id }, select: { id: true } });
  if (deal) return <DealDetail id={id} basePath="/online/vacatures" />;

  const vacature = await db.vacancy.findUnique({ where: { id }, select: { id: true } });
  if (vacature) redirect(`/vacatures/${id}`);
  notFound();
}
