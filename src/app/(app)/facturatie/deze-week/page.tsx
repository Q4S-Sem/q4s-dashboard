import { redirect } from "next/navigation";

// ---------------------------------------------------------------------------
// "Deze week" is opgegaan in de facturatie-hub (/facturatie): dezelfde cijfers,
// maar met de vijf stappen als eigen schermen eronder. Deze route blijft
// bestaan voor oude links en bookmarks en stuurt door, mét de gekozen week.
// ---------------------------------------------------------------------------

export const dynamic = "force-dynamic";

export default async function DezeWeekPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; bron?: string }>;
}) {
  const sp = await searchParams;
  const q = new URLSearchParams();
  if (sp.week) q.set("week", sp.week);
  if (sp.bron) q.set("bron", sp.bron);
  const qs = q.toString();
  redirect(qs ? `/facturatie?${qs}` : "/facturatie");
}
