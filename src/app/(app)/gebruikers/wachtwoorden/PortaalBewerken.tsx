"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/field";

export function PortaalBewerken({ id, naam, link, versie }: {
  id: string; naam: string; link: string; versie: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const url = String(values.get("url") ?? "").trim();
    const password = String(values.get("password") ?? "");
    if (!password && url === link) return setError("Vul een nieuwe link of een nieuw wachtwoord in.");
    if (!url && link) return setError("Vul een geldige portaalpagina in.");
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/portaal-bewerken", {
        method:"POST", headers:{"Content-Type":"application/json"}, redirect:"error",
        body: JSON.stringify({id, updatedAt:versie, url:url !== link ? url : undefined, password:password || undefined}),
      });
      if (res.status !== 204) {
        const info = await res.json().catch(() => null);
        setError(info?.message || "Opslaan mislukt. Controleer de gegevens en probeer opnieuw.");
        return;
      }
      dialog.current?.close();
      setSaved(true);
      router.refresh();
    } catch { setError("Geen bevestiging ontvangen. Ververs de pagina en controleer de wijziging."); }
    finally { setBusy(false); }
  }

  return <div className="text-center">
    <button type="button" aria-label={`Bewerk ${naam}`} className={buttonVariants({variant:"outline"})} onClick={() => {
      setSaved(false); setError(""); dialog.current?.showModal();
    }}><Pencil size={14}/>Bewerken</button>
    {saved && <p role="status" className="text-xs text-emerald-700">Opgeslagen</p>}
    <dialog ref={dialog} aria-label={`${naam} bewerken`} onCancel={e => { if (busy) e.preventDefault(); }}
      onClose={e => e.currentTarget.querySelector("form")?.reset()}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-white p-5 text-left text-ink-900 shadow-xl backdrop:bg-black/30">
      <form method="post" onSubmit={save} data-no-persist data-no-guard autoComplete="off" className="space-y-4">
        <h2 className="text-lg font-semibold [overflow-wrap:anywhere]">{naam} bewerken</h2>
        <label className="block text-sm font-medium">Portaallink
          <Input name="url" inputMode="url" defaultValue={link} placeholder="https://…" maxLength={2048} className="mt-1 font-normal"/>
        </label>
        <label className="block text-sm font-medium">Nieuw wachtwoord
          <Input type="password" name="password" autoComplete="new-password" maxLength={1024} placeholder="Leeg laten om te behouden" className="mt-1 font-normal"/>
        </label>
        <p className="text-xs text-ink-600">Je wijzigt de gedeelde gegevens in Q4S, niet het wachtwoord bij het portaal zelf.</p>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" disabled={busy} className={buttonVariants({variant:"outline"})} onClick={() => dialog.current?.close()}>Annuleren</button>
          <button disabled={busy} className={buttonVariants()}>{busy ? "Opslaan…" : "Opslaan"}</button>
        </div>
      </form>
    </dialog>
  </div>;
}
