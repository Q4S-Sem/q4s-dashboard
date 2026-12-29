import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Award, Briefcase, Building2, Cloud, FileSignature, FileText, Handshake, Landmark, Lightbulb, Search, Trash2, TrendingUp, type LucideIcon } from "lucide-react";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { canAccessPath } from "@/components/nav";
import { buttonVariants } from "@/components/ui/button";
import { LIJST_ICOON } from "@/components/ui/lijst";
import { explorerConfig } from "@/lib/cloud";
import { db } from "@/lib/db";
import { KENNIS_MAPPEN, NOTITIES } from "@/lib/kennis";
import { zoekKennis } from "@/lib/kennis-db";
import { authRequired, currentUser, isAdminSession } from "@/lib/session";
import { formatDate } from "@/lib/utils";
import { haalEruit } from "./actions";
import { KopieerVoorClaude, MapBijwerken, Onthouden } from "./BreinKnoppen";

// Het bedrijfsbrein: de tekst van de belangrijke OneDrive-bestanden, doorzoekbaar op één
// plek. Kost geen AI-tegoed: Claude leest mee via het eigen abonnement.

export const metadata = { title: "Bedrijfsbrein" };
export const dynamic = "force-dynamic";

const ICOON: Record<string, LucideIcon> = {
  klanten: Building2, projecten: Briefcase, kwaliteit: Award, werving: Handshake, offertes: FileText,
  contracten: FileSignature, tarieven: TrendingUp, bedrijf: Landmark, notities: Lightbulb,
};
const PER_LIJST = 500;
const bestanden = (n: number) => `${n.toLocaleString("nl-NL")} ${n === 1 ? "document" : "documenten"}`;
const mapVan = (pad: string) => pad.split("/").slice(1, -1).join(" › ");

