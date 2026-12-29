import { redirect } from "next/navigation";

/** Het overzicht is opgegaan in het werkbord; oude links met ?vac= openen de LinkedIn-studio. */
export default async function OnlinePage({ searchParams }: { searchParams: Promise<{ vac?: string }> }) {
  const { vac } = await searchParams;
  redirect(vac ? `/website/linkedin?vac=${encodeURIComponent(vac)}` : "/online/vacatures");
}
