import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { getNotifications } from "@/lib/notifications";
import { opPrioriteit, type Prioriteit, type Urgentie } from "@/lib/meldingen-prio";
import { currentUser } from "@/lib/session";
import { canAccessPath } from "@/components/nav";
import { AppIcon } from "@/components/ui/app-icon";
import { cn } from "@/lib/utils";

export const metadata = { title: "Meldingen" };
export const dynamic = "force-dynamic";

const SECTIE: Record<Urgentie, { titel: string; uitleg: string; stip: string }> = {
  nu: { titel: "Nu oppakken", uitleg: "Te laat: hier loopt geld, een klant of een certificaat risico.", stip: "bg-red-500" },
  vandaag: { titel: "Vandaag", uitleg: "Moet vandaag gebeuren.", stip: "bg-amber-500" },
  binnenkort: { titel: "Binnenkort", uitleg: "Staat gepland, nog geen haast.", stip: "bg-ink-300" },
};

function telling(p: Prioriteit): string {
  const d: string[] = [];
  if (p.late) d.push(`${p.late} te laat`);
  if (p.today) d.push(`${p.today} vandaag`);
  if (p.future) d.push(`${p.future} later`);
  return d.join(" · ");
}

function Rij({ p }: { p: Prioriteit }) {
  return (
    <li>
      <Link
        href={p.href}
        className="group flex items-center gap-4 rounded-lg px-3 py-3 transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-200 sm:px-4"
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-ink-100 bg-white shadow-[0_2px_8px_rgb(16_24_40/0.06)]">
          <AppIcon name={p.icoon} size={26} animate />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold text-ink-900">{p.label}</span>
          <span className="block truncate text-[12.5px] text-ink-500">{p.uitleg}</span>
        </span>
        <span
          className={cn(
            "hidden shrink-0 rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums sm:inline",
            p.late ? "bg-red-50 text-red-700" : p.today ? "bg-amber-50 text-amber-700" : "bg-ink-100 text-ink-600",
          )}
        >
          {telling(p)}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-brand-700 opacity-80 transition-opacity group-hover:opacity-100">
          <span className="hidden md:inline">{p.actie}</span>
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </Link>
    </li>
  );
}

export default async function MeldingenPage() {
  const [data, user] = await Promise.all([getNotifications(), currentUser()]);
  // Alleen meldingen tonen die naar een plek leiden waar deze gebruiker mag komen.
  const lijst = opPrioriteit(data.groups).filter((p) => canAccessPath(p.href.split("?")[0], user));
  const top = lijst[0];
  const rest = lijst.slice(1);
  const urgent = lijst.reduce((s, p) => s + p.late + p.today, 0);

  return (
    <div className="mx-auto max-w-4xl pb-10">
      <header className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em] text-ink-900">Meldingen</h1>
          <p className="mt-1 text-[14px] text-ink-500">Op volgorde van belang. Bovenaan staat wat je als eerste oppakt.</p>
        </div>
        {lijst.length > 0 && (
          <div className="flex gap-2 text-[12.5px] font-semibold tabular-nums">
            <span className="rounded-full bg-red-50 px-3 py-1 text-red-700">{data.totalLate} te laat</span>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-700">{data.totalToday} vandaag</span>
          </div>
        )}
      </header>

      {!top ? (
        <div className="icons-play mt-10 flex flex-col items-center gap-3 rounded-xl border border-ink-200 bg-white px-6 py-16 text-center">
          <AppIcon name="audit" size={64} animate />
          <p className="text-[16px] font-semibold text-ink-900">Niets openstaand</p>
          <p className="text-[13.5px] text-ink-500">Je bent helemaal bij. Nieuwe meldingen verschijnen hier vanzelf.</p>
        </div>
      ) : (
        <>
          {/* Begin hier: de hoogste prioriteit, groot en met één knop. */}
          <Link
            href={top.href}
            className="group icons-play relative mt-6 flex flex-col gap-5 overflow-hidden rounded-xl border border-brand-200 bg-white p-5 transition-shadow hover:shadow-[0_12px_32px_rgb(255_95_70/0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-200 sm:flex-row sm:items-center sm:p-6"
          >
            <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-brand-600" />
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-ink-100 bg-white shadow-[0_6px_18px_rgb(16_24_40/0.08)]">
              <AppIcon name={top.icoon} size={40} animate />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-brand-700">
                <span className={cn("h-2 w-2 rounded-full", SECTIE[top.urgentie].stip)} />
                Begin hier
              </span>
              <span className="mt-1 block text-[19px] font-semibold tracking-[-0.01em] text-ink-900">{top.label}</span>
              <span className="mt-0.5 block text-[13.5px] text-ink-500">
                {top.uitleg} <span className="font-semibold text-ink-700">· {telling(top)}</span>
              </span>
            </span>
            <span className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md bg-brand-600 px-4 text-[14px] font-semibold text-white transition-colors group-hover:bg-brand-700">
              {top.actie} <ArrowRight className="h-4 w-4" />
            </span>
          </Link>

          {(["nu", "vandaag", "binnenkort"] as const).map((u) => {
            const items = rest.filter((p) => p.urgentie === u);
            if (items.length === 0) return null;
            return (
              <section key={u} className="mt-8">
                <div className="mb-2 flex items-baseline gap-2 px-1">
                  <span className={cn("h-2 w-2 shrink-0 translate-y-[-1px] rounded-full", SECTIE[u].stip)} />
                  <h2 className="text-[14px] font-semibold text-ink-900">{SECTIE[u].titel}</h2>
                  <span className="truncate text-[12.5px] text-ink-400">{SECTIE[u].uitleg}</span>
                </div>
                <ul className="divide-y divide-ink-100 rounded-xl border border-ink-200 bg-white p-1">
                  {items.map((p) => (
                    <Rij key={p.key} p={p} />
                  ))}
                </ul>
              </section>
            );
          })}

          {urgent === 0 && (
            <p className="mt-8 flex items-center justify-center gap-2 text-[13px] text-ink-500">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Niets te laat en niets voor vandaag.
            </p>
          )}
        </>
      )}
    </div>
  );
}
