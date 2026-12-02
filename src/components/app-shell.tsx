"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, LogOut, ChevronRight, ChevronsUpDown, LayoutGrid, Check, Sparkles, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  hubForPath,
  itemIsActive,
  visibleItems,
  accessibleHubs,
  canAccessPath,
  type NavHub,
  type NavItem,
  type UserAccess,
} from "./nav";
import { ConnectionStatus } from "./connection-status";
import { NotificationCenter } from "./notification-center";
import { AskAi, ASK_AI_EVENT } from "./ask-ai";
import { Avatar } from "./ui/avatar";
import { AppIcon, type AppIconName } from "./ui/app-icon";
import { buttonVariants } from "./ui/button";
import type { Notifications } from "@/lib/notifications";
import { logout } from "@/app/login/actions";

// ---------------------------------------------------------------------------
// App-schil (v2): een grijze werkbank met links een zijbalk die ÓP die
// werkbank staat (geen eigen vlak, geen rand) en rechts de inhoud in een wit
// paneel dat op de werkbank zweeft. Bovenin de zijbalk de werkplek-wisselaar
// met daaronder één primaire "+ Nieuw"-knop; daaronder het menu van die
// werkplek en onderaan wie er is ingelogd. Het paneel heeft een dunne bovenbalk
// (broodkruimel + verbinding + AI-hulp + meldingen). Zo zie je altijd waar je
// bent en kom je met één klik in een andere werkplek.
// ---------------------------------------------------------------------------

/** Sectiekopje in de zijbalk: kleine kapitalen, zoals in de mockup. */
const SECTIE = "px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-400";
const ITEM = "flex h-[34px] items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors duration-100";
/** Actief menu-item: licht merkvlak, merkkleur-tekst, merkkleur-icoon. */
const ITEM_AAN = "bg-brand-50 font-semibold text-brand-700";
const ITEM_UIT = "font-medium text-ink-600 hover:bg-ink-200/50 hover:text-ink-900";

/** Sluit een uitklapmenu bij een klik erbuiten of op Escape. */
function useSluitBuiten(open: boolean, sluit: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const weg = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) sluit();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") sluit();
    };
    document.addEventListener("mousedown", weg);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", weg);
      document.removeEventListener("keydown", esc);
    };
  }, [open, sluit]);
  return ref;
}

/** Het actieve menu-item: de meest specifieke match; een verborgen scherm laat het item erboven oplichten. */
function actiefItem(pathname: string, hub: NavHub): NavItem | null {
  const best = hub.items
    .filter((it) => itemIsActive(pathname, it))
    .reduce<NavItem | null>((b, it) => (b && b.href.length >= it.href.length ? b : it), null);
  let idx = best ? hub.items.indexOf(best) : -1;
  while (idx >= 0 && hub.items[idx].hidden) idx--;
  return idx >= 0 ? hub.items[idx] : null;
}

