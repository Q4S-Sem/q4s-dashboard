export function Gegevens({ velden }: { velden: Record<string, string | undefined | null> }) {
  return <dl className="grid gap-5 rounded-lg border border-ink-200 p-5 sm:grid-cols-2">
    {Object.entries(velden).map(([naam, waarde]) => <div key={naam} className="min-w-0">
      <dt className="text-xs font-medium text-ink-600">{naam}</dt>
      <dd className="mt-1 whitespace-pre-line text-sm [overflow-wrap:anywhere]">{waarde || "Niet ingevuld"}</dd>
    </div>)}
  </dl>;
}
