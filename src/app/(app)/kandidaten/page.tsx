import { beoordeelSpoorVan } from "@/lib/beoordelen";
import { BeoordeelScherm } from "./BeoordeelScherm";

export const metadata = { title: "Beoordelen" };
export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ spoor?: string; map?: string; q?: string }>;
}) {
  const sp = await searchParams;
  // ?spoor=VAST of ?spoor=ALLES — de chips bovenaan; standaard Projecten.
  return <BeoordeelScherm spoor={beoordeelSpoorVan(sp.spoor)} sp={sp} />;
}
