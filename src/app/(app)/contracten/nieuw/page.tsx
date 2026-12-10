import { Fragment } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight, FileSignature, Receipt, BriefcaseBusiness, Trash2, FileCheck2, Send, Undo2, Upload,
  type LucideIcon,
} from "lucide-react";
import { db } from "@/lib/db";
import { cn, formatDate } from "@/lib/utils";
import { sinds } from "@/lib/lijst";
import { Initiaal, Pil, WeergavenLinks, LIJST_ICOON, LIJST_TABEL, LIJST_TD as TD, LIJST_TH as TH } from "@/components/ui/lijst";
import { TabelZoek } from "@/components/ui/tabel-zoek";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FASES, beginFase, faseToon, faseVan, type Fase } from "@/lib/contracten-lijst";
import { verwijderDoc, markeerVerstuurd, terugNaarKlaar, getekendTerug } from "../actions";

export const metadata = { title: "Nieuw contract" };
export const dynamic = "force-dynamic";

/** Het aantal kolommen — de uploadregel loopt er in één cel onderdoor. */
const KOLOMMEN = 6;

const SOORTEN: { href: string; titel: string; uitleg: string; volledig: string; icon: LucideIcon }[] = [
  {
    href: "/contracten/nieuw/overeenkomst",
    titel: "Overeenkomst van opdracht",
    uitleg: "ZZP of gedetacheerd — partijen, duur en tarieven",
    volledig:
      "Het contract met de opdrachtnemer: partijen, opdracht, duur en tarieven. Wordt opgeslagen en staat hieronder bij de opgestelde contracten.",
    icon: FileSignature,
  },
  {
    href: "/contracten/nieuw/offerte",
    titel: "Offerte",
    uitleg: "Voor een klant — inspecteur, locatie en tarieven",
    volledig: "Een offerte voor de klant met de inspecteur, locatie en tarieven.",
    icon: Receipt,
  },
  {
    href: "/contracten/nieuw/arbeidsovereenkomst",
    titel: "Arbeidsovereenkomst",
    uitleg: "Loondienst — salaris, proeftijd en verlof",
    volledig:
      "Voor iemand in loondienst: bepaalde of onbepaalde tijd, salaris, proeftijd en verlof. Controleert de wettelijke grenzen.",
    icon: BriefcaseBusiness,
  },
];

const FOUTEN: Record<string, string> = {
  bestand: "Kies het getekende bestand.",
  eigenaar: "Kies bij wie het pakket bewaard moet worden.",
  groot: "De bestanden zijn samen te groot.",
  pakket: "Deze bestanden konden niet samengevoegd worden — gebruik PDF, JPG of PNG.",
  onbekend: "Dit document bestaat niet meer.",
};

/**
 * Beginscherm: kies welk document je gaat invullen (de tegels bovenaan), en
 * werk de opgestelde stukken af — per fase van de ronde (concept → klaar om te
 * versturen → wacht op handtekening → getekend) in dezelfde tabelstijl als de
 * contractenlijst, met de acties in vaste cellen.
 */
