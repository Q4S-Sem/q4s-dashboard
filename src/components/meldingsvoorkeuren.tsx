"use client";

import { useState, useSyncExternalStore } from "react";

const groepen = [
  ["Agenda en taken", ["agenda", "taken", "opvolging"]],
  ["Sollicitaties en vacatures", ["sollicitaties", "msp"]],
  ["Plaatsingen en contracten", ["plaatsing-einde", "contract-verval"]],
  ["Certificaten", ["certificeringen"]],
  ["Facturen, urenstaten en betalingen", ["facturen", "betalen", "inbox", "factuur-afwijking"]],
] as const;

function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener("q4s-meldingen", refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener("q4s-meldingen", refresh);
  };
}

export function useGedempt(id?: string) {
  const key = `q4s:meldingen:${id}`;
  const raw = useSyncExternalStore(subscribe, () => {
    try { return id ? localStorage.getItem(key) ?? "" : ""; } catch { return ""; }
  }, () => "");
  return { key, muted: new Set(raw.split(",").filter(Boolean)) };
}

export function Meldingsvoorkeuren({ id }: { id: string }) {
  const { key, muted } = useGedempt(id);
  const [error, setError] = useState(false);
  return <div className="divide-y divide-ink-100 rounded-lg border border-ink-200">
    {groepen.map(([label, keys]) => <label key={label} className="flex cursor-pointer items-center justify-between gap-3 p-4 text-sm hover:bg-ink-50">
      {label}<input type="checkbox" role="switch" className="size-5 shrink-0 accent-ink-900" checked={!keys.some(k => muted.has(k))}
        onChange={e => {
          const next = new Set(muted);
          for (const k of keys) { if (e.target.checked) next.delete(k); else next.add(k); }
          try {
            localStorage.setItem(key, [...next].join(","));
            window.dispatchEvent(new Event("q4s-meldingen"));
            setError(false);
          } catch { setError(true); }
        }}/>
    </label>)}
    {error && <p role="alert" className="p-4 text-red-700">Deze browser kon je voorkeur niet bewaren.</p>}
  </div>;
}
