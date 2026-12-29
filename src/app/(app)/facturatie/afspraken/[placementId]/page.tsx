import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText } from "lucide-react";
import { Initiaal } from "@/components/ui/lijst";
import { echteFacturatie } from "@/lib/livegang";
import { Actie, BronSchakelaar, Melding, TestmodusBalk, bronHref } from "../../TestBron";
import { echtDossier, testDossier } from "../data";
import { ymd } from "@/lib/week-nav";
import { Schakelaar } from "../Schakelaar";
import { AfspraakForm } from "./AfspraakForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Afspraken" };

/** Facturatie › Afspraken › één persoon: alles invullen waar de facturatie mee rekent. */
export default async function AfspraakPage({
  params,
  searchParams,
}: {
  params: Promise<{ placementId: string }>;
  searchParams: Promise<{ bron?: string; bewaard?: string }>;
}) {
  const { placementId } = await params;
  const sp = await searchParams;
  const echt = echteFacturatie(sp.bron);
  const d = echt ? await echtDossier(placementId) : testDossier(placementId);
  if (!d) notFound();
  const klant = d.klanten.find((k) => k.id === d.clientId);

  return (
    <div className="space-y-4">
      <Link href={bronHref("/facturatie/afspraken", false, { bron: sp.bron })} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-500 hover:text-ink-900">
        <ArrowLeft className="h-3.5 w-3.5" /> Alle afspraken
      </Link>
      <div className="flex flex-wrap items-center gap-3.5">
        <Initiaal naam={d.naam} groot />
        <div className="min-w-0">
          <h1 className="truncate text-[22px] font-bold tracking-[-0.025em] text-ink-900">{d.naam}</h1>
          <p className="text-[13px] text-ink-500">{[d.velden.title, klant?.naam ?? "nog geen klant"].join(" · ")}</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {["ACTIVE", "INCOMPLETE"].includes(d.status) && (
            <Schakelaar id={d.id} naam={d.naam} startDate={d.velden.startDate} endDate={d.velden.endDate || null} vandaag={ymd(new Date())} echt={echt} />
          )}
          <Actie href={echt ? `/facturatie?persoon=${encodeURIComponent(d.naam)}` : null}>Zijn weken</Actie>
          <Actie href={echt ? `/plaatsingen/${d.id}/documenten` : null}>
            <FileText className="h-3.5 w-3.5" /> Contract en documenten
          </Actie>
          <BronSchakelaar basePath={`/facturatie/afspraken/${placementId}`} echt={echt} />
        </div>
      </div>

      {!echt && <TestmodusBalk />}
      {sp.bewaard && <Melding toon="groen">Opgeslagen. De nieuwe afspraken gelden voor alle weken die nog niet gefactureerd zijn.</Melding>}
      {d.concepten.length > 0 && (
        <Melding toon="oranje">
          {d.concepten.length === 1 ? "Deze conceptfactuur is" : "Deze conceptfacturen zijn"} al gemaakt en {d.concepten.length === 1 ? "verandert" : "veranderen"} niet mee:{" "}
          {d.concepten.map((c, i) => (
            <span key={c.id}>
              {i > 0 && ", "}
              <Link href={`/facturatie/verkoop/${c.id}`} className="font-semibold underline underline-offset-2">{c.nummer}</Link>
            </span>
          ))}
          .
        </Melding>
      )}

      <AfspraakForm key={d.versie} d={d} echt={echt} />
    </div>
  );
}