export default async function NieuwContractPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; map?: string; consultantId?: string; placementId?: string; doc?: string; taal?: string; fout?: string }>;
}) {
  const sp = await searchParams;
  // Vanuit een persoon/plaatsing: direct naar de overeenkomst, voor-ingevuld.
  if (sp.consultantId || sp.placementId) {
    const q = new URLSearchParams();
    if (sp.consultantId) q.set("consultantId", sp.consultantId);
    if (sp.placementId) q.set("placementId", sp.placementId);
    redirect(`/contracten/nieuw/overeenkomst?${q.toString()}`);
  }
  // Oude links (toen Blanco/Timesheet hier zaten).
  const tl = sp.taal === "en" ? "&taal=en" : "";
  if (sp.doc === "urenstaat") redirect(`/contracten/blanco?doc=timesheet${tl}`);
  if (sp.doc === "persoonsgegevens" || sp.doc === "offerte") redirect(`/contracten/blanco?doc=${sp.doc}${tl}`);

  const q = sp.q?.trim() ?? "";
  const zoek = { contains: q, mode: "insensitive" as const };
  const contracten = await db.contract.findMany({
    where: q ? { OR: [{ contractorName: zoek }, { number: zoek }, { thirdParty: zoek }] } : undefined,
    orderBy: { updatedAt: "desc" },
    select: {
      id: true, number: true, contractorName: true, thirdParty: true, status: true, updatedAt: true, rateDay: true,
      sentAt: true, consultantId: true, signedDocumentId: true,
      consultant: { select: { firstName: true, lastName: true } },
    },
  });

  const docs = await db.docConcept.findMany({
    where: q ? { label: zoek } : undefined,
    orderBy: { updatedAt: "desc" },
    select: { id: true, soort: true, label: true, status: true, updatedAt: true, sentAt: true, signedHref: true, signedFor: true },
  });

  // Waar een getekend pakket bewaard kan worden: persoon (ZZP), medewerker of klant.
  const [personen, medewerkers, klanten] = await Promise.all([
    db.consultant.findMany({ orderBy: [{ firstName: "asc" }, { lastName: "asc" }], select: { id: true, firstName: true, lastName: true } }),
    db.employee.findMany({ where: { active: true }, orderBy: [{ firstName: "asc" }], select: { id: true, firstName: true, lastName: true } }),
    db.client.findMany({ orderBy: { companyName: "asc" }, select: { id: true, companyName: true } }),
  ]);
  const eigenaren = [
    ...personen.map((p) => ({ v: `consultant:${p.id}`, l: `Persoon · ${p.firstName} ${p.lastName}`.trim(), zoek: `${p.firstName} ${p.lastName}` })),
    ...medewerkers.map((e) => ({ v: `employee:${e.id}`, l: `Medewerker · ${e.firstName} ${e.lastName}`.trim(), zoek: `${e.firstName} ${e.lastName}` })),
    ...klanten.map((k) => ({ v: `client:${k.id}`, l: `Klant · ${k.companyName}`, zoek: k.companyName })),
  ];
  /** Beste gok voor "bewaren bij" op basis van het label (klant- of persoonsnaam). */
  const raad = (label: string, soort: "client" | "employee") =>
    eigenaren.find((e) => e.v.startsWith(soort) && e.zoek.trim() && label.toLowerCase().includes(e.zoek.toLowerCase().trim()))?.v ?? "";

  // Eén lijst: overeenkomsten (Contract) + opgeslagen offertes/arbeidsovereenkomsten.
  const rijen = [
    ...contracten.map((c) => ({
      id: c.id,
      doc: false,
      href: `/contracten/${c.id}`,
      Icon: FileSignature,
      soortLabel: "Overeenkomst van opdracht",
      titel: c.contractorName,
      sub: [c.number, c.thirdParty, c.rateDay].filter(Boolean).join(" · "),
      fase: faseVan(c.status),
      sentAt: c.sentAt,
      signedHref: c.signedDocumentId ? `/api/documents/${c.signedDocumentId}` : null,
      signedFor: c.consultant ? `${c.consultant.firstName} ${c.consultant.lastName}` : null,
      eigenaar: c.consultantId ? `consultant:${c.consultantId}` : "",
      datum: c.updatedAt,
    })),
    ...docs.map((d) => ({
      id: d.id,
      doc: true,
      href: `/contracten/nieuw/${d.soort}?doc=${d.id}`,
      Icon: d.soort === "offerte" ? Receipt : BriefcaseBusiness,
      soortLabel: d.soort === "offerte" ? "Offerte" : "Arbeidsovereenkomst",
      titel: d.label,
      sub: "",
      fase: faseVan(d.status),
      sentAt: d.sentAt,
      signedHref: d.signedHref,
      signedFor: d.signedFor,
      eigenaar: raad(d.label, d.soort === "offerte" ? "client" : "employee"),
      datum: d.updatedAt,
    })),
  ].sort((x, y) => y.datum.getTime() - x.datum.getTime());

  const telling = (f: Fase) => rijen.filter((r) => r.fase === f).length;
  const map = beginFase(sp.map, telling);
  const huidige = FASES.find((f) => f.id === map)!;
  const zichtbaar = rijen.filter((r) => r.fase === map);

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      {/* Kop */}
      <div className="px-6 pt-6 pb-3.5">
        <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink-900">Nieuw contract</h1>
        <p className="mt-1 text-[13.5px] text-ink-500">
          Kies wat je opstelt — je begint altijd met een leeg formulier. Opslaan als concept of als klaar; hieronder vind
          je het terug en werk je het af tot het getekend is.
        </p>
      </div>

      {/* De drie keuzetegels: op één rij, gelijke hoogte. */}
      <div className="grid gap-2 px-6 pb-4 sm:grid-cols-3">
        {SOORTEN.map(({ href, titel, uitleg, volledig, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            title={volledig}
            className="group flex items-center gap-2.5 rounded-[10px] border border-ink-200 bg-white px-3 py-2.5 transition-colors hover:border-ink-900"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-ink-100 text-ink-600 transition-colors group-hover:bg-ink-200 [&_svg]:h-4 [&_svg]:w-4">
              <Icon />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold text-ink-900">{titel}</span>
              <span className="block truncate text-[11.5px] text-ink-400">{uitleg}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-ink-900" />
          </Link>
        ))}
      </div>

      {sp.fout && (
        <div className="px-6 pb-3">
          <p className="rounded-[10px] border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-[13px] font-semibold text-red-800">
            {FOUTEN[sp.fout] ?? "Uploaden mislukt."}
          </p>
        </div>
      )}

      {/* Werkbalk: de fases van de ronde, zoeken, en wat deze fase betekent. */}
      <div className="flex flex-wrap items-center gap-2.5 border-b border-ink-100 px-6 pb-3">
        <WeergavenLinks
          label="Opgestelde documenten"
          actief={map}
          opties={FASES.map((f) => ({
            id: f.id,
            label: f.label,
            aantal: telling(f.id),
            href: `/contracten/nieuw?map=${f.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
          }))}
        />
        <div className="w-full sm:w-72">
          <TabelZoek basePath="/contracten/nieuw" behoud={{ map }} q={q} placeholder="Zoek op naam, contractnummer of klant…" />
        </div>
        <p className="text-[12.5px] text-ink-500">{huidige.uitleg}</p>
      </div>

      {/* Lijst */}
      <div className="overflow-x-auto">
        <table className={LIJST_TABEL}>
          <thead>
            <tr>
              <th className={cn(TH, "pl-6")}>Document</th>
              <th className={TH}>Soort</th>
              <th className={TH}>Status</th>
              <th className={TH}>Bijgewerkt</th>
              <th className={cn(TH, "w-[138px]")}>Volgende stap</th>
              <th className={cn(TH, "w-[108px] pr-6")} />
            </tr>
          </thead>
          <tbody>
            {zichtbaar.map((r) => {
              const soort = r.doc ? "doc" : "contract";
              return (
                <Fragment key={r.id}>
                  <tr className="group hover:[&>td]:bg-ink-50">
                    <td className={cn(TD, "max-w-[360px] pl-6")}>
                      <Link href={r.href} className="flex items-center gap-2.5">
                        {/* Gekleurd blokje per bedrijf/persoon (deel vóór " — "), zoals in de andere lijsten. */}
                        <Initiaal naam={(r.titel || "Naamloos").split(" — ")[0]} />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-ink-900">{r.titel || "Naamloos"}</span>
                          {r.sub && <span className="block truncate text-[12px] font-medium text-ink-400">{r.sub}</span>}
                        </span>
                      </Link>
                    </td>
                    <td className={cn(TD, "text-ink-700")}>{r.soortLabel}</td>
                    <td className={TD}>
                      <span className="flex items-center gap-2">
                        <Pil toon={faseToon(r.fase)}>{huidige.label}</Pil>
                        {r.fase === "wacht" && r.sentAt && (
                          <span className="text-[12px] text-ink-400">verstuurd {formatDate(r.sentAt)}</span>
                        )}
                        {r.fase === "getekend" && r.signedFor && (
                          <span className="truncate text-[12px] text-ink-400">bij {r.signedFor}</span>
                        )}
                      </span>
                    </td>
                    <td className={cn(TD, "text-ink-500")} title={formatDate(r.datum)}>
                      {sinds(r.datum.toISOString())}
                    </td>
                    {/* Vaste cel: de stap die deze fase van je vraagt. */}
                    <td className={cn(TD, "w-[138px]")}>
                      {r.fase === "klaar" ? (
                        <form action={markeerVerstuurd}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="soort" value={soort} />
                          <SubmitButton variant="outline" size="sm" pendingLabel="…" title="Ik heb het verstuurd — wacht op handtekening">
                            <Send className="h-4 w-4" /> Verstuurd
                          </SubmitButton>
                        </form>
                      ) : r.fase === "wacht" ? (
                        <span className="text-[12px] text-ink-400">getekend terug ↓</span>
                      ) : null}
                    </td>
                    {/* Vaste cellen: ontbreekt een actie, dan blijft het vakje leeg. */}
                    <td className={cn(TD, "w-[108px] pr-6 text-right")}>
                      <span className="inline-grid grid-cols-3 gap-0.5">
                        {r.fase === "getekend" && r.signedHref ? (
                          <a
                            href={r.signedHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={LIJST_ICOON}
                            title="Getekend pakket openen"
                            aria-label="Getekend pakket openen"
                          >
                            <FileCheck2 />
                          </a>
                        ) : r.fase === "wacht" ? (
                          <form action={terugNaarKlaar}>
                            <input type="hidden" name="id" value={r.id} />
                            <input type="hidden" name="soort" value={soort} />
                            <button
                              type="submit"
                              className={LIJST_ICOON}
                              title="Toch nog niet verstuurd"
                              aria-label="Terug naar klaar om te versturen"
                            >
                              <Undo2 />
                            </button>
                          </form>
                        ) : (
                          <span />
                        )}
                        {r.doc ? (
                          <ConfirmSubmit
                            action={verwijderDoc}
                            id={r.id}
                            message="Dit document verwijderen?"
                            icon={<Trash2 />}
                            iconClassName={LIJST_ICOON}
                          >
                            Verwijderen
                          </ConfirmSubmit>
                        ) : (
                          <span />
                        )}
                        <Link href={r.href} title="Openen" aria-label="Openen" className={LIJST_ICOON}>
                          <ArrowRight />
                        </Link>
                      </span>
                    </td>
                  </tr>
                  {/* Verstuurd en nog niet terug: hier upload je het getekende pakket. */}
                  {r.fase === "wacht" && (
                    <tr>
                      <td colSpan={KOLOMMEN} className="border-b border-ink-100 bg-ink-50/60 px-6 py-2.5">
                        <form action={getekendTerug} className="flex flex-wrap items-end gap-3">
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="soort" value={soort} />
                          <label className="min-w-[16rem] flex-1 text-[12px] font-semibold text-ink-600">
                            Getekend exemplaar (+ bijlagen = één pakket)
                            <input
                              name="file"
                              type="file"
                              multiple
                              required
                              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/*"
                              className="mt-1 block w-full text-[13px] text-ink-700 file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-[13px] file:font-medium file:text-ink-800 file:ring-1 file:ring-ink-200"
                            />
                          </label>
                          <div className="min-w-[16rem] text-[12px] font-semibold text-ink-600">
                            Bewaren bij
                            <Select name="eigenaar" defaultValue={r.eigenaar} aria-label="Bewaren bij" className="mt-1">
                              <option value="">Kies persoon of klant…</option>
                              {eigenaren.map((e) => (
                                <option key={e.v} value={e.v}>{e.l}</option>
                              ))}
                            </Select>
                          </div>
                          <SubmitButton size="sm" pendingLabel="Pakket maken…">
                            <Upload className="h-4 w-4" /> Getekend terug
                          </SubmitButton>
                        </form>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {zichtbaar.length === 0 && (
          <p className="px-6 py-10 text-center text-[13.5px] text-ink-500">
            {q ? `Niets gevonden voor “${q}”.` : "Hier staat niets."}
          </p>
        )}
      </div>

      <div className="flex h-10 items-center px-6 text-[12.5px] text-ink-500">
        {zichtbaar.length} van {rijen.length}
        {rijen.length === 1 ? " document" : " documenten"}
        {q && ` · gezocht op “${q}”`}
      </div>
    </div>
  );
}
