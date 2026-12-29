import { analyses, groepen, groepVan, onderwerpen, type Onderwerp } from "@/lib/analyse";
import {
  AlertTriangle,
  Handshake,
  Files,
  ReceiptText,
  LayoutDashboard,
  Send,
  HardHat,
  Building2,
  Briefcase,
  CalendarClock,
  Receipt,
  Settings, Bell, UserRound, Cable,
  Globe,
  FileText,
  FileUser,
  Database,
  FolderOpen,
  Cloud,
  BarChart3,
  ChartNoAxesCombined,
  Target,
  Inbox,
  TrendingUp,
  Sparkles,
  PencilLine,
  Users,
  ClipboardList,
  CalendarDays,
  ClipboardCheck,
  ShieldCheck,
  Award,
  UserCog,
  Archive,
  IdCard,
  UserCheck,
  Kanban,
  KeyRound,
  Lock,
  Wallet,
  Wand2,
  Mail,
  FileSignature,
  Plus,
  type LucideIcon,
  Scale,
  Megaphone,
  Share2,
} from "lucide-react";
import type { AppIconName } from "./ui/app-icon";

// Single source of truth for navigation — used by the app-launcher (home grid)
// and the per-app contextual sidebar.
export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  /** Key into the live nav-badge counts (e.g. "verwerken", "facturen", "inkoop"). */
  badge?: string;
  /** Optional sub-group heading; consecutive items with the same section are
   *  grouped together and separated from other groups by a divider. */
  section?: string;
  /** Wél onderdeel van deze hub (zodat de route zijn zijbalk houdt en een
   *  BackLink zijn label vindt), maar NIET in het menu zelf. Voor schermen die
   *  je alleen vanuit een ander scherm opent. */
  hidden?: boolean;
  /** Wijst naar een pagina van een ÁNDERE werkplek — de laatste stap van een
   *  flow die daar woont.
   *  Staat wel in het menu, maar doet niet mee aan de werkplek-bepaling en niet
   *  aan de rechten: die horen bij de werkplek die de pagina bezit. */
  elders?: boolean;
};

// A hub = an "app" on the launcher. `href` is its landing page; `items` are its
// contextual-sidebar entries.
export type NavHub = {
  label: string;
  /** Sleutel van de hub (toegangsrechten, iconen, tellers). */
  href: string;
  /** Waar de tegel op het startscherm naartoe gaat, als dat niet `href` is. */
  start?: string;
  icon: LucideIcon;
  /** Het illustratie-icoon van deze werkplek (zie `ui/app-icon.tsx`). */
  illustration: AppIconName;
  items: NavItem[];
};

/** The standalone Analytics "app" (route blijft /dashboard). */
export const DASHBOARD_APP = {
  label: "Analytics",
  href: "/dashboard",
  icon: ChartNoAxesCombined,
};

const analyseIconen={groei:TrendingUp,facturatie:Receipt,rapportage:BarChart3,plaatsingen:Briefcase,uren:CalendarClock,recruitment:Sparkles,crm:Target,online:Globe,cv:FileUser,contracten:FileSignature,medewerkers:Users,agenda:CalendarDays,evaluaties:ClipboardCheck,data:Database,audits:ShieldCheck,ai:Wand2};

