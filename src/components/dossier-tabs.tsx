"use client";

import Link from "next/link";
import { mapTabVariants } from "@/components/ui/button";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * De "mappen" van een dossier: tabbladen die er als tabs van een hangmap uitzien.
 * Twee smaken met exact dezelfde look:
 *  - `DossierTabs` — elk mapje is een eigen route (klant-, plaatsing-, medewerker-
 *    en vacaturehub-dossier). Deelbare link, terugknop werkt.
 *  - `FolderTabBar` + `FolderTab` — dezelfde mapjes, maar als knoppen; voor lijsten
 *    die client-side filteren (zie de vacaturelijst).
 */

export type DossierTab = {
  /** Pad-segment onder `base`; leeg = het eerste mapje (de basisroute zelf). */
  seg: string;
  label: string;
  /** Een al gerenderd icoon (`<Users className="h-4 w-4" />`), zodat een
   *  server-component het gewoon kan meegeven. Kleurt mee met het tabblad. */
  icon: React.ReactNode;
  /** Getal op het mapje — laat weg (of 0) om het te verbergen. */
  count?: number;
};

/** De rij waar de mapjes op staan (met de lijn waar ze overheen vallen). */
export function FolderTabBar({
  label = "Mapjes",
  children,
}: {
  label?: string;
  children: React.ReactNode;
}) {
  return (
    <nav
      aria-label={label}
      className="q4s-mobile-tabs flex items-end gap-1 overflow-x-auto overflow-y-hidden"
    >
      {children}
    </nav>
  );
}

/** De inhoud van één mapje: icoon, tekst en eventueel een aantal. */
function TabInner({
  icon,
  label,
  count,
  active,
}: {
  icon: React.ReactNode;
  label: string;
  count?: number;
  active: boolean;
}) {
  return (
    <>
      <span className={active ? "text-ink-900" : "text-ink-400"}>{icon}</span>
      {label}
      {count ? (
        <span
          className={cn(
            "rounded-full bg-ink-100 px-1.5 text-[11px] font-semibold tabular-nums",
            active ? "text-ink-900" : "text-ink-500",
          )}
        >
          {count}
        </span>
      ) : null}
    </>
  );
}

/** Eén mapje als knop — voor filters die niet in de URL staan. */
export function FolderTab({
  icon,
  label,
  count,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "true" : undefined}
      className={mapTabVariants(active)}
    >
      <TabInner icon={icon} label={label} count={count} active={active} />
    </button>
  );
}

export function DossierTabs({
  base,
  tabs,
  label = "Dossier",
}: {
  base: string;
  tabs: DossierTab[];
  label?: string;
}) {
  const pathname = usePathname();

  const current = tabs.find((t) => t.seg ? pathname.startsWith(`${base}/${t.seg}`) : pathname === base);
  return (
    <>
    <details key={pathname} className="md:hidden">
      <summary className="cursor-pointer py-3 text-sm font-semibold">{label} · {current?.label ?? "Onderdelen"}</summary>
      {tabs.map((t) => (
        <Link key={t.seg} href={t.seg ? `${base}/${t.seg}` : base} aria-current={current === t ? "page" : undefined}
          className="flex min-h-11 items-center gap-2 border-t border-ink-100 text-sm aria-[current=page]:font-bold">
          {t.icon} {t.label} {t.count != null && `(${t.count})`}
        </Link>
      ))}
    </details>
    <div className="hidden md:contents">
    <FolderTabBar label={label}>
      {tabs.map((t) => {
        const href = t.seg ? `${base}/${t.seg}` : base;
        const active = t.seg ? pathname.startsWith(href) : pathname === base;
        return (
          <Link
            key={t.seg || "_root"}
            href={href}
            aria-current={active ? "page" : undefined}
            className={mapTabVariants(active)}
          >
            <TabInner icon={t.icon} label={t.label} count={t.count} active={active} />
          </Link>
        );
      })}
    </FolderTabBar>
    </div>
    </>
  );
}
