import { PortaalBewerken } from "./PortaalBewerken";
import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { TabelZoek, matchtZoek } from "@/components/ui/tabel-zoek";
import { Select } from "@/components/ui/select";
import { PORTAAL_SOORTEN, portaalLink, portaalSoort, raadPortaalSoort } from "@/lib/portaal-soort";
import { db } from "@/lib/db";
import { beheerder } from "../toegang";

export const metadata = { title: "Portaalwachtwoorden" };
export default async function Portalen({ searchParams }: { searchParams: Promise<{ q?: string; soort?: string }> }) {
  await beheerder();
  const { q, soort } = await searchParams;
  const filter = portaalSoort(soort);
  const portals = await db.portalLogin.findMany({orderBy: {name:"asc"}, select: {
    id:true, name:true, url:true, notes:true, soort:true, username:true, updatedAt:true,
  }});
  const rows = portals.map(p => ({...p, type:portaalSoort(p.soort) ?? raadPortaalSoort(p), link:portaalLink(p)}))
    .filter(p => (!filter || filter === p.type) && matchtZoek(q, p.name, p.url, p.username));
  return <div className="space-y-5">
    <PageHeader title="Portaalwachtwoorden" description="Gedeelde logins voor externe portalen. Bewerk de link of vervang het opgeslagen wachtwoord."/>
    <TabelZoek basePath="/gebruikers/wachtwoorden" q={q} placeholder="Zoek portaal of account">
      <div className="w-44"><Select aria-label="Soort" name="soort" defaultValue={filter ?? ""}><option value="">Alle soorten</option>
        {PORTAAL_SOORTEN.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
      </Select></div>
    </TabelZoek>
    <div className="overflow-hidden rounded-lg border border-ink-200">
      <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_9rem_8rem] items-center gap-2 bg-ink-50 px-4 py-3 text-center text-xs font-medium text-ink-600 md:grid">
        <span>Portaal</span><span>Gebruikersnaam</span><span>Link</span><span>Actie</span>
      </div>
      <ul className="divide-y divide-ink-100">
      {rows.map(p => <li key={p.id} className="grid grid-cols-2 items-center gap-2 p-4 text-center text-sm md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_9rem_8rem]">
        <div className="col-span-2 min-w-0 [overflow-wrap:anywhere] md:col-span-1"><b>{p.name}</b><p className="text-xs text-ink-600">{PORTAAL_SOORTEN.find(t=>t.value===p.type)?.label}</p></div>
        <span className="col-span-2 [overflow-wrap:anywhere] md:col-span-1">{p.username || "Geen gebruikersnaam"}</span>
        {/^https?:\/\//i.test(p.link) ? <a href={p.link} rel="noopener noreferrer" target="_blank" className="inline-flex items-center justify-center gap-1 underline">Open portaal <ExternalLink size={14}/></a> : <span>Geen link</span>}
        <PortaalBewerken id={p.id} naam={p.name} link={p.link} versie={p.updatedAt.toISOString()}/>
      </li>)}
      {!rows.length && <li className="p-4 text-sm">Geen portalen gevonden.</li>}
      </ul>
    </div>
  </div>;
}
