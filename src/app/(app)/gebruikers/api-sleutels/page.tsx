import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { getKeyStatuses } from "@/lib/ai-keys";
import { aiProviderSummary } from "@/lib/ai";
import { beheerder } from "../toegang";
import { Gegevens } from "../Gegevens";

export const metadata = { title: "API-sleutels" };
export default async function ApiSleutelsPage() {
  await beheerder();
  const statuses = await getKeyStatuses();
  return <div className="max-w-4xl space-y-5">
    <PageHeader title="API-sleutels" description="Sleutels blijven afgeschermd. Vervangen en testen is uitgeschakeld in de proefversie."/>
    {statuses.filter(s => s.provider === "hermes").map(s => <Gegevens key={s.provider} velden={{
      Aanbieder: s.label, Status: s.configured ? "Ingesteld" : "Niet ingesteld",
      Bron: !s.configured ? "—" : s.source === "env" ? "Serverconfiguratie" : "Dashboard", Model: aiProviderSummary(),
    }}/>)}
    <Link className="block text-sm underline" href="/gebruikers/tokenverbruik">AI-verbruik bekijken</Link>
  </div>;
}
