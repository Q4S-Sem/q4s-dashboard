"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import "./mobile-forms.css";
import "./mobile-nav.css";
import "./ui/mobile-lists.css";
import { House, Users, Receipt, LogOut, ChevronDown, LayoutGrid, Sparkles, Plus, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  hubForPath,
  itemIsActive,
  visibleItems,
  accessibleHubs,
  mobieleRoutes,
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
// App-schil (v2).
//   Startscherm (geen app): één bovenbalk [Q4S] …… [+ Nieuw] [AI] [meldingen] [account].
//   Binnen een app (≥900px): ZIJBALK links op het grijze canvas — logo, app-kiezer,
//   + Nieuw, de pagina's van die app, onderaan "Alle apps" — en de inhoud in een
//   zwevend wit paneel. Onder 900px: geen zijbalk, de pagina's als tabs bovenaan.
// ---------------------------------------------------------------------------

const MENU =
  "animate-dialog-in absolute top-full z-50 mt-2 rounded-xl border border-ink-200 bg-white p-1 shadow-[0_12px_32px_rgb(16_24_40/0.14)]";
const MENU_ITEM =
  "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium text-ink-700 transition-colors hover:bg-canvas hover:text-ink-900";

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

/** Het Q4S-logo, alleen op de hub (startscherm). */
function Merk() {
  return (
    <Link href="/" aria-label="Q4S, alle apps" className="flex shrink-0 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-200">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo/cv/q4s-logo.png" alt="Q4S Project Partners" width={900} height={652} className="h-8 w-auto" />
    </Link>
  );
}

/** App-kiezer naast het merk: huidige app (icoon + naam ▾), klik = alle apps in een raster. */
function AppKiezer({ hub, hubs }: { hub: NavHub | null; hubs: NavHub[] }) {
  const [open, setOpen] = useState(false);
  const ref = useSluitBuiten(open, () => setOpen(false));
  return (
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex min-w-0 items-center gap-2 rounded-full py-1 pl-1.5 pr-2.5 text-[14px] font-semibold text-ink-900 transition-colors hover:bg-ink-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
      >
        {hub ? (
          <AppIcon name={hub.illustration} size={22} />
        ) : (
          <LayoutGrid className="h-[18px] w-[18px] text-ink-500" />
        )}
        <span className="truncate">{hub?.label ?? "Alle apps"}</span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-ink-400 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div role="menu" className={cn(MENU, "icons-play left-0 w-[min(30rem,calc(100vw-1.5rem))] p-2")}>
          <div className="grid grid-cols-3 gap-1">
            {hubs.map((h) => {
              const aan = h.href === hub?.href;
              return (
                <Link
                  key={h.href}
                  href={h.start ?? h.href}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  aria-current={aan ? "page" : undefined}
                  className={cn(
                    "group flex flex-col items-center gap-1.5 rounded-lg px-1 py-3 text-center text-[12.5px] font-medium transition-colors",
                    aan ? "bg-brand-50 text-brand-700" : "text-ink-700 hover:bg-canvas",
                  )}
                >
                  <AppIcon name={h.illustration} size={34} animate />
                  <span className="max-w-full truncate">{h.label}</span>
                </Link>
              );
            })}
          </div>
          <Link
            href="/"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="mt-1 flex items-center justify-center gap-1.5 rounded-md border-t border-ink-100 py-2 text-[12.5px] font-semibold text-brand-700 hover:bg-brand-50"
          >
            <LayoutGrid className="h-4 w-4" /> Naar het startscherm
          </Link>
        </div>
      )}
    </div>
  );
}

