import Link from "next/link";
import { ChevronRight, ClipboardCheck, Kanban, Users } from "lucide-react";
import { db } from "@/lib/db";
import { herkomst } from "@/lib/eu-herkomst";
import { SPOOR, type Spoor } from "@/lib/spoor";
import { cn } from "@/lib/utils";

export type WervingStap = "beoordelen" | "pool" | "pipeline";

/**
 * De werving als één doorlopende flow: 1. Beoordelen → 2. Talentpool →
 * 3. Pipeline. Staat bovenaan de talentpool en de pipeline, zodat je altijd
 * ziet waar je bent en hoeveel er per stap wacht. Tellingen = die van de
 * pagina's zelf (buiten de EU telt niet mee).
 *
 * De hele stand van de werving — inclusief wat er deze week binnenkwam en wat
 * er geplaatst is — staat op Recruitment → Overzicht (/recruitment).
 */
export async function WervingFlow({ spoor, actief }: { spoor: Spoor; actief: WervingStap }) {
  const sp = SPOOR[spoor];
  const kandidaten = await db.candidate.findMany({
    where: { spoor },
    select: { id: true, rating: true, location: true, phone: true },
  });
  const eu = kandidaten.filter((c) => herkomst(c) !== "BUITEN_EU");
  const inPipeline = await db.deal.count({ where: { status: "OPEN", candidateId: { in: kandidaten.map((c) => c.id) } } });

  const stappen: { key: WervingStap; label: string; hint: string; n: number; href: string; icon: React.ReactNode; kleur: string; balk: string }[] = [
    { key: "beoordelen", label: "1. Beoordelen", hint: "wacht op een oordeel", n: eu.filter((c) => c.rating === "ONBEKEND").length, href: sp.basis, icon: <ClipboardCheck />, kleur: "bg-amber-50 text-amber-600", balk: "bg-amber-500" },
    { key: "pool", label: "2. Talentpool", hint: "alle kandidaten (EU)", n: eu.length, href: sp.alle, icon: <Users />, kleur: "bg-ink-100 text-ink-600", balk: "bg-ink-700" },
    { key: "pipeline", label: "3. Pipeline", hint: "lead → geplaatst", n: inPipeline, href: sp.pipeline, icon: <Kanban />, kleur: "bg-violet-50 text-violet-600", balk: "bg-violet-500" },
  ];

  return (
    <nav
      aria-label={`${sp.label}: stappen`}
      className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-ink-200 bg-ink-200 sm:grid-cols-3"
    >
      {stappen.map((s, i) => {
        const aan = s.key === actief;
        return (
          <Link
            key={s.key}
            href={s.href}
            aria-current={aan ? "page" : undefined}
            className="group relative flex min-w-0 flex-col gap-1 bg-white px-4 py-3 transition-colors hover:bg-ink-50"
          >
            {aan && <span aria-hidden className={cn("absolute inset-x-0 bottom-0 h-0.5", s.balk)} />}
            <span className={cn("flex items-center gap-2 text-[13px] font-medium", aan ? "text-ink-900" : "text-ink-600 group-hover:text-ink-900")}>
              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md [&_svg]:h-3.5 [&_svg]:w-3.5", s.kleur)}>{s.icon}</span>
              <span className="truncate">{s.label}</span>
              {i < stappen.length - 1 && <ChevronRight aria-hidden className="ml-auto hidden h-3.5 w-3.5 shrink-0 text-ink-300 sm:block" />}
            </span>
            <span className={cn("text-xl leading-none font-semibold tabular-nums", s.n > 0 ? "text-ink-900" : "text-ink-300")}>{s.n}</span>
            <span className="truncate text-[11px] text-ink-400">{s.hint}</span>
          </Link>
        );
      })}
    </nav>
  );
}
