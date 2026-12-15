"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronRight, Plus, Search, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { navTree, type UserAccess } from "@/components/nav";
import { PageHeader } from "@/components/ui/page-header";
import { buttonVariants, mapTabVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ZOEK_ICOON, ZOEK_INPUT } from "@/components/ui/tabel-zoek";
import { GebruikerForm } from "./GebruikerForm";
import { createUser, updateUser } from "./actions";

type Member = UserAccess & { id: string; name: string; email: string; jobTitle: string | null;
  phone: string | null; active: boolean; lastLoginAt: Date | null };
const tree = navTree();
const date = new Intl.DateTimeFormat("nl-NL", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Amsterdam" });

export function Team({ users, me }: { users: Member[]; me: string }) {
  const rights = usePathname() === "/gebruikers/rechten";
  const [query, search] = useState("");
  const [role, setRole] = useState("");
  const [tab, select] = useState(0);
  const [person, setPerson] = useState<Member | null>();
  const dialog = useRef<HTMLDialogElement>(null);
  function open(user?: Member) {
    setPerson(user ?? null);
    dialog.current?.showModal();
    dialog.current?.scrollTo(0, 0);
  }
  // Na opslaan stuurt de server action ons terug naar /gebruikers en komt de
  // lijst ververst binnen. Sluit het paneel dan zelf: anders blijft het met de
  // oude waarden open staan over de bijgewerkte tabel heen.
  useEffect(() => { dialog.current?.close(); }, [users]);
  const active = users.filter(u => u.active).length;
  const rows = users.filter(u => (!tab || u.active === (tab === 1)) && (!role || u.role === role) &&
    [u.name, u.email, u.jobTitle].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="space-y-5">
    <PageHeader title={rights ? "Toegangsrechten" : "Gebruikers"}
      description={rights ? "Kies een medewerker om de toegang per app en pagina te bekijken." : "Beheer wie kan inloggen en welke apps iemand mag gebruiken."}
      actions={!rights && <button className={buttonVariants()} onClick={() => open()}><Plus size={16}/>Nieuwe gebruiker</button>} />
    <div className="flex gap-4 border-b border-ink-200">
      {["Iedereen", "Actief", "Inactief"].map((label,i) => <button key={label} aria-pressed={tab === i} onClick={() => select(i)} className={mapTabVariants(tab === i)}>
        {label} <span className="rounded bg-ink-100 px-1.5 py-0.5 text-xs">{[users.length,active,users.length-active][i]}</span></button>)}
    </div>
    <div className="flex flex-wrap gap-2 text-sm">
      <label className="relative min-w-0 flex-1 sm:max-w-xs">
        <Search className={ZOEK_ICOON}/><input type="search" aria-label="Zoek gebruiker" placeholder="Zoek naam, e-mail of functie" value={query} onChange={e => search(e.target.value)} className={ZOEK_INPUT}/>
      </label>
      <div className="w-32"><Select aria-label="Rol" defaultValue={role} onValueChange={setRole}>
        <option value="">Alle rollen</option><option value="ADMIN">Beheerder</option><option value="GEBRUIKER">Gebruiker</option>
      </Select></div>
    </div>
    <div className="overflow-hidden rounded-lg border border-ink-200">
      <table className="w-full text-left text-[13px] [&_td]:px-2 [&_td]:py-3 [&_th]:px-2 [&_th]:py-2.5 [&_th]:font-medium sm:[&_td]:px-4 sm:[&_th]:px-4">
        <thead className="bg-ink-50 text-[11px] uppercase tracking-wide text-ink-600"><tr><th>Medewerker</th><th className="hidden xl:table-cell">{rights ? "Apps" : "Functie"}</th><th className="hidden md:table-cell">Rol</th><th>Status</th><th className="hidden lg:table-cell">Laatst ingelogd</th><th aria-label="Openen"/></tr></thead>
        <tbody>{rows.map(u => <tr key={u.id} onClick={() => open(u)} className="cursor-pointer border-t border-ink-100 hover:bg-ink-50">
          <td><button className="flex items-center gap-3 text-left"><span className="hidden sm:block"><Avatar name={u.name} size="md"/></span>
            <span className="[overflow-wrap:anywhere]"><b className="font-semibold">{u.name}</b><span className="block text-xs text-ink-500">{u.email}</span></span></button></td>
          <td className="hidden max-w-xs xl:table-cell">{rights ? u.role === "ADMIN" ? "Alle apps" : tree.filter(h => u.allowedHubs.includes(h.href)).map(h => h.label).join(", ") || "Alleen persoonlijk" : u.jobTitle || "—"}</td>
          <td className="hidden md:table-cell">{u.role === "ADMIN" ? "Beheerder" : "Gebruiker"}</td>
          <td><span className="inline-flex items-center gap-1.5 text-xs"><span className={`size-2 rounded-full ${u.active ? "bg-emerald-600" : "bg-ink-400"}`}/>{u.active ? "Actief" : "Inactief"}</span></td>
          <td className="hidden text-ink-600 lg:table-cell">{u.lastLoginAt ? date.format(u.lastLoginAt) : "Nog niet"}</td><td className="w-8"><ChevronRight size={16}/></td>
        </tr>)}</tbody>
      </table>
      {!rows.length && <p className="p-6 text-center text-sm text-ink-600">Geen gebruikers gevonden. Pas je zoekopdracht of filters aan.</p>}
    </div>
    <dialog ref={dialog} aria-labelledby="user-heading" onClose={() => setPerson(undefined)} className="fixed inset-y-0 mr-0 ml-auto h-dvh max-h-dvh w-full max-w-lg overflow-y-auto bg-white p-4 text-ink-900 backdrop:bg-black/30 sm:p-6">
      <div className="mb-4 flex items-center justify-between"><h2 id="user-heading" className="text-xl font-semibold">{person?.name ?? "Nieuwe gebruiker"}</h2><button aria-label="Sluiten" className="p-2" onClick={() => dialog.current?.close()}><X size={18}/></button></div>
      {person !== undefined && <GebruikerForm key={person?.id ?? "new"} user={person ?? undefined} action={person ? updateUser : createUser} isSelf={me === person?.id}
        navTree={tree} initialHubs={person?.allowedHubs ?? []} initialPages={person?.allowedPages ?? []}
        cancelHref="/gebruikers" onClose={() => dialog.current?.close()} submitLabel="Opslaan"/>}
    </dialog>
  </div>;
}
