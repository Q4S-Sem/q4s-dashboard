import { currentUser, authRequired } from "@/lib/session";
import { redirect } from "next/navigation";
import { canAccessPath } from "@/components/nav";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronRight,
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
} from "lucide-react";
import { explorerConfig } from "@/lib/cloud";
import { graphList, veiligPad, type DriveItem } from "@/lib/onedrive";
import { matchtZoek } from "@/components/ui/tabel-zoek";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { nieuweMap, uploadNaarMap } from "./actions";
import { ZOEK_ICOON, ZOEK_INPUT } from "@/components/ui/tabel-zoek";

// De Q4S-OneDrive rechtstreeks in het dashboard, zodra hij gekoppeld is. Wat je hier
// doet staat ook in OneDrive; nooit overschrijven, nooit verwijderen.

export const metadata = { title: "OneDrive" };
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
function icoon(it: DriveItem) {
  if (it.isFolder) return { Icon: Folder, kleur: "text-blue-500" };
  const hit = SOORT.find(([re]) => re.test(it.name));
  return hit ? { Icon: hit[1], kleur: hit[2] } : { Icon: FileIcon, kleur: "text-ink-400" };
}

export default async function DataPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const pad = veiligPad(sp.pad);
  const user = await currentUser();
  if (!user && authRequired()) redirect("/login");
  if (!canAccessPath("/data", user) || !canAccessPath("/data/cloud", user)) redirect("/");
  const cfg = await explorerConfig();
  if (!cfg) redirect("/data/cloud");
  const lijst = await graphList(cfg, pad);
  const items = lijst.ok ? lijst.items.filter((i) => matchtZoek(sp.q, i.name)) : [];
  const delen = pad ? pad.split("/") : [];
  const href = (p: string) => (p ? `/data/onedrive?pad=${encodeURIComponent(p)}` : "/data/onedrive");
  const ouder = delen.slice(0, -1).join("/");

  return (
    <div className="space-y-5">
      <h1 className="q4s-display text-[22px]">OneDrive</h1>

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
          <Link href="/data/onedrive" className="flex items-center gap-1 rounded px-1.5 py-1 text-ink-600 hover:bg-ink-100">
            <Home className="h-3.5 w-3.5" /> Overzicht
          </Link>
          {delen.map((d, i) => (
            <span key={i} className="flex items-center gap-1">
              <ChevronRight className="h-3.5 w-3.5 text-ink-300" />
              <Link
                href={href(delen.slice(0, i + 1).join("/"))}
                className={cn("rounded px-1.5 py-1 hover:bg-ink-100", i === delen.length - 1 ? "font-semibold text-ink-900" : "text-ink-600")}
              >
                {d}
              </Link>
            </span>
          ))}
        </nav>
        {<>
        <details className="relative">
          <summary className={cn(buttonVariants({ variant: "outline", size: "sm" }), "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
            <FolderPlus className="h-4 w-4" /> Nieuwe map
          </summary>
          <form action={nieuweMap} className="absolute right-0 z-20 mt-2 flex w-72 gap-2 rounded-lg border border-ink-200 bg-white p-3 shadow-lg">
            <input type="hidden" name="pad" value={pad} />
            <input name="naam" required autoFocus placeholder="Naam van de map" className="h-8 flex-1 rounded-md border border-ink-200 px-2 text-sm" />
            <button className={buttonVariants({ size: "sm" })}>Maak</button>
          </form>
        </details>
        <details className="relative">
          <summary className={cn(buttonVariants({ size: "sm" }), "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
            <Upload className="h-4 w-4" /> Uploaden
          </summary>
          <form action={uploadNaarMap} className="absolute right-0 z-20 mt-2 w-80 space-y-2 rounded-lg border border-ink-200 bg-white p-3 shadow-lg">
            <input type="hidden" name="pad" value={pad} />
            <input name="file" type="file" multiple required className="block w-full text-sm" />
            <p className="text-xs text-ink-400">Komt in {pad || "de hoofdmap van OneDrive"}. Bestaat de naam al, dan krijgt hij een nummer — er wordt nooit iets overschreven.</p>
            <button className={buttonVariants({ size: "sm" })}>Uploaden</button>
          </form>
        </details>
        </>}
      </div>

      {sp.geupload && Number(sp.geupload) > 0 && (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-800">
          {sp.geupload} bestand{sp.geupload === "1" ? "" : "en"} geüpload naar OneDrive.
        </p>
      )}
      {sp.map && <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-800">Map aangemaakt.</p>}
      {sp.fout && (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">Niet gelukt: {sp.fout}</p>
      )}

      {!lijst.ok ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
          Kon de map niet lezen: {lijst.error}
        </p>
      ) : items.length === 0 ? (
        <p className="py-16 text-center text-sm text-ink-400">{sp.q ? "Niets gevonden in deze map." : "Deze map is leeg."}</p>
      ) : (
          <div className="overflow-hidden rounded-xl border border-ink-200 bg-white">
            <div className="grid grid-cols-[minmax(0,1fr)_auto_1rem] gap-4 border-b border-ink-100 bg-ink-50/60 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-ink-400">
              <span>Naam</span>
              <span className="text-right">Inhoud</span>
              <span />
            </div>
            <ul className="divide-y divide-ink-100">
              {items.map((it: DriveItem) => {
                const { Icon, kleur } = icoon(it);
                const extern = !it.isFolder;
                const rij = (
                  <>
                    <span className="flex min-w-0 items-center gap-3">
                      <Icon className={cn("h-5 w-5 shrink-0", kleur)} strokeWidth={1.75} />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-medium text-ink-900" title={it.name}>{it.name}</span>
                      </span>
                    </span>
                    <span className="text-right text-xs tabular-nums text-ink-400">
                      {it.isFolder
                        ? it.childCount == null ? "" : `${it.childCount} ${it.childCount === 1 ? "item" : "items"}`
                        : grootte(it.size)}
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
                      <Link href={href([pad, it.name].filter(Boolean).join("/"))} className={cls}>{rij}</Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
      )}
    </div>
  );
}
