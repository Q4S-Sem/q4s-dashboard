import { cn } from "@/lib/utils";

// Bouwstenen van de v2-lijsten en -dossiers (zie mockups/lijst-en-dossier.html).

const KLEUREN = ["#2563eb", "#0f9f6e", "#7c3aed", "#db2777", "#0891b2", "#ea580c", "#4f46e5", "#16a34a", "#9333ea", "#0d9488"];

/** Gekleurd vierkantje met initialen; dezelfde naam krijgt altijd dezelfde kleur. */
export function Initiaal({ naam, groot, className }: { naam: string; groot?: boolean; className?: string }) {
  const woorden = naam.replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(Boolean);
  const letters = ((woorden[0]?.[0] ?? "?") + (woorden[1]?.[0] ?? woorden[0]?.[1] ?? "")).toUpperCase();
  let h = 0;
  for (const c of naam) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (
    <span
      aria-hidden
      style={{ background: KLEUREN[h % KLEUREN.length] }}
      className={cn(
        "grid shrink-0 place-items-center font-bold text-white",
        groot ? "h-11 w-11 rounded-[11px] text-base" : "h-[26px] w-[26px] rounded-[7px] text-[11px]",
        className,
      )}
    >
      {letters}
    </span>
  );
}

const PIL = {
  groen: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-700",
  grijs: "px-0 text-ink-400",
} as const;

export function Pil({ toon, children }: { toon: keyof typeof PIL; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-[12px] font-semibold", PIL[toon])}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

/** Opgeslagen weergaven als gesegmenteerde knop, met aantal per weergave. */
export function Weergaven<T extends string>({
  opties,
  actief,
  onKies,
}: {
  opties: readonly { id: T; label: string; aantal: number }[];
  actief: T;
  onKies: (id: T) => void;
}) {
  return (
    <div role="tablist" className="flex gap-0.5 rounded-[9px] bg-ink-100 p-[3px]">
      {opties.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={o.id === actief}
          onClick={() => onKies(o.id)}
          className={cn(
            "flex h-[26px] items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[12.5px] font-semibold transition-colors",
            o.id === actief ? "bg-white text-ink-900 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_0_0_1px_var(--color-ink-200)]" : "text-ink-500 hover:text-ink-900",
          )}
        >
          {o.label}
          <span className="text-[11px] font-medium text-ink-400 tabular-nums">{o.aantal}</span>
        </button>
      ))}
    </div>
  );
}

/** Eén eigenschap in een dossier-rail of snel-paneel: label links, waarde rechts. */
export function Eigenschap({ icoon, label, children }: { icoon: React.ReactNode; label: string; children: React.ReactNode }) {
  const leeg = children === null || children === undefined || children === "";
  return (
    <div className="-mx-1.5 grid min-h-8 grid-cols-[118px_minmax(0,1fr)] items-center rounded-md px-1.5 hover:bg-ink-100/60">
      <span className="flex items-center gap-2 text-[12.5px] text-ink-500 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-ink-400">
        {icoon}
        {label}
      </span>
      <span className={cn("truncate text-[13px]", leeg ? "text-ink-400" : "font-semibold text-ink-900")}>{leeg ? "—" : children}</span>
    </div>
  );
}
