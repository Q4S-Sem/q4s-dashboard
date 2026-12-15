import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { isGraphAppConfigured } from "@/lib/graph-mail";
import { isSnelStartConnected } from "@/lib/snelstart";
import { isAIConfigured } from "@/lib/ai";
import { db } from "@/lib/db";
import { beheerder } from "../toegang";

export const metadata = { title: "Koppelingen" };
export default async function Koppelingen() {
  await beheerder();
  const cloud = await db.companySettings.findUnique({where:{id:"default"},select:{cloudEnabled:true,cloudProvider:true}});
  const status = (ok: boolean) => ok ? "Ingesteld" : "Niet ingesteld";
  const diensten = [
    ["Microsoft 365", "Microsoft Graph", status(isGraphAppConfigured())],
    ["OneDrive / SharePoint", "Documenten en exports", cloud?.cloudEnabled ? `Ingeschakeld · ${cloud.cloudProvider}` : "Uitgeschakeld"],
    ["SnelStart", "Boekhouding", status(isSnelStartConnected())],
    ["AI", "Teksten en documenten", status(isAIConfigured())],
  ];
  return <div className="max-w-4xl space-y-5">
    <PageHeader title="Koppelingen" description="Configuratie van Q4S. Er wordt geen verbindingstest uitgevoerd."/>
    <div className="divide-y divide-ink-100 rounded-lg border border-ink-200">
      {diensten.map(([naam,doel,state]) => <div className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm" key={naam}>
        <div><b>{naam}</b><p className="text-ink-600">{doel}</p></div><span>{state}</span>
      </div>)}
    </div>
    <Link className="block text-sm underline" href="/gebruikers/api-sleutels">API-sleutels bekijken</Link>
  </div>;
}