export default async function BreinPagina({ searchParams }: { searchParams: Promise<{ q?: string; map?: string; fout?: string }> }) {
  const sp = await searchParams;
  const user = await currentUser();
  if (!user && authRequired()) redirect("/login");
  if (!canAccessPath("/data", user)) redirect("/");
  const beheer = await isAdminSession();
  const mappen = [...KENNIS_MAPPEN, NOTITIES].filter((m) => beheer || !m.beheer);
  const ids = mappen.map((m) => m.id);
  const vraag = (sp.q ?? "").trim().slice(0, 500);
  const gekozen = mappen.find((m) => m.id === sp.map);

  const zichtbaar = { uitgesloten: false, map: { in: ids } };
  const [tellers, scans, laatste, gevonden, lijst, onedrive] = await Promise.all([
    db.kennisDocument.groupBy({ by: ["map"], where: { ...zichtbaar, tekens: { gt: 0 } }, _count: true }),
    db.kennisDocument.count({ where: { ...zichtbaar, tekens: 0 } }),
    db.kennisDocument.aggregate({ where: zichtbaar, _max: { updatedAt: true } }),
    vraag ? zoekKennis(vraag, ids) : [],
    gekozen && !vraag
      ? db.kennisDocument.findMany({ where: { uitgesloten: false, map: gekozen.id }, orderBy: [{ pad: "asc" }], take: PER_LIJST })
      : [],
    canAccessPath("/data/cloud", user) ? explorerConfig() : null,
  ]);
  const aantal = (id: string) => tellers.find((t) => t.map === id)?._count ?? 0;
  const totaal = tellers.reduce((s, t) => s + t._count, 0);
  const label = (id: string) => mappen.find((m) => m.id === id)?.label ?? id;

  const voorClaude = `Beantwoord mijn vraag alleen met de Q4S-bronnen hieronder. Noem bij elk feit het bronnummer. Staat het antwoord er niet in, zeg dat dan.

Vraag: ${vraag}

${gevonden.slice(0, 8).map((v, i) => `[${i + 1}] ${v.naam} (${v.pad}, ${formatDate(v.gewijzigd)})\n${v.tekst}`).join("\n\n")}`;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">Bedrijfsbrein</h1>
          <p className="text-[13px] text-ink-500">
            {bestanden(totaal)}
            {laatste._max.updatedAt && ` · bijgewerkt ${formatDate(laatste._max.updatedAt)}`}
          </p>
        </div>
        {onedrive && (
          <Link href="/data/onedrive" className={buttonVariants({ variant: "ghost" })}>
            <Cloud /> OneDrive openen
          </Link>
        )}
        {beheer && <MapBijwerken />}
        <Onthouden open={sp.fout === "leeg"} />
      </header>

      <form method="get" role="search" className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-ink-400" />
        <input
          type="search"
          name="q"
          defaultValue={vraag}
          maxLength={500}
          aria-label="Zoek in het bedrijfsbrein"
          placeholder="Wat wil je weten? Bijv. tarief Hollandia, VG-beleid of voorwaarden Huisman"
          className="h-14 w-full rounded-xl border border-ink-200 bg-white pr-28 pl-12 text-base text-ink-900 placeholder:text-ink-400 focus:border-ink-400 focus:ring-2 focus:ring-ink-100 focus:outline-none"
        />
        <button className={buttonVariants({ className: "absolute top-1/2 right-2.5 -translate-y-1/2" })}>Zoek</button>
      </form>

      {vraag ? (
        <section aria-label="Resultaten" className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <Terug />
            <p className="mr-auto text-[13px] text-ink-600">{gevonden.length ? `De ${gevonden.length} beste bronnen` : "Niets gevonden. Probeer andere of minder woorden."}</p>
            {gevonden.length > 0 && <KopieerVoorClaude tekst={voorClaude} />}
          </div>
          <ol className="space-y-2">
            {gevonden.map((v) => (
              <li key={v.id}>
                <details className="group rounded-xl border border-ink-200 bg-white">
                  <summary className="cursor-pointer list-none rounded-xl p-4 hover:bg-ink-50 [&::-webkit-details-marker]:hidden">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <strong className="text-sm font-semibold text-ink-900 [overflow-wrap:anywhere]">{v.naam}</strong>
                      <span className="text-[12.5px] text-ink-500">{[label(v.map), mapVan(v.pad), formatDate(v.gewijzigd)].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-ink-600 group-open:hidden">{v.tekst}</span>
                  </summary>
                  <p className="border-t border-ink-100 p-4 text-[13px] leading-relaxed whitespace-pre-wrap text-ink-800 [overflow-wrap:anywhere]">{v.tekst}</p>
                </details>
              </li>
            ))}
          </ol>
        </section>
      ) : gekozen ? (
        <section aria-label={gekozen.label} className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <Terug />
            <h2 className="text-base font-semibold text-ink-900">{gekozen.label}</h2>
          </div>
          {lijst.length === 0 && <p className="py-12 text-center text-sm text-ink-500">Nog niets in deze map.</p>}
          {lijst.length === PER_LIJST && <p className="text-[13px] text-ink-500">De eerste {PER_LIJST}. Gebruik de zoekbalk voor de rest.</p>}
          <ul className="divide-y divide-ink-100 rounded-xl border border-ink-200 empty:hidden">
            {lijst.map((d) => (
              <li key={d.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink-900" title={d.naam}>{d.naam}</span>
                  <span className="block truncate text-[12px] text-ink-500">{d.map === NOTITIES.id ? "Zelf toegevoegd" : mapVan(d.pad) || "Hoofdmap"}</span>
                </span>
                {d.tekens === 0 && <span className="shrink-0 text-[12px] font-medium text-amber-700">Scan, geen tekst</span>}
                <span className="shrink-0 text-[12px] text-ink-500 max-sm:hidden">{formatDate(d.gewijzigd)}</span>
                {beheer && (
                  <ConfirmSubmit
                    action={haalEruit}
                    id={d.id}
                    trigger="icon"
                    icon={<Trash2 />}
                    iconClassName={LIJST_ICOON}
                    message={`“${d.naam}” uit het brein halen?`}
                    description="De tekst verdwijnt en het bestand komt bij bijwerken niet terug. In OneDrive verandert niets."
                    confirmLabel="Eruit halen"
                  >
                    Eruit halen
                  </ConfirmSubmit>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <>
          <section aria-label="Onderwerpen" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {mappen.map((m) => {
              const Icoon = ICOON[m.id];
              return (
                <Link key={m.id} href={`/data?map=${m.id}`} className="flex items-start gap-4 rounded-xl border border-ink-200 p-5 transition-colors hover:border-ink-400">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600"><Icoon aria-hidden className="h-5 w-5" /></span>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold text-ink-900">{m.label}</span>
                    <span className="block text-[13px] text-ink-500">{m.uitleg}</span>
                    <span className="mt-2 block text-[13px] font-medium text-ink-700">{bestanden(aantal(m.id))}</span>
                  </span>
                </Link>
              );
            })}
          </section>
          {scans > 0 && <p className="text-[13px] text-ink-500">{bestanden(scans)} {scans === 1 ? "is een scan" : "zijn scans"} zonder leesbare tekst en {scans === 1 ? "telt" : "tellen"} niet mee.</p>}
        </>
      )}
    </div>
  );
}

const Terug = () => (
  <Link href="/data" className={buttonVariants({ variant: "ghost", size: "sm" })}>
    <ArrowLeft /> Alle onderwerpen
  </Link>
);