const HUB_LIST: NavHub[] = [
  {
    label: "Analytics",
    href: "/dashboard",
    icon: ChartNoAxesCombined,
    illustration: "rapport",
    items: [
      // Alleen nog een doorgang naar de eerste analyse die je mag zien.
      { href: "/dashboard", label: "Analytics", icon: LayoutDashboard, exact: true, hidden: true },
      // Per groep één menu-item; de andere analyses zijn tabs op die pagina.
      ...groepen.flatMap(g=>g.ids.map((id,i)=>({href:`/dashboard/${id}`,label:i?analyses[id].titel:g.label,icon:analyseIconen[id],hidden:i>0}))),
    ],
  },
  {
    // DE VOLGORDE IS HET WERK: eerst de week (wat is binnen, wat klopt niet),
    // dan het geld in twee richtingen — Inkoop (wat de freelancers ons sturen)
    // en daar tegenover Verkoop (wat wij de klant sturen) — dan de bonnetjes die
    // ook binnenkomen, wat er nog open staat, de afspraken en de cijfers.
    label: "Facturatie",
    href: "/facturatie",
    icon: Receipt,
    illustration: "receipt",
    items: [
      // Geen `exact`: de tabbalk kiest altijd de MEEST SPECIFIEKE treffer, dus
      // het dossier (/facturatie/<plaatsing>/<week>) laat hier netjes
      // "Weekverwerker" oplichten terwijl /facturatie/verkoop zijn eigen item pakt.
      { href: "/facturatie", label: "Weekverwerker", icon: CalendarClock, badge: "verwerken" },
      { href: "/facturatie/inkoop", label: "Inkoop", icon: Wallet },
      { href: "/facturatie/verkoop", label: "Verkoop", icon: Files },
      { href: "/facturatie/bonnetjes", label: "Bonnetjes", icon: ReceiptText },
      { href: "/facturatie/openstaand", label: "Openstaand", icon: Scale },
      { href: "/facturatie/afspraken", label: "Afspraken", icon: Handshake },
      { href: "/facturatie/cijfers", label: "Cijfers", icon: BarChart3 },
      // Geen menu-item, wel bij deze werkplek: de instellingen (link vanaf
      // Afspraken). Oude lijstadressen sturen door (next.config.ts).
      { href: "/facturatie/instellingen", label: "Instellingen & regels", icon: Settings, hidden: true },
    ],
  },
  {
    label: "Gegevens",
    href: "/klanten",
    icon: Building2,
    illustration: "building",
    items: [
      { href: "/klanten", label: "Klanten", icon: Building2, section: "Klanten" },
      { href: "/plaatsingen", label: "Plaatsingen", icon: Briefcase, section: "Plaatsingen" },
      { href: "/medewerkers", label: "Medewerkers", icon: IdCard, section: "Medewerkers" },
      { href: "/certificeringen", label: "Certificeringen", icon: Award, section: "Medewerkers" },
    ],
  },
  {
    // Eigen werkplek: contracten invullen, controleren, printen en opslaan.
    label: "Contracten",
    href: "/contracten",
    icon: FileSignature,
    illustration: "contract",
    items: [
      // Volgorde zoals je ermee werkt: eerst de mappen met alles, dan opstellen.
      { href: "/contracten/nieuw", label: "Nieuw contract", icon: Plus },
      { href: "/contracten", label: "Contracten", icon: FileSignature, exact: true },
      { href: "/contracten/blanco", label: "Blanco", icon: FileText },
    ],
  },
  {
    label: "Evaluaties",
    href: "/evaluaties",
    icon: ClipboardCheck,
    illustration: "clipboard",
    items: [
      { href: "/evaluaties/vcu", label: "VG Evaluatie", icon: ClipboardCheck, section: "Formulieren" },
      { href: "/evaluaties/inlener", label: "Inlener Evaluatie", icon: ClipboardList, section: "Formulieren" },
    ],
  },
  {
    label: "Agenda",
    href: "/agenda",
    icon: CalendarDays,
    illustration: "agenda",
    items: [
      // ÉÉN agenda-pagina. De takenlijst ("Alle taken") en het verlofoverzicht
      // openen als zijpaneel in de rechterkolom van /agenda; hun oude adressen
      // sturen door naar dat paneel (next.config.ts) en de bewaarde rechten
      // erop verhuizen mee (LEGACY_HREFS hieronder).
      { href: "/agenda", label: "Agenda", icon: CalendarDays, exact: true },
    ],
  },
  {
    label: "Recruitment",
    href: "/recruitment",
    icon: Sparkles,
    illustration: "team",
    items: [
      // ÉÉN FLOW, ÉÉN RICHTING: binnen (al gefilterd op EU) → beoordelen →
      // talentpool → match op vacature → pipeline → geplaatst. Geen aparte
      // menu-sectie meer voor het spoor WNS+Deta vast: dat is een chip "Vast"
      // op Beoordelen/Talentpool/Pipeline (?spoor=VAST), zodat de recruiter één
      // werkplek heeft in plaats van twee kolommen met dezelfde namen.
      { href: "/recruitment", label: "Overzicht", icon: LayoutDashboard, exact: true },
      { href: "/kandidaten", label: "Beoordelen", icon: ClipboardCheck, exact: true, badge: "beoordelen" },
      { href: "/kandidaten/alle", label: "Talentpool", icon: Users },
      { href: "/crm", label: "Pipeline", icon: Kanban, exact: true },
      { href: "/recruitment/geplaatst", label: "Geplaatst", icon: Briefcase },
      // De vacatures zelf staan niet meer hier maar in de werkplek Online
      // (vacature → tekst → website → social). Recruitment houdt de kandidaten.
      // Niet meer in het menu (route blijft bereikbaar):
      { href: "/vast", label: "Beoordelen — vast", icon: Inbox, exact: true, hidden: true },
      { href: "/vast/alle", label: "Talentpool — vast", icon: Users, hidden: true },
      { href: "/vast/pipeline", label: "Pipeline — vast", icon: Kanban, hidden: true },
      { href: "/kandidaten/beschikbaar", label: "Beschikbaar", icon: UserCheck, hidden: true },
      { href: "/sollicitaties", label: "Sollicitaties", icon: ClipboardList, hidden: true },
      { href: "/crm/opvolging", label: "Opvolging", icon: CalendarClock, hidden: true },
      { href: "/crm/inzichten", label: "Inzichten", icon: BarChart3, hidden: true },
    ],
  },
  {
    // ONLINE (heette Socials): de hele weg van een vacature naar buiten —
    // vacature maken → tekst → online op q4s.nl → social (nu LinkedIn, later
    // Instagram en TikTok) — plus de kanalen en wat de campagnes opleveren.
    label: "Online",
    href: "/online",
    icon: Megaphone,
    illustration: "social",
    items: [
      { href: "/online", label: "Online", icon: LayoutDashboard, exact: true, hidden: true },
      // Eén werkbord: tekst schrijven → online zetten → LinkedIn → klaar.
      { href: "/online/vacatures", label: "Vacatures", icon: Briefcase },
      // Horen bij het werkbord (tekst bewerken, sollicitaties), geen eigen menu-item.
      { href: "/vacatures", label: "Tekst bewerken", icon: PencilLine, hidden: true },
      { href: "/website", label: "Sollicitaties", icon: Globe, hidden: true },
      { href: "/website/linkedin", label: "LinkedIn", icon: Sparkles },
      { href: "/website/linkedin-afbeelding", label: "LinkedIn-afbeelding", icon: Sparkles, hidden: true },
      { href: "/online/kanalen", label: "Kanalen", icon: TrendingUp, section: "Meten" },
      { href: "/socials/talentpool", label: "Campagnelinks", icon: Share2, section: "Meten" },
      { href: "/online/inschrijvingen", label: "Inschrijvingen", icon: Mail, section: "Meten" },
      // Hoort bij deze werkplek (zijbalk + rechten), niet in het menu zelf:
      { href: "/socials/vakproef", label: "Vakproef", icon: ClipboardCheck, hidden: true },
    ],
  },
  {
    // ÉÉN PAGINA (eigenaar, 2026-12-13): een CV erin, een Q4S-CV eruit. De oude
    // twee items (CV-generator + Inkomende CV's) zijn hierin opgegaan: de
    // binnengekomen CV's zijn nu een bron bij het uploaden, geen eigen scherm.
    // Oude adressen sturen door (next.config.ts), bewaarde rechten verhuizen mee
    // (LEGACY_HREFS hieronder).
    label: "CV opmaak",
    href: "/cv-opmaak",
    icon: FileUser,
    illustration: "cv",
    items: [
      { href: "/cv-opmaak", label: "CV opmaak", icon: FileUser, exact: true },
      // Horen bij deze werkplek (zijbalk + rechten), niet in het menu zelf: de
      // binnengekomen CV's met het scannen van de cv@q4s.nl-mailbox en het
      // EU-archief, en het in één keer inlezen van een stapel CV's. Je komt er
      // via de kiezer bovenaan "CV opmaak" en via de snelacties van de app-schil.
      { href: "/website/cv-inbox", label: "Binnengekomen CV's", icon: Inbox, exact: true, hidden: true },
      { href: "/website/cv-inbox/importeren", label: "CV's importeren", icon: Inbox, hidden: true },
    ],
  },
  {
    label: "Data",
    href: "/data",
    icon: Database,
    illustration: "database",
    items: [
      // Alleen Overzicht in het menu; de rest is een map ín het Overzicht
      // (hidden = hoort bij deze hub, maar staat niet in de zijbalk).
      { href: "/data", label: "Overzicht", icon: Database, exact: true },
      { href: "/data/cloud", label: "SharePoint & OneDrive", icon: Cloud, hidden: true },
      { href: "/werknemers", label: "Werknemers", icon: HardHat, hidden: true },
      { href: "/documenten", label: "Documenten", icon: FolderOpen, hidden: true },
      { href: "/analyses", label: "Analyses", icon: BarChart3, hidden: true },
      { href: "/marktkansen", label: "Marktkansen", icon: Target, hidden: true },
      { href: "/archief", label: "Archief", icon: Archive, hidden: true },
    ],
  },
  {
    // Eén pagina per norm waarop we geaudit worden.
    label: "Audits",
    href: "/audits",
    icon: ShieldCheck,
    illustration: "audit",
    items: [
      { href: "/audits", label: "Overzicht", icon: LayoutDashboard, exact: true },
      { href: "/audits/iso-9001", label: "ISO 9001", icon: Award },
      { href: "/audits/nen-4400", label: "NEN 4400-1", icon: ClipboardCheck },
      { href: "/audits/nen-4400/facturen", label: "Facturen-steekproef", icon: Receipt, hidden: true },
      { href: "/audits/vcu", label: "VCU", icon: HardHat },
    ],
  },
  {
    label: "Instellingen",
    href: "/gebruikers",
    icon: Settings,
    illustration: "gear",
    items: [
      { href: "/gebruikers/profiel", label: "Mijn profiel", icon: UserRound, section: "Persoonlijk" },
      { href: "/gebruikers/beveiliging", label: "Beveiliging", icon: ShieldCheck, section: "Persoonlijk" },
      { href: "/gebruikers/meldingen", label: "Meldingen", icon: Bell, section: "Persoonlijk" },
      { href: "/gebruikers/handtekening", label: "E-mailhandtekening", icon: Mail, section: "Persoonlijk" },
      { href: "/gebruikers", label: "Gebruikers", icon: Users, exact: true, section: "Team & toegang" },
      { href: "/gebruikers/rechten", label: "Toegangsrechten", icon: UserCog, section: "Team & toegang" },
      { href: "/gebruikers/wachtwoorden", label: "Portaalwachtwoorden", icon: Lock, section: "Team & toegang" },
      { href: "/gebruikers/bedrijf", label: "Bedrijfsgegevens", icon: Building2, section: "Organisatie" },
      { href: "/gebruikers/koppelingen", label: "Koppelingen", icon: Cable, section: "Organisatie" },
      { href: "/gebruikers/api-sleutels", label: "API-sleutels", icon: KeyRound, section: "AI & verbruik" },
      { href: "/gebruikers/tokenverbruik", label: "AI-verbruik", icon: BarChart3, section: "AI & verbruik" },
    ],
  },
];

