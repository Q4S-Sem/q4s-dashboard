import { currentUser, authRequired } from "@/lib/session";
import { redirect } from "next/navigation";
import { canAccessPath, type UserAccess } from "@/components/nav";
import { dataHubs, dataMappen } from "@/lib/data-hubs";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronRight,
  Cloud,
  ExternalLink,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  File as FileIcon,
  Folder,
  FolderPlus,
  Home,
  Search,
  Upload,
  HardHat,
  Building2,
  Briefcase,
  FolderOpen,
  BarChart3,
  Target,
  Archive,
  UserRound,
} from "lucide-react";
import { explorerConfig } from "@/lib/cloud";
import { graphList, veiligPad, type DriveItem } from "@/lib/onedrive";
import { matchtZoek } from "@/components/ui/tabel-zoek";
import { db } from "@/lib/db";
import { DOCUMENT_CATEGORIES } from "@/lib/domain";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { nieuweMap, uploadNaarMap } from "./actions";
import { ZOEK_ICOON, ZOEK_INPUT } from "@/components/ui/tabel-zoek";

// ---------------------------------------------------------------------------
// DATA = de bestaande Q4S-OneDrive, rechtstreeks in het dashboard. Je bladert
// door dezelfde mappen als in Verkenner/OneDrive, opent bestanden in Office
// online, en wat je hier uploadt staat meteen ook in OneDrive. Eén bron: de
// bestanden leven in OneDrive, het dashboard kijkt mee.
// ---------------------------------------------------------------------------

export const metadata = { title: "Data" };
export const dynamic = "force-dynamic";

type SP = { pad?: string; q?: string; fout?: string; geupload?: string; map?: string };

