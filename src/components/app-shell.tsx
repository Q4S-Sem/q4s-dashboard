"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, LogOut, ChevronRight, ChevronsUpDown, LayoutGrid, Check, Sparkles, Plus, WifiOff } from "lucide-react";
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
import { useOnline } from "./online-status";
import { NotificationCenter } from "./notification-center";
import { AskAi, ASK_AI_EVENT } from "./ask-ai";
import { Avatar } from "./ui/avatar";
import { AppIcon, type AppIconName } from "./ui/app-icon";
import { buttonVariants } from "./ui/button";
import type { Notifications } from "@/lib/notifications";

// ---------------------------------------------------------------------------
// App-schil (v2): een grijze werkbank met links een zijbalk die ÓP die
// werkbank staat (geen eigen vlak, geen rand) en rechts de inhoud in een wit
// paneel dat op de werkbank zweeft. Bovenin de zijbalk de werkplek-wisselaar
// met daaronder één primaire "+ Nieuw"-knop; daaronder het menu van die
// werkplek en onderaan wie er is ingelogd. Het paneel heeft een dunne bovenbalk
// (broodkruimel + AI-hulp + meldingen + account). Home is de hub: geen zijbalk. Zo zie je altijd waar je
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

function NieuwKnop({ access, onNavigate, compact = false }: { access: UserAccess | null; onNavigate?: () => void; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useSluitBuiten(open, () => setOpen(false));
  const items = NIEUW_ITEMS.filter((it) => canAccessPath(it.href, access));
  if (items.length === 0) return null;
  const sluit = () => {
    setOpen(false);
    onNavigate?.();
  };

  return (
    <div ref={ref} className={compact ? "relative" : "relative mt-2"}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={buttonVariants({ size: compact ? "sm" : undefined, className: compact ? "rounded-full px-3.5" : "w-full" })}
      >
        <Plus className="h-4 w-4" /> Nieuw
      </button>
      {open && (
        <div
          role="menu"
          className={cn(
            "animate-dialog-in absolute top-full z-50 mt-1 rounded-xl border border-ink-200 bg-white p-1 shadow-[0_12px_32px_rgb(16_24_40/0.14)]",
            compact ? "right-0 w-64" : "inset-x-0",
          )}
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
  onNavigate,
}: {
  hub: NavHub | null;
  hubs: NavHub[];
  badges?: Record<string, number>;
  access: UserAccess | null;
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
    </>
  );
}

const ICONKNOP =
  "grid h-9 w-9 place-items-center rounded-full text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-200";

/** Avatar rechtsboven met online-stipje; klik = wie je bent, Alle apps en uitloggen. */
function GebruikerMenu({ user }: { user: { name: string; role: string } }) {
  const [open, setOpen] = useState(false);
  const ref = useSluitBuiten(open, () => setOpen(false));
  const online = useOnline();
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account van ${user.name}`}
        className="relative ml-1 rounded-full transition-shadow hover:ring-4 hover:ring-ink-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-200"
      >
        <Avatar name={user.name} size="sm" />
        <span
          title={online ? "Online" : "Offline: wijzigingen worden niet opgeslagen"}
          className={cn("absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white", online ? "bg-emerald-500" : "bg-red-500")}
        />
      </button>
      {open && (
        <div
          role="menu"
          className="animate-dialog-in absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-ink-200 bg-white p-1 shadow-[0_12px_32px_rgb(16_24_40/0.14)]"
        >
          <div className="flex items-center gap-3 px-2.5 py-2.5">
            <Avatar name={user.name} size="md" />
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-semibold text-ink-900">{user.name}</p>
              <p className="truncate text-[12px] text-ink-500">{user.role === "ADMIN" ? "Beheerder" : "Gebruiker"}</p>
            </div>
          </div>
          <div className="my-1 h-px bg-ink-100" />
          <Link href="/" role="menuitem" onClick={() => setOpen(false)} className={cn(ITEM, ITEM_UIT)}>
            <LayoutGrid className="h-4 w-4 text-ink-400" /> Alle apps
          </Link>
          {/* GET-route: werkt ook in het alleen-lezen v2. */}
          <a href="/api/auth/logout" role="menuitem" className={cn(ITEM, ITEM_UIT)}>
            <LogOut className="h-4 w-4 text-ink-400" /> Uitloggen
          </a>
        </div>
      )}
    </div>
  );
}

/** Rechtsboven, op elke pagina: offline-waarschuwing (alleen als nodig) · AI-hulp · meldingen · account. */
function TopActies({ notifications, user }: { notifications?: Notifications; user?: { name: string; role: string } | null }) {
  const online = useOnline();
  return (
    <div className="ml-auto flex shrink-0 items-center gap-1">
      {!online && (
        <span className="mr-1 inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-[12px] font-semibold text-red-700">
          <WifiOff className="h-3.5 w-3.5 animate-pulse" /> Offline
        </span>
      )}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event(ASK_AI_EVENT))}
        title="AI-hulp: stel een vraag over het dashboard"
        aria-label="AI-hulp"
        className={ICONKNOP}
      >
        <Sparkles className="h-[18px] w-[18px]" />
      </button>
      {notifications && <NotificationCenter data={notifications} />}
      {user && <GebruikerMenu user={user} />}
    </div>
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
  // Home = de hub met alle apps: geen zijbalk, het logo staat linksboven.
  const isHome = pathname === "/";

  return (
    <div className="q4s-werkbank min-h-screen bg-canvas">
      {/* Zijbalk (desktop) — staat ÓP de grijze werkbank: geen eigen vlak, geen rand. */}
      {!isHome && (
      <aside className="no-print hidden min-[900px]:fixed min-[900px]:inset-y-0 min-[900px]:left-0 min-[900px]:z-30 min-[900px]:flex min-[900px]:w-[248px] min-[900px]:flex-col">
        <Zijbalk hub={hub} hubs={hubs} badges={badges} access={access} />
      </aside>
      )}

      {/* Zijbalk (mobiel, als lade) — dezelfde inhoud */}
      {open && !isHome && (
        <div className="no-print fixed inset-0 z-40 min-[900px]:hidden">
          <div className="animate-overlay-in absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-canvas shadow-[0_0_50px_rgb(16_24_40/0.18)]">
            <Zijbalk hub={hub} hubs={hubs} badges={badges} access={access} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className={cn("q4s-paneel-wrap", !isHome && "min-[900px]:pl-[248px]")}>
        {/* 10px marge rondom het paneel; op een telefoon loopt het paneel door tot de rand. */}
        <div className={cn("q4s-paneel-wrap min-[900px]:py-2.5 min-[900px]:pr-2.5", isHome && "min-[900px]:pl-2.5")}>
          <div className="q4s-paneel min-h-screen bg-white min-[900px]:min-h-[calc(100vh-20px)] min-[900px]:rounded-xl min-[900px]:border min-[900px]:border-ink-200">
            {/* Bovenbalk: waar je bent (werkplek › pagina) + status en meldingen */}
            <header className={cn("no-print sticky top-0 z-20 flex h-12 items-center gap-2 border-b border-ink-100 bg-white/95 px-3 backdrop-blur sm:px-5 min-[900px]:rounded-t-xl", isHome && "h-14 border-transparent")}>
              <button
                type="button"
                aria-label={open ? "Menu sluiten" : "Menu openen"}
                onClick={() => setOpen((o) => !o)}
                className={cn("rounded-md p-1.5 text-ink-600 transition-colors hover:bg-ink-100 min-[900px]:hidden", isHome && "hidden")}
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
                  <Link href="/" className="flex items-center gap-2.5" aria-label="Q4S, alle apps">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/logo/cv/q4s-logo.png" alt="Q4S Project Partners" width={900} height={652} className="h-8 w-auto" />
                  </Link>
                )}
              </nav>
              {isHome && <NieuwKnop access={access} compact />}
              <TopActies notifications={notifications} user={user} />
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