/** De pagina's van de huidige app als tabs; groepen (bv. "Meer", "Beheer") na een dun streepje. */
function AppTabs({ hub, badges, access }: { hub: NavHub; badges?: Record<string, number>; access: UserAccess | null }) {
  const tabs = useRef<HTMLElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    const balk = tabs.current;
    const actueel = balk?.querySelector<HTMLElement>("[aria-current]");
    if (balk && actueel) balk.scrollLeft = actueel.offsetLeft - (balk.clientWidth - actueel.offsetWidth) / 2;
  }, [pathname]);
  const actief = actiefItem(pathname, { ...hub, items: visibleItems(hub, access) });
  const items = visibleItems(hub, access).filter((it) => !it.hidden);

  return (
    <nav ref={tabs} aria-label={`Pagina's in ${hub.label}`} className="no-print relative -mb-px flex gap-0.5 overflow-x-auto px-3 [scrollbar-width:none] sm:px-5">
      {items.map((item, i) => {
        const aan = item.href === actief?.href;
        const Icon = item.icon;
        const count = item.badge ? (badges?.[item.badge] ?? 0) : 0;
        const nieuweGroep = i > 0 && item.section !== items[i - 1].section;
        return (
          <div key={item.href} className="flex shrink-0 items-center">
            {nieuweGroep && <span aria-hidden className="mx-1.5 h-4 w-px bg-ink-200" />}
            <Link
              href={item.href}
              aria-current={aan ? "page" : undefined}
              className={cn(
                "flex h-11 items-center gap-2 border-b-2 px-2.5 text-[13px] font-medium whitespace-nowrap transition-colors",
                aan ? "border-brand-600 text-ink-900" : "border-transparent text-ink-500 hover:text-ink-900",
              )}
            >
              <Icon className={cn("h-4 w-4", aan ? "text-brand-600" : "text-ink-400")} />
              {item.label}
              {count > 0 && (
                <span className="rounded-full bg-brand-50 px-1.5 text-[11px] font-semibold tabular-nums text-brand-700">{count}</span>
              )}
            </Link>
          </div>
        );
      })}
    </nav>
  );
}