function HubNav({
  hub,
  onNavigate,
  badges,
  access,
}: {
  hub: NavHub;
  onNavigate?: () => void;
  badges?: Record<string, number>;
  access?: UserAccess | null;
}) {
  const pathname = usePathname();
  const actief = actiefItem(pathname, hub);

  // Opeenvolgende items met dezelfde sectie vormen één groep; verborgen items en
  // items zonder toegang vallen vóór het groeperen weg (geen leeg kopje).
  const groups: { section?: string; items: NavItem[] }[] = [];
  for (const item of visibleItems(hub, access).filter((it) => !it.hidden)) {
    const last = groups[groups.length - 1];
    if (last && last.section === item.section) last.items.push(item);
    else groups.push({ section: item.section, items: [item] });
  }

  return (
    <div className="space-y-3.5">
      {groups.map((group, gi) => (
        <div key={gi}>
          {group.section && <div className={SECTIE}>{group.section}</div>}
          <div className="space-y-px">
            {group.items.map((item) => {
              const active = item.href === actief?.href;
              const Icon = item.icon;
              const count = item.badge ? (badges?.[item.badge] ?? 0) : 0;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(ITEM, active ? ITEM_AAN : ITEM_UIT)}
                >
                  <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-brand-600" : "text-ink-400")} />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {count > 0 && (
                    <span className="rounded-sm bg-white px-1.5 text-[11px] font-semibold tabular-nums text-ink-600 ring-1 ring-ink-200">
                      {count}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Op het startscherm: alle werkplekken als menu. */
function HubLijst({ hubs, onNavigate }: { hubs: NavHub[]; onNavigate?: () => void }) {
  return (
    <div>
      <div className={SECTIE}>Werkplekken</div>
      <div className="space-y-px">
        {hubs.map((h) => {
          const Icon = h.icon;
          return (
            <Link key={h.href} href={h.start ?? h.href} onClick={onNavigate} className={cn(ITEM, ITEM_UIT)}>
              <Icon className="h-[18px] w-[18px] shrink-0 text-ink-400" />
              <span className="min-w-0 flex-1 truncate">{h.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/** Werkplek-wisselaar bovenin de zijbalk: huidige werkplek, klik = alle werkplekken. */
function WerkplekKiezer({ hub, hubs, onNavigate }: { hub: NavHub | null; hubs: NavHub[]; onNavigate?: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useSluitBuiten(open, () => setOpen(false));
  const sluit = () => {
    setOpen(false);
    onNavigate?.();
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-md border border-ink-200 bg-white px-2.5 py-1.5 text-left transition-colors hover:border-ink-300"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo/cv/q4s-logo.png" alt="Q4S Project Partners" width={900} height={652} className="h-7 w-auto shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold leading-tight text-ink-900">{hub?.label ?? "Werkplekken"}</span>
          <span className="block truncate text-[11.5px] leading-tight text-ink-400">wissel van werkplek</span>
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-ink-400" />
      </button>
      {open && (
        <div
          role="menu"
          className="animate-dialog-in absolute inset-x-0 top-full z-50 mt-1 max-h-[70vh] overflow-y-auto rounded-xl border border-ink-200 bg-white p-1 shadow-[0_12px_32px_rgb(16_24_40/0.14)]"
        >
          <Link href="/" role="menuitem" onClick={sluit} className={cn(ITEM, ITEM_UIT)}>
            <LayoutGrid className="h-[18px] w-[18px] text-ink-400" /> Alle apps
          </Link>
          <div className="my-1 h-px bg-ink-100" />
          {hubs.map((h) => {
            const aan = h.href === hub?.href;
            return (
              <Link
                key={h.href}
                href={h.start ?? h.href}
                role="menuitem"
                onClick={sluit}
                aria-current={aan ? "page" : undefined}
                className={cn(
                  "group flex items-center gap-2.5 rounded-md px-2 py-1 text-[13px] transition-colors duration-100",
                  aan ? ITEM_AAN : ITEM_UIT,
                )}
              >
                <AppIcon name={h.illustration} size={40} animate />
                <span className="min-w-0 flex-1 truncate">{h.label}</span>
                {aan && <Check className="h-4 w-4 shrink-0 text-brand-600" />}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * De bestaande "nieuw"-routes op één plek. Bewust alleen routes die al bestaan:
 * de knop is een snelkoppeling, geen nieuwe functie. Wat een gebruiker niet mag
 * openen, staat er ook niet in (dezelfde `canAccessPath` als de route-guard).
 */
const NIEUW_ITEMS: { href: string; label: string; ico: AppIconName }[] = [
  { href: "/kandidaten/nieuw", label: "Kandidaat", ico: "user" },
  { href: "/plaatsingen/nieuw", label: "Plaatsing", ico: "team" },
  { href: "/contracten/nieuw", label: "Contract", ico: "contract" },
  { href: "/facturatie/inkoop", label: "Inkoopfactuur uploaden", ico: "cloud" },
  { href: "/website/cv-inbox/importeren", label: "CV inlezen", ico: "cv" },
  { href: "/klanten/nieuw", label: "Klant", ico: "building" },
];

function NieuwKnop({ access, onNavigate }: { access: UserAccess | null; onNavigate?: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useSluitBuiten(open, () => setOpen(false));
  const items = NIEUW_ITEMS.filter((it) => canAccessPath(it.href, access));
  if (items.length === 0) return null;
  const sluit = () => {
    setOpen(false);
    onNavigate?.();
  };

  return (
    <div ref={ref} className="relative mt-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={buttonVariants({ className: "w-full" })}
      >
        <Plus className="h-4 w-4" /> Nieuw
      </button>
      {open && (
        <div
          role="menu"
          className="animate-dialog-in absolute inset-x-0 top-full z-50 mt-1 rounded-xl border border-ink-200 bg-white p-1 shadow-[0_12px_32px_rgb(16_24_40/0.14)]"
        >
          {items.map((it) => (
            <Link
              key={it.href}
              href={it.href}
              role="menuitem"
              onClick={sluit}
              className="group flex items-center gap-2.5 rounded-md p-1.5 text-[13px] font-medium text-ink-700 transition-colors hover:bg-canvas"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-ink-100 bg-white">
                <AppIcon name={it.ico} size={22} animate />
              </span>
              <span className="min-w-0 flex-1 truncate">{it.label}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Zijbalk({
  hub,
  hubs,
  badges,
  access,
  user,
  onNavigate,
}: {
  hub: NavHub | null;
  hubs: NavHub[];
  badges?: Record<string, number>;
  access: UserAccess | null;
  user?: { name: string; role: string } | null;
  onNavigate?: () => void;
}) {
  return (
    <>
      {/* Buiten de scrollende <nav>, zodat de uitklapmenu's niet afgeknipt worden. */}
      <div className="shrink-0 px-3 pt-3.5">
        <div className={SECTIE}>Werkplek</div>
        <WerkplekKiezer hub={hub} hubs={hubs} onNavigate={onNavigate} />
        <NieuwKnop access={access} onNavigate={onNavigate} />
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-2 pt-3.5">
        {hub ? (
          <HubNav hub={hub} badges={badges} access={access} onNavigate={onNavigate} />
        ) : (
          <HubLijst hubs={hubs} onNavigate={onNavigate} />
        )}
      </nav>
      {user && (
        <div className="flex items-center gap-2.5 border-t border-ink-200 px-3 py-2.5">
          <Avatar name={user.name} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-ink-900">{user.name}</p>
            <p className="truncate text-[11px] text-ink-400">{user.role === "ADMIN" ? "Beheerder" : "Gebruiker"}</p>
          </div>
          <form action={logout}>
            <button
              type="submit"
              title="Uitloggen"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-ink-200/60 hover:text-ink-900"
            >
              <LogOut className="h-4 w-4" />
              <span className="sr-only">Uitloggen</span>
            </button>
          </form>
        </div>
      )}
    </>
  );
}

export function AppShell({
  children,
  badges,
  notifications,
  user,
}: {
  children: React.ReactNode;
  badges?: Record<string, number>;
  notifications?: Notifications;
  user?: { name: string; role: string; allowedHubs?: string[]; allowedPages?: string[] } | null;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const access: UserAccess | null = user
    ? { role: user.role, allowedHubs: user.allowedHubs ?? [], allowedPages: user.allowedPages ?? [] }
    : null;
  const hubs = accessibleHubs(access);
  const rawHub = hubForPath(pathname);
  // Geen toegang tot deze hub → geen menu (de server-guard stuurt toch al weg).
  const hub = rawHub && (access === null || hubs.some((h) => h.href === rawHub.href)) ? rawHub : null;
  const pagina = hub ? actiefItem(pathname, hub) : null;
  const hubStart = hub ? (hub.start ?? hub.href) : "/";

  return (
    <div className="q4s-werkbank min-h-screen bg-canvas">
      {/* Zijbalk (desktop) — staat ÓP de grijze werkbank: geen eigen vlak, geen rand. */}
      <aside className="no-print hidden min-[900px]:fixed min-[900px]:inset-y-0 min-[900px]:left-0 min-[900px]:z-30 min-[900px]:flex min-[900px]:w-[248px] min-[900px]:flex-col">
        <Zijbalk hub={hub} hubs={hubs} badges={badges} access={access} user={user} />
      </aside>

      {/* Zijbalk (mobiel, als lade) — dezelfde inhoud */}
      {open && (
        <div className="no-print fixed inset-0 z-40 min-[900px]:hidden">
          <div className="animate-overlay-in absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-canvas shadow-[0_0_50px_rgb(16_24_40/0.18)]">
            <Zijbalk hub={hub} hubs={hubs} badges={badges} access={access} user={user} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className="q4s-paneel-wrap min-[900px]:pl-[248px]">
        {/* 10px marge rondom het paneel; op een telefoon loopt het paneel door tot de rand. */}
        <div className="q4s-paneel-wrap min-[900px]:py-2.5 min-[900px]:pr-2.5">
          <div className="q4s-paneel min-h-screen bg-white min-[900px]:min-h-[calc(100vh-20px)] min-[900px]:rounded-xl min-[900px]:border min-[900px]:border-ink-200">
            {/* Bovenbalk: waar je bent (werkplek › pagina) + status en meldingen */}
            <header className="no-print sticky top-0 z-20 flex h-12 items-center gap-2 border-b border-ink-100 bg-white/95 px-3 backdrop-blur sm:px-5 min-[900px]:rounded-t-xl">
              <button
                type="button"
                aria-label={open ? "Menu sluiten" : "Menu openen"}
                onClick={() => setOpen((o) => !o)}
                className="rounded-md p-1.5 text-ink-600 transition-colors hover:bg-ink-100 min-[900px]:hidden"
              >
                {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
              <nav aria-label="Broodkruimel" className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px]">
                {hub ? (
                  <>
                    <Link href={hubStart} className="truncate text-ink-400 transition-colors hover:text-ink-900">
                      {hub.label}
                    </Link>
                    {pagina && pagina.href !== hubStart && (
                      <>
                        <ChevronRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-ink-300" />
                        <span className="truncate font-semibold text-ink-900">{pagina.label}</span>
                      </>
                    )}
                  </>
                ) : (
                  <span className="font-semibold text-ink-900">Alle apps</span>
                )}
              </nav>
              {/* Rechtsboven één knoppengroep: verbinding · AI-hulp · meldingen. */}
              <div className="ml-auto flex h-8 shrink-0 items-stretch divide-x divide-ink-200 rounded-md border border-ink-200 bg-white">
                <ConnectionStatus />
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new Event(ASK_AI_EVENT))}
                  title="AI-hulp: stel een vraag over het dashboard"
                  className="inline-flex items-center gap-1.5 px-2.5 text-[12px] font-medium text-ink-600 transition-colors hover:bg-brand-50 hover:text-brand-700"
                >
                  <Sparkles className="h-4 w-4" />
                  <span className="hidden sm:inline">AI-hulp</span>
                </button>
                {notifications && <NotificationCenter data={notifications} />}
              </div>
            </header>

            <main className="w-full px-4 py-6 sm:px-6 lg:px-8">{children}</main>
          </div>
        </div>
      </div>

      {/* Globale AI-assistent (rechtsonder), op elke pagina */}
      <AskAi />
    </div>
  );
}