function grootte(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

const SOORT: [RegExp, typeof FileIcon, string][] = [
  [/\.(pdf|docx?|txt|rtf)$/i, FileText, "text-red-500"],
  [/\.(xlsx?|csv)$/i, FileSpreadsheet, "text-emerald-600"],
  [/\.(png|jpe?g|gif|webp|heic)$/i, FileImage, "text-violet-500"],
  [/\.(zip|rar|7z)$/i, FileArchive, "text-amber-500"],
  [/\.(mp4|mov|avi)$/i, FileVideo, "text-pink-500"],
];
function icoon(it: Item) {
  if (it.icon) return { Icon: it.icon, kleur: it.isFolder ? "text-blue-500" : "text-ink-400" };
  if (it.isFolder) return { Icon: Folder, kleur: "text-blue-500" };
  const hit = SOORT.find(([re]) => re.test(it.name));
  return hit ? { Icon: hit[1], kleur: hit[2] } : { Icon: FileIcon, kleur: "text-ink-400" };
}

export default async function DataPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const pad = veiligPad(sp.pad);
  const user = await currentUser();
  if (!user && authRequired()) redirect("/login");
  if (!canAccessPath("/data", user)) redirect("/");
  const cloud = canAccessPath("/data/cloud", user);
  const cfg = cloud ? await explorerConfig() : null;

  // Eén verkenner over alles: de dashboard-mappen (werknemers, klanten,
  // plaatsingen, documenten, …) en — indien gekoppeld — de map OneDrive.
  const inOneDrive = pad === ONEDRIVE || pad.startsWith(`${ONEDRIVE}/`);
  const odPad = inOneDrive ? pad.slice(ONEDRIVE.length + 1) : "";
  const lijst: Lijst = cfg && inOneDrive ? await graphList(cfg, odPad) : await dashboardMap(pad, Boolean(cfg), user);
  const items = lijst.ok ? lijst.items.filter((i) => matchtZoek(sp.q, i.name, i.sub, i.zoek)) : [];
  const delen = pad ? pad.split("/") : [];
  const href = (p: string) => (p ? `/data?pad=${encodeURIComponent(p)}` : "/data");
  const ouder = delen.slice(0, -1).join("/");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="q4s-display text-[22px]">Data</h1>
          <p className="text-[13px] text-ink-400">
            {inOneDrive ? "De Q4S-OneDrive — wat je hier doet, staat ook in OneDrive" : "Dossiers en bestanden · Open een hub voor de bijbehorende pagina’s"}
          </p>
        </div>
        {cloud && !cfg && (
          <Link href="/data/cloud" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Cloud className="h-4 w-4" /> OneDrive koppelen
          </Link>
        )}
      </div>

      {/* Werkbalk: terug, kruimelpad, zoeken, nieuwe map, uploaden */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ink-200 bg-white p-2">
        <Link
          href={href(ouder)}
          aria-label="Map omhoog"
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-md border border-ink-200 bg-white text-ink-600 hover:bg-ink-50",
            !pad && "pointer-events-none opacity-40",
          )}
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <form method="get" className="relative">
          {pad && <input type="hidden" name="pad" value={pad} />}
          <Search className={ZOEK_ICOON} />
          <input
            name="q"
            defaultValue={sp.q ?? ""}
            placeholder="Zoek in deze map…"
            className={cn(ZOEK_INPUT, "w-64")}
          />
        </form>
        <nav aria-label="Pad" className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-[13px]">
          <Link href="/data" className="flex items-center gap-1 rounded px-1.5 py-1 text-ink-600 hover:bg-ink-100">
            <Home className="h-3.5 w-3.5" /> Overzicht
          </Link>
          {delen.map((d, i) => (
            <span key={i} className="flex items-center gap-1">
              <ChevronRight className="h-3.5 w-3.5 text-ink-300" />
              <Link
                href={href(delen.slice(0, i + 1).join("/"))}
                className={cn("rounded px-1.5 py-1 hover:bg-ink-100", i === delen.length - 1 ? "font-semibold text-ink-900" : "text-ink-600")}
              >
                {delen[0] === "Documenten" && i === 2 ? "Bestanden" : d}
              </Link>
            </span>
          ))}
        </nav>
        {cfg && inOneDrive && (<>
        <details className="relative">
          <summary className={cn(buttonVariants({ variant: "outline", size: "sm" }), "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
            <FolderPlus className="h-4 w-4" /> Nieuwe map
          </summary>
          <form action={nieuweMap} className="absolute right-0 z-20 mt-2 flex w-72 gap-2 rounded-lg border border-ink-200 bg-white p-3 shadow-lg">
            <input type="hidden" name="pad" value={odPad} />
            <input name="naam" required autoFocus placeholder="Naam van de map" className="h-8 flex-1 rounded-md border border-ink-200 px-2 text-sm" />
            <button className={buttonVariants({ size: "sm" })}>Maak</button>
          </form>
        </details>
        <details className="relative">
          <summary className={cn(buttonVariants({ size: "sm" }), "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
            <Upload className="h-4 w-4" /> Uploaden
          </summary>
          <form action={uploadNaarMap} className="absolute right-0 z-20 mt-2 w-80 space-y-2 rounded-lg border border-ink-200 bg-white p-3 shadow-lg">
            <input type="hidden" name="pad" value={odPad} />
            <input name="file" type="file" multiple required className="block w-full text-sm" />
            <p className="text-xs text-ink-400">Komt in {odPad || "de hoofdmap van OneDrive"}. Bestaat de naam al, dan krijgt hij een nummer — er wordt nooit iets overschreven.</p>
            <button className={buttonVariants({ size: "sm" })}>Uploaden</button>
          </form>
        </details>
        </>)}
      </div>

      {sp.geupload && Number(sp.geupload) > 0 && (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-800">
          {sp.geupload} bestand{sp.geupload === "1" ? "" : "en"} geüpload naar OneDrive.
        </p>
      )}
      {sp.map && <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-800">Map aangemaakt.</p>}
      {sp.fout && sp.fout !== "geen-koppeling" && (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">Niet gelukt: {sp.fout}</p>
      )}

      {!lijst.ok ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
          Kon de map niet lezen: {lijst.error}
        </p>
      ) : items.length === 0 ? (
        <p className="py-16 text-center text-sm text-ink-400">{sp.q ? "Niets gevonden in deze map." : "Deze map is leeg."}</p>
      ) : (
        !pad ? (
          // Overzicht: gekleurde tegels, elke map een eigen kleur.
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((it: Item) => {
              const { Icon } = icoon(it);
              const t = it.tint ?? TINT.slate;
              return (
                <Link
                  key={it.id}
                  prefetch={false}
                  href={it.href ?? href(it.name)}
                  className="group flex items-center gap-4 rounded-lg border border-ink-200 bg-white p-4 transition-colors hover:border-ink-300 hover:bg-ink-50"
                >
                  <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-xl", t)}>
                    <Icon className="h-6 w-6" strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-ink-900">{it.name}</span>
                    <span className="block text-xs text-ink-400">
                      {it.sub ?? (it.childCount == null ? "Openen" : `${it.childCount} ${it.childCount === 1 ? "item" : "items"}`)}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-ink-500" />
                </Link>
              );
            })}
          </div>
        ) : (
          // In een map: mappenstructuur als lijst (zoals Verkenner), geen tegels.
          <div className="overflow-hidden rounded-xl border border-ink-200 bg-white">
            <div className="grid grid-cols-[minmax(0,1fr)_auto_1rem] gap-4 border-b border-ink-100 bg-ink-50/60 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-ink-400">
              <span>Naam</span>
              <span className="text-right">Inhoud</span>
              <span />
            </div>
            <ul className="divide-y divide-ink-100">
              {items.map((it: Item) => {
                const { Icon, kleur } = icoon(it);
                const extern = !it.href && !it.isFolder;
                const rij = (
                  <>
                    <span className="flex min-w-0 items-center gap-3">
                      <Icon className={cn("h-5 w-5 shrink-0", kleur)} strokeWidth={1.75} />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-medium text-ink-900" title={it.name}>{it.name}</span>
                        {it.sub && <span className="block truncate text-xs text-ink-400">{it.sub}</span>}
                      </span>
                    </span>
                    <span className="text-right text-xs tabular-nums text-ink-400">
                      {it.isFolder
                        ? it.childCount == null ? "" : `${it.childCount} ${it.childCount === 1 ? "item" : "items"}`
                        : it.href ? "" : grootte(it.size)}
                    </span>
                    {extern ? (
                      <ExternalLink className="h-3.5 w-3.5 justify-self-end text-ink-300" />
                    ) : (
                      <ChevronRight className="h-4 w-4 justify-self-end text-ink-300 group-hover:text-ink-500" />
                    )}
                  </>
                );
                const cls = "group grid grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-4 px-4 py-2.5 transition-colors hover:bg-ink-50";
                return (
                  <li key={it.id}>
                    {extern ? (
                      <a href={it.webUrl ?? "#"} target="_blank" rel="noopener noreferrer" className={cls}>{rij}</a>
                    ) : (
                      <Link href={it.href ?? href([pad, it.name].filter(Boolean).join("/"))} className={cls}>{rij}</Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )
      )}
    </div>
  );
}

type Item = DriveItem & {
  sub?: string;
  zoek?: string;
  /** Opent deze dashboardpagina i.p.v. de map/het bestand. */
  href?: string;
  icon?: typeof FileIcon;
  /** Kleur van de tegel in het Overzicht. */
  tint?: string;
};

const TINT = {
  amber: "bg-amber-50 text-amber-600",
  blue: "bg-blue-50 text-blue-600",
  violet: "bg-violet-50 text-violet-600",
  emerald: "bg-emerald-50 text-emerald-600",
  pink: "bg-pink-50 text-pink-600",
  red: "bg-red-50 text-red-600",
  slate: "bg-ink-100 text-ink-600",
  sky: "bg-sky-50 text-sky-600",
};

const ONEDRIVE = "OneDrive";
type Lijst = { ok: true; items: Item[] } | { ok: false; error: string };

const map = (name: string, aantal: number | null, extra: Partial<Item> = {}): Item => ({
  id: name, name, isFolder: true, size: 0, childCount: aantal, modified: null, webUrl: null, ...extra,
});
const record = (id: string, name: string, href: string, sub: string | undefined, icon: typeof FileIcon): Item => ({
  id, name, isFolder: false, size: 0, childCount: null, modified: null, webUrl: null, href, sub, icon,
});

const nietGearchiveerd = { status: { not: "ARCHIVED" } };

async function dashboardMap(pad: string, metOneDrive: boolean, user: UserAccess | null): Promise<Lijst> {
  const [top, ...rest] = pad.split("/");
  const hubs = dataHubs(user);
  const mappen = dataMappen(user);
  const tellers: Record<string, () => Promise<number>> = {
    "/werknemers": () => db.consultant.count(),
    "/klanten": () => db.client.count(),
    "/plaatsingen": () => db.placement.count({ where: nietGearchiveerd }),
    "/plaatsingen/nieuw": () => db.placementDraft.count(),
    "/documenten": () => db.document.count(),
    "/marktkansen": () => db.opportunity.count(),
    "/medewerkers": () => db.employee.count(),
    "/cv-opmaak": () => db.cvProfile.count(),
    "/facturatie/inkoop": () => db.receivedInvoice.count(),
    "/facturatie/verkoop": () => db.invoice.count(),
  };
  if (!top) {
    const stijl: Record<string, Partial<Item>> = {
      Werknemers: { icon: HardHat, tint: TINT.amber },
      Klanten: { icon: Building2, tint: TINT.blue },
      Plaatsingen: { icon: Briefcase, tint: TINT.violet },
      Plaatsingsconcepten: { icon: FileText, tint: TINT.violet },
      Documenten: { icon: FolderOpen, tint: TINT.emerald },
      Analyses: { href: "/analyses", icon: BarChart3, tint: TINT.pink, sub: "Marktkansen analyseren" },
      Marktkansen: { href: "/marktkansen", icon: Target, tint: TINT.red },
      Archief: { href: "/archief", icon: Archive, tint: TINT.slate },
    };
    const items = await Promise.all(mappen.map(async ({ name, path }) =>
      map(name, await tellers[path]?.() ?? null, stijl[name]),
    ));
    if (metOneDrive) items.push(map(ONEDRIVE, null, { icon: Cloud, tint: TINT.sky }));
    for (const hub of hubs) {
      const n = hub.items.length;
      items.push(map(hub.label, null, {
        icon: hub.icon, tint: TINT.blue, sub: `Hub · ${n} ${n === 1 ? "pagina" : "pagina’s"}`,
        zoek: hub.items.map(i => i.label).join(" "),
      }));
    }
    return { ok: true, items };
  }
  const hub = hubs.find(h => h.label === pad);
  if (hub) {
    const items = await Promise.all(hub.items.map(async i => {
      const n = await tellers[i.href]?.();
      return record(i.href, i.label, i.href, n == null ? undefined : `${n} ${n === 1 ? "record" : "records"} in totaal`, i.icon);
    }));
    return { ok: true, items };
  }
  if (!mappen.some(m => m.name === top)) return { ok: false, error: "Deze map is niet beschikbaar." };
  if (pad === "Plaatsingsconcepten") {
    const rows = await db.placementDraft.findMany({ orderBy: { updatedAt: "desc" }, select: { id: true, label: true } });
    return { ok: true, items: rows.map(d => record(d.id, d.label || "Naamloos concept", `/plaatsingen/nieuw?draft=${encodeURIComponent(d.id)}`, "Concept", FileText)) };
  }
  if (top === "Werknemers" && rest.length === 0) {
    const rows = await db.consultant.findMany({
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      select: { id: true, firstName: true, lastName: true, discipline: true, companyName: true },
    });
    return { ok: true, items: rows.map((c) => record(c.id, `${c.firstName} ${c.lastName}`, `/werknemers/${c.id}`, c.companyName ?? c.discipline, UserRound)) };
  }
  if (top === "Klanten" && rest.length === 0) {
    const rows = await db.client.findMany({ orderBy: { companyName: "asc" }, select: { id: true, companyName: true, city: true } });
    return { ok: true, items: rows.map((c) => record(c.id, c.companyName, `/klanten/${c.id}`, c.city ?? undefined, Building2)) };
  }
  if (top === "Plaatsingen" && rest.length === 0) {
    const rows = await db.placement.findMany({
      where: nietGearchiveerd,
      orderBy: { startDate: "desc" },
      select: {
        id: true,
        title: true,
        consultant: { select: { firstName: true, lastName: true } },
        client: { select: { companyName: true } },
      },
    });
    return {
      ok: true,
      items: rows.map((p) =>
        record(p.id, `${p.consultant.firstName} ${p.consultant.lastName}`, `/plaatsingen/${p.id}`, [p.client?.companyName, p.title].filter(Boolean).join(" · "), Briefcase),
      ),
    };
  }
  if (top === "Documenten") return documentenMap(rest.join("/"));
  return { ok: false, error: "Deze map bestaat niet." };
}

/** Dossierdocumenten: "" → soorten, "Contract" → werknemers, "Contract/<consultantId>" → bestanden. */
async function documentenMap(pad: string): Promise<Lijst> {
  const [soortLabel, persoon, extra] = pad ? pad.split("/") : [];
  const soort = DOCUMENT_CATEGORIES.find((c) => c.label === soortLabel);
  if (extra || (soortLabel && !soort)) return { ok: false, error: "Deze map bestaat niet." };

  const docs = await db.document.findMany({
    where: soort ? { category: soort.value } : {},
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      consultantId: true,
      category: true,
      title: true,
      originalName: true,
      size: true,
      createdAt: true,
      consultant: { select: { firstName: true, lastName: true } },
    },
  });
  const naam = (d: (typeof docs)[number]) => `${d.consultant.firstName} ${d.consultant.lastName}`.trim();

  if (!soort) {
    return { ok: true, items: DOCUMENT_CATEGORIES.map((c) => map(c.label, docs.filter((d) => d.category === c.value).length)) };
  }
  if (!persoon) {
    const personen = new Map<string, Item>();
    for (const d of docs) {
      const id = d.consultantId;
      const aantal = (personen.get(id)?.childCount ?? 0) + 1;
      personen.set(id, map(naam(d), aantal, { id, href: `/data?pad=${encodeURIComponent(`Documenten/${soort.label}/${id}`)}` }));
    }
    return { ok: true, items: [...personen.values()].sort((a, b) => a.name.localeCompare(b.name, "nl")) };
  }
  // Oude bladwijzers op naam alleen openen als er precies één dossier bij hoort.
  const ids = new Set(docs.filter(d => naam(d) === persoon).map(d => d.consultantId));
  const id = docs.some(d => d.consultantId === persoon) ? persoon : ids.size === 1 ? [...ids][0] : null;
  if (!id) return { ok: false, error: "Kies de werknemer opnieuw in de bovenliggende map." };
  return {
    ok: true,
    items: docs
      .filter(d => d.consultantId === id)
      .map((d) => ({
        id: d.id,
        name: d.originalName || d.title,
        isFolder: false,
        size: d.size,
        childCount: null,
        modified: d.createdAt.toISOString(),
        webUrl: `/api/documents/${d.id}`,
        sub: d.title !== d.originalName ? d.title : undefined,
      })),
  };
}