/** De pagina's van de huidige app onder elkaar (zijbalk); groepen krijgen hun eigen kopje. */
function AppMenu({ hub, badges, access }: { hub: NavHub; badges?: Record<string, number>; access: UserAccess | null }) {
  const pathname = usePathname();
  const actief = actiefItem(pathname, { ...hub, items: visibleItems(hub, access) });
  const items = visibleItems(hub, access).filter((it) => !it.hidden);
  return (
    <nav aria-label={`Pagina's in ${hub.label}`} className="flex flex-col gap-0.5">
      {items.map((item, i) => {
        const aan = item.href === actief?.href;
        const Icon = item.icon;
        const count = item.badge ? (badges?.[item.badge] ?? 0) : 0;
        const kop = i === 0 ? (hub.href === "/gebruikers" ? item.section : hub.label) : item.section !== items[i - 1].section ? item.section : null;
        return (
          <div key={item.href}>
            {kop && (
              <p className="px-2.5 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-400">{kop}</p>
            )}
            <Link
              href={item.href}
              aria-current={aan ? "page" : undefined}
              className={cn(
                "flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] font-medium transition-colors",
                aan ? "bg-white text-ink-900 shadow-[0_0_0_1px_var(--color-ink-200)]" : "text-ink-600 hover:bg-ink-100 hover:text-ink-900",
              )}
            >
              <Icon className={cn("h-[17px] w-[17px] shrink-0", aan ? "text-brand-600" : "text-ink-400")} />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {count > 0 && (
                <span className="rounded-full bg-brand-50 px-1.5 text-[11px] font-semibold tabular-nums text-brand-700">{count}</span>
              )}
            </Link>
          </div>
        );
      })}
    </nav>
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

function NieuwKnop({ access, breed, mobiel }: { access: UserAccess | null; breed?: boolean; mobiel?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useSluitBuiten(open, () => setOpen(false));
  const items = NIEUW_ITEMS.filter((it) => canAccessPath(it.href, access));
  if (items.length === 0) return null;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Nieuw"
        className={mobiel ? "q4s-nieuw" : buttonVariants({ size: "sm", className: breed ? "w-full" : "rounded-full px-3 sm:px-3.5" })}
      >
        <Plus className="h-4 w-4" /> <span className={breed || mobiel ? undefined : "hidden sm:inline"}>Nieuw</span>
      </button>
      {open && (
        <div role="menu" className={cn(MENU, mobiel ? "q4s-nieuw-menu" : breed ? "left-0 w-64" : "right-0 w-64")}>
          {items.map((it) => (
            <Link key={it.href} href={it.href} role="menuitem" onClick={() => setOpen(false)} className={cn(MENU_ITEM, "group p-1.5")}>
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
        <div role="menu" className={cn(MENU, "right-0 w-64")}>
          <div className="flex items-center gap-3 px-2.5 py-2.5">
            <Avatar name={user.name} size="md" />
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-semibold text-ink-900">{user.name}</p>
              <p className="truncate text-[12px] text-ink-500">{user.role === "ADMIN" ? "Beheerder" : "Gebruiker"}</p>
            </div>
          </div>
          <div className="my-1 h-px bg-ink-100" />
          <Link href="/" role="menuitem" onClick={() => setOpen(false)} className={MENU_ITEM}>
            <LayoutGrid className="h-4 w-4 text-ink-400" /> Alle apps
          </Link>
          <Link href="/gebruikers/profiel" role="menuitem" onClick={() => setOpen(false)} className={MENU_ITEM}>
            <Avatar name={user.name} size="sm" /> Mijn profiel
          </Link>
          {/* GET-route: werkt ook in het alleen-lezen v2. */}
          <a href="/api/auth/logout" role="menuitem" className={MENU_ITEM}>
            <LogOut className="h-4 w-4 text-ink-400" /> Uitloggen
          </a>
        </div>
      )}
    </div>
  );
}

/** Rechtsboven, op elke pagina: offline-waarschuwing (alleen als nodig) · AI-hulp · meldingen · account. */
function TopActies({ notifications, user }: { notifications?: Notifications; user?: { id?: string; name: string; role: string } | null }) {
  const online = useOnline();
  return (
    <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
      {!online && (
        <span className="mr-1 inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-[12px] font-semibold text-red-700">
          <WifiOff className="h-3.5 w-3.5 animate-pulse" /> <span className="hidden sm:inline">Offline</span>
        </span>
      )}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event(ASK_AI_EVENT))}
        title="Q4S Assistent openen"
        aria-label="AI-hulp"
        className={ICONKNOP}
      >
        <Sparkles className="h-[18px] w-[18px]" />
      </button>
      {notifications && <NotificationCenter data={notifications} userId={user?.id} />}
      {user && <GebruikerMenu user={user} />}
    </div>
  );
}

function TelefoonBalk({ access }: { access: UserAccess | null }) {
  const pad = usePathname();
  const { home, personeel, facturatie } = mobieleRoutes(access);
  function link(href: string | null, naam: string, Icon: typeof House, actief: boolean) {
    return href && <Link href={href} aria-current={actief ? "location" : undefined}>
      <Icon aria-hidden size={21} strokeWidth={actief ? 2.4 : 1.8} />{naam}
    </Link>;
  }
  return (
    <nav className="no-print q4s-telefoon" aria-label="Hoofdnavigatie">
      {link(home, "Home", House, pad.startsWith("/dashboard"))}
      {link(personeel, "Personeel", Users, /^\/(plaatsingen|werknemers|medewerkers)(\/|$)/.test(pad))}
      <NieuwKnop key={pad} access={access} mobiel />
      {link(facturatie, "Facturatie", Receipt, pad.startsWith("/facturatie"))}
      {link("/", "Alle apps", LayoutGrid, pad === "/")}
    </nav>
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
  user?: { id?: string; name: string; role: string; allowedHubs?: string[]; allowedPages?: string[] } | null;
}) {
  const pathname = usePathname();
  const access: UserAccess | null = user
    ? { role: user.role, allowedHubs: user.allowedHubs ?? [], allowedPages: user.allowedPages ?? [] }
    : null;
  const hubs = accessibleHubs(access);
  const rawHub = hubForPath(pathname);
  // Geen toegang tot deze hub → geen tabs (de server-guard stuurt toch al weg).
  const hub = rawHub && (access === null || hubs.some((h) => h.href === rawHub.href)) ? rawHub : null;

  if (hub) {
    const actief = actiefItem(pathname, { ...hub, items: visibleItems(hub, access) });
    return (
      <div className="q4s-werkbank min-h-screen bg-canvas min-[900px]:grid min-[900px]:grid-cols-[236px_minmax(0,1fr)]">
        {/* Zijbalk op het canvas: alleen de pagina's van deze app. */}
        {/* z-40: het app-raster van de kiezer valt over het witte paneel heen, niet erachter. */}
        <aside className="no-print sticky top-0 z-40 hidden h-screen flex-col gap-1 px-2.5 py-2.5 min-[900px]:flex">
          {/* In een app: geen logo, linksboven direct de app-kiezer. */}
          <AppKiezer hub={hub} hubs={hubs} />
          <div className="mt-2">
            {hub.href !== "/gebruikers" && <NieuwKnop access={access} breed />}
          </div>
          <div className="mt-1 min-h-0 flex-1 overflow-y-auto">
            <AppMenu hub={hub} badges={badges} access={access} />
          </div>
          <Link href="/" className="flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[12.5px] font-medium text-ink-500 hover:bg-ink-100 hover:text-ink-900">
            <LayoutGrid className="h-4 w-4" /> Alle apps
          </Link>
        </aside>

        {/* ≥900px: het paneel staat vast en scrolt zelf, zodat de rand en de kop niet meebewegen (eigenaar). */}
        <div className="q4s-paneel-wrap min-w-0 min-[900px]:h-screen min-[900px]:py-2.5 min-[900px]:pr-2.5">
          <div data-scroll-paneel className="q4s-paneel min-h-screen bg-white min-[900px]:h-full min-[900px]:min-h-0 min-[900px]:overflow-y-auto min-[900px]:rounded-xl min-[900px]:border min-[900px]:border-ink-200">
            <header className="no-print sticky top-0 z-30 flex h-12 items-center gap-2 border-b border-ink-100 bg-white px-3 sm:gap-3 sm:px-5 min-[900px]:rounded-t-xl">
              <div className="min-w-0 min-[900px]:hidden">
                <AppKiezer hub={hub} hubs={hubs} />
              </div>
              <p className="hidden min-w-0 truncate text-[13px] text-ink-500 min-[900px]:block">
                {hub.label}
                {actief && (
                  <>
                    {" "}
                    <span className="text-ink-300">›</span> <span className="font-semibold text-ink-900">{actief.label}</span>
                  </>
                )}
              </p>
              <div className="ml-auto flex items-center gap-1 sm:gap-2">

                <TopActies notifications={notifications} user={user} />
              </div>
            </header>
            <div className="no-print border-b border-ink-100 min-[900px]:hidden">
              <AppTabs hub={hub} badges={badges} access={access} />
            </div>
            <main className="w-full px-4 py-6 sm:px-6 lg:px-8">{children}</main>
          </div>
        </div>

        <TelefoonBalk access={access} />
        <AskAi key={user?.id} />
      </div>
    );
  }

  return (
    <div className="q4s-werkbank min-h-screen bg-canvas">
      {/* Wit paneel met 10px marge opzij en onder; bovenaan sluit het aan op de vaste balk. */}
      <div className="q4s-paneel-wrap min-[900px]:px-2.5 min-[900px]:pb-2.5">
        <div className="q4s-paneel min-h-screen bg-white pt-12 min-[900px]:min-h-[calc(100vh-10px)] min-[900px]:rounded-b-xl min-[900px]:border-x min-[900px]:border-b min-[900px]:border-ink-200">
          {/* Altijd vast bovenin (position: fixed), op elke pagina dezelfde 48px hoog:
              pagina's met een eigen balk op `top-12` sluiten er precies onder aan. */}
          <header className="no-print fixed inset-x-0 top-0 z-30 flex h-12 items-center gap-2 border-b border-ink-100 bg-white px-3 sm:gap-3 sm:px-5 min-[900px]:inset-x-2.5 min-[900px]:border-x min-[900px]:border-ink-200">
              {/* Logo alleen op de hub; in een app staat links direct de app-kiezer. */}
              {hub ? <AppKiezer hub={hub} hubs={hubs} /> : <Merk />}
              <div className="ml-auto flex items-center gap-1 sm:gap-2">
                <div className="hidden min-[900px]:block"><NieuwKnop access={access} /></div>
                <TopActies notifications={notifications} user={user} />
              </div>
          </header>
          {hub && (
            <div className="no-print border-b border-ink-100">
              <AppTabs hub={hub} badges={badges} access={access} />
            </div>
          )}

          <main className="w-full px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        </div>
      </div>

      <TelefoonBalk access={access} />
      <AskAi key={user?.id} />
    </div>
  );
}