// Vaste volgorde van de hubs op het startscherm / de app-launcher. Onbekende
// hrefs komen achteraan (indexOf → -1). Eén bron van waarheid, dus zowel de
// tegels als de app-switcher volgen deze volgorde.
const HUB_ORDER = [
  "/klanten", // Personeelsgegevens
  "/facturatie",
  "/contracten",
  "/recruitment",
  "/online", // Vacatures online + social (heette Socials)
  "/cv-opmaak", // CV's in Q4S-opmaak (heette CV-generator)
  "/agenda",
  "/evaluaties",
  "/dashboard", // Analytics
  "/data",
  "/audits",
  "/gebruikers", // Instellingen
];

const orderIndex = (href: string) => {
  const i = HUB_ORDER.indexOf(href);
  return i === -1 ? HUB_ORDER.length : i;
};

export const HUBS: NavHub[] = [...HUB_LIST].sort(
  (a, b) => orderIndex(a.href) - orderIndex(b.href),
);

/** Match a route to its item, with path-boundary awareness (so /vacaturehub ≠ /vacatures). */
export function itemIsActive(pathname: string, item: NavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** The hub (app) that owns the current route, or null on the home/dashboard. */
export function hubForPath(pathname: string): NavHub | null {
  // De MEEST SPECIFIEKE match wint, niet de eerste in de lijst. Een hub mag
  // namelijk een pagina bevatten die onder het pad van een andere hub ligt —
  // /website/cv-inbox hoort bij CV's, niet bij Vacatures, ook al begint het met
  // /website. Met "eerste match wint" belandde je dan in de verkeerde werkplek.
  let beste: NavHub | null = null;
  let score = -1;

  for (const hub of HUBS) {
    // Een expliciet menu-item weegt het zwaarst; hoe langer het pad, hoe
    // specifieker. Bewust op padprefix en NIET via `itemIsActive`: `exact` is
    // bedoeld om te bepalen welk item oplicht, niet in welke werkplek je zit.
    // /website/cv-inbox/importeren hoort bij CV's, ook al is het item zelf exact.
    for (const it of hub.items) {
      // Een `elders`-item is een doorsteekje naar een andere werkplek en zegt
      // dus niets over wie dit pad bezit.
      if (it.elders) continue;
      const raakt = pathname === it.href || pathname.startsWith(`${it.href}/`);
      if (!raakt) continue;
      const s = it.href.length + 1000; // items gaan vóór het hub-pad zelf
      if (s > score) {
        score = s;
        beste = hub;
      }
    }
    // Anders het landingspad van de hub (dekt detail-/nieuw-pagina's zonder
    // eigen menu-item, zoals /agenda/123).
    if (pathname === hub.href || pathname.startsWith(`${hub.href}/`)) {
      const s = hub.href.length;
      if (s > score) {
        score = s;
        beste = hub;
      }
    }
  }

  return beste;
}

// ===================== TOEGANGSRECHTEN (per gebruiker) =====================
//
// Een ADMIN ziet alles. Een GEBRUIKER ziet alleen de hubs die je hebt
// aangevinkt, en binnen zo'n hub alleen de aangevinkte pagina's — of álle
// pagina's van die hub als je er geen enkele los hebt aangevinkt.

export type UserAccess = {
  role: string;
  /** Hub-hrefs die zichtbaar zijn (bijv. ["/klanten", "/agenda"]). */
  allowedHubs: string[];
  /** Pagina-hrefs (menu-items) die expliciet zijn toegestaan. */
  allowedPages: string[];
};

/** Ziet deze gebruiker álles? (ADMIN, of geen auth/geen accountcontext). */
export function isFullAccess(access: UserAccess | null | undefined): boolean {
  return !access || access.role === "ADMIN";
}

/** Mag deze gebruiker deze hub (werkplek) zien? */
export function canSeeHub(hub: NavHub, access: UserAccess | null | undefined): boolean {
  if (isFullAccess(access)) return true;
  if (hub.href === "/audits") return false;
  if (hub.href === "/gebruikers") return true;
  return migrateAccessHrefs(access!.allowedHubs).includes(hub.href);
}

/**
 * De items van een hub die deze gebruiker mag zien. Verborgen items (hidden)
 * blijven bij de hub horen maar tellen niet mee voor het menu — die filtert de
 * app-shell zelf al weg. Regel: is er minstens één pagina van deze hub expliciet
 * toegestaan, dan ALLEEN die; anders alle pagina's van de (toegestane) hub.
 */
export function visibleItems(hub: NavHub, access: UserAccess | null | undefined): NavItem[] {
  if (isFullAccess(access)) return hub.items;
  if (hub.href === "/dashboard") {
    // Mag je de eerste analyse van een groep niet zien, dan staat de volgende in het menu.
    const mag = hub.items.filter(i=>canAccessPath(i.href,access));
    const eerste = groepen.map(g=>g.ids.map(id=>`/dashboard/${id}`).find(h=>mag.some(i=>i.href===h)));
    return mag.map(i=>{
      const n = eerste.indexOf(i.href);
      return n < 0 ? {...i,hidden:true} : {...i,label:groepen[n].label,hidden:false};
    });
  }
  if (hub.href === "/gebruikers") return hub.items.filter(i => i.section === "Persoonlijk");
  const explicit = expliciet(hub, access!);
  if (explicit.length === 0) return hub.items;
  // Een `elders`-item blijft staan: het hoort bij de flow van deze werkplek, en
  // of je de pagina erachter mag openen beslist die andere werkplek.
  return hub.items.filter((it) => it.elders || explicit.includes(it.href));
}

/** De pagina's van déze hub die expliciet zijn aangevinkt (`elders` doet niet mee). */
function expliciet(hub: NavHub, access: UserAccess): string[] {
  const eigen = eigenHrefs(hub);
  const pages = migrateAccessHrefs(access.allowedPages);
  // Overzicht, Teksten en Website zijn opgegaan in het werkbord: één recht voor het geheel.
  if (hub.href === "/online" && (pages.includes("/online") || pages.includes("/online/vacatures"))) {
    pages.push("/online", "/online/vacatures", "/vacatures", "/website");
  }
  return [...new Set(pages)].filter((p) => eigen.includes(p));
}

/** De hrefs die deze hub écht bezit — dus zonder de doorsteekjes (`elders`). */
function eigenHrefs(hub: NavHub): string[] {
  return hub.items.filter((it) => !it.elders).map((it) => it.href);
}

/** De hubs die op het startscherm/menu zichtbaar zijn voor deze gebruiker. */
export function mobieleRoutes(access: UserAccess | null) {
  const eerste = (paden: string[]) => paden.find(pad => canAccessPath(pad, access)) ?? null;
  return {
    home: eerste(["/dashboard"]),
    personeel: eerste(["/plaatsingen", "/medewerkers", "/werknemers"]),
    facturatie: eerste(hubForPath("/facturatie")!.items.filter(i => !i.hidden && !i.elders).map(i => i.href)),
  };
}

export function accessibleHubs(access: UserAccess | null | undefined): NavHub[] {
  if (isFullAccess(access)) return HUBS;
  return HUBS.filter((h) => canSeeHub(h, access));
}

/**
 * Mag deze gebruiker dit pad openen? Gebruikt door de server-side route-guard.
 * Onbekende paden (geen hub) zijn toegestaan — die vallen buiten dit rechtenmodel
 * (bijv. /login, / , eigen account). Een pad binnen een hub mag alleen als de hub
 * is toegestaan én (indien er expliciete pagina's zijn) het item daarbij zit.
 */
export function canAccessPath(pathname: string, access: UserAccess | null | undefined): boolean {
  if (isFullAccess(access)) return true;
  const hub = hubForPath(pathname);
  if (!hub) return true; // geen hub → buiten het model (home, login, account)
  if (hub.href === "/gebruikers") {
    return pathname === hub.href || pathname === "/gebruikers/wachtwoord" || visibleItems(hub, access).some(i => i.href === pathname);
  }
  if (!canSeeHub(hub, access)) return false;

  // De landingspagina stuurt zelf door naar de eerste analyse die je mag zien.
  if (pathname === "/dashboard") return true;
  if (hub.href === "/dashboard") {
    const id=onderwerpen.find(k=>pathname===`/dashboard/${k}`);
    if(!id || id==="ai" || id==="audits" || !analyses[id].bronnen.every(p=>canAccessPath(p,access))) return false;
  }

  // Shared evaluation screens also verify the actual form type on the server.
  if (hub.href === "/evaluaties" && /^\/evaluaties\/(nieuw|[^/]+\/bewerken)$/.test(pathname)) {
    return canAccessPath("/evaluaties/vcu",access) || canAccessPath("/evaluaties/inlener",access);
  }
  const hubPageHrefs = eigenHrefs(hub);
  const explicit = expliciet(hub, access!);
  if (explicit.length === 0) return true; // hele hub toegestaan

  // Het pad hoort bij het LANGST passende menu-item (zoals hubForPath): anders geeft
  // een item op de hub-root (bv. /facturatie) via de prefix toegang tot alle
  // zusterpagina's (/facturatie/verkoop …).
  const owner = hubPageHrefs
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
  return owner !== undefined && explicit.includes(owner);
}

/** Oude facturatie-hrefs (vóór de herbouw) → nieuwe, zodat bewaarde rechten blijven werken. */
const LEGACY_HREFS: Record<string, string> = {
  "/verwerken/nieuw": "/facturatie",
  "/verwerken/week": "/facturatie",
  "/verwerken/wachtkamer": "/facturatie",
  "/verwerken/archief": "/facturatie",
  "/inbox": "/facturatie",
  "/uren": "/facturatie",
  "/facturen": "/facturatie/verkoop",
  "/facturatie/klantfacturatie": "/facturatie/verkoop",
  // "Facturen" is gesplitst in Inkoop / Verkoop / Bonnetjes: wie recht had op de
  // gecombineerde lijst houdt recht op de inkoopkant (daar begon het werk).
  "/facturatie/facturen": "/facturatie/inkoop",
  // De werkplek Socials heet nu Online en staat op /online. Eén bewaard recht
  // "/socials" (hub én de Overzicht-pagina) wijst dus naar /online.
  //
  // Teksten en Website zijn opgegaan in het werkbord Vacatures. Als hub-recht betekent
  // "/website" niets meer: wie alleen de oude werkplek had, moet "Online" aangevinkt krijgen.
  "/vacatures": "/online/vacatures",
  "/website": "/online/vacatures",
  "/socials": "/online",
  // De agenda is één pagina geworden: de takenlijst en het verlofoverzicht zijn
  // zijpanelen van /agenda. Wie recht had op zo'n pagina houdt dus recht op de
  // agenda zelf — anders zag hij na deze stap niets meer van zijn werkplek.
  "/agenda/taken": "/agenda",
  "/agenda/afwezigheid": "/agenda",
  // De vacatures stonden onder /crm (werkplek Recruitment) en wonen nu bij
  // Online: een bewaard recht op die pagina verhuist mee.
  "/crm/vacatures": "/online/vacatures",
  // Het spoor WNS+Deta vast heeft geen eigen menu-sectie meer: het is een chip
  // "Vast" op Beoordelen/Talentpool/Pipeline (?spoor=VAST). Wie recht had op een
  // van die pagina's houdt dus recht op het scherm waar dat werk nu gebeurt.
  "/vast": "/kandidaten",
  "/vast/alle": "/kandidaten/alle",
  "/vast/pipeline": "/crm",
  // De CV's zijn één pagina geworden: "CV opmaak" op /cv-opmaak. Dat geldt voor
  // de werkplek én voor de twee pagina's die erin zijn opgegaan — de
  // CV-generator en de inbox met binnengekomen CV's. Wie recht had op één van
  // die twee, houdt dus recht op de pagina waar dat werk nu gebeurt.
  "/socials/cv-generator": "/cv-opmaak",
  "/website/cv-inbox": "/cv-opmaak",
  "/website/sollicitaties": "/sollicitaties",
  "/verzenden": "/facturatie/verkoop",
  "/ontvangen-facturen": "/facturatie/inkoop",
  "/declaraties": "/facturatie/inkoop",
  "/betalingen": "/facturatie/inkoop",
  "/betaalmonitor": "/facturatie/inkoop",
  "/inkoopfacturen": "/facturatie/inkoop",
  "/totaaloverzicht": "/facturatie/rapportage",
  "/boekhouding": "/facturatie/rapportage",
  "/boekhouding/steekproef": "/facturatie/rapportage",
  "/instellingen": "/facturatie/instellingen",
};

/** Vertaal opgeslagen hrefs naar de huidige navigatie (ontdubbeld). */
export function migrateAccessHrefs(hrefs: string[]): string[] {
  return [...new Set(hrefs.map((h) => LEGACY_HREFS[h] ?? h))];
}

/** Waar sturen we een gebruiker heen als hij géén toegang heeft tot het gevraagde pad. */
export function firstAllowedHubHref(access: UserAccess | null | undefined): string {
  const hubs = accessibleHubs(access);
  return hubs[0]?.href ?? "/geen-toegang";
}

/**
 * Serialiseerbare weergave van de navigatie voor de rechten-kiezer in het
 * gebruikersformulier: alleen hrefs + labels (geen icoon-componenten, want die
 * kunnen niet van een server- naar een client-component reizen). Verborgen items
 * doen niet mee — die kies je niet los.
 */
export type NavTreeItem = { href: string; label: string; section?: string };
export type NavTreeHub = { href: string; label: string; items: NavTreeItem[] };

export function navTree(): NavTreeHub[] {
  return HUBS.filter(h => h.href !== "/gebruikers").map((h) => ({
    href: h.href,
    label: h.label,
    items: h.items
      // Verborgen items kies je niet los; een `elders`-item hoort bij de
      // werkplek die de pagina bezit, dus daar vink je het aan.
      // Analytics: elke analyse is los te kiezen, ook als hij een tab is.
      .filter((it) => (!it.hidden || it.href.startsWith("/dashboard/")) && !it.elders)
      .map((it) => {
        const id = h.href === "/dashboard" ? (it.href.slice("/dashboard/".length) as Onderwerp) : null;
        return { href: it.href, label: id ? analyses[id].titel : it.label, section: id ? groepVan(id).label : it.section };
      }),
  }));
}
