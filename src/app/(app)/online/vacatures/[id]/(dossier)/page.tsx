import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, PencilLine } from "lucide-react";
import { Kpi, KpiStrook, Sectie } from "@/components/ui/lijst";
import { StatusBadge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { VACANCY_RELEVANCE, labelFor, DISCIPLINES } from "@/lib/domain";
import { STAPPEN, TEKST_SECTIES, klaarAantal } from "@/lib/online-flow";
import { regels } from "@/lib/vacature-teksten";
import { formatDate } from "@/lib/utils";
import { getVacatureDossier, rijVan } from "./data";

// ---------------------------------------------------------------------------
// Tabblad 1 van 4 — GEGEVENS: waar de vacature over gaat. De cijfers bovenaan,
// dan wat we van de opdrachtgever kregen (werkzaamheden, eisen, pré,
// certificaten) en onderaan de tekst zoals hij binnenkwam. De vaste gegevens
// (opdrachtgever, plaats, tarief, werving) staan in de rail rechts.
// ---------------------------------------------------------------------------

export default async function VacatureGegevensPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getVacatureDossier(id);
  if (!d) notFound();

  const klaar = klaarAantal(rijVan(d));
  const t = d.werkTekst;
  const blokken: { titel: string; regels: string[] }[] = [
    { titel: "Werkzaamheden", regels: regels(t.werkzaamheden) },
    { titel: "Functie-eisen", regels: regels(t.eisen) },
    { titel: "Pré", regels: regels(t.pre) },
    { titel: "Vereiste certificaten", regels: regels(d.certificaten) },
  ].filter((b) => b.regels.length > 0);

  const alleDetails: [string, React.ReactNode][] = [
    ["Vakgebied", d.discipline ? labelFor(DISCIPLINES, d.discipline) : null],
    ["Gevraagde ervaring", d.ervaring],
    ["Opleidingsniveau", d.opleiding],
    ["Aangemaakt", formatDate(d.aangemaakt)],
    ["Binnengekomen via", d.bron],
    ["Relevantie", d.relevantie ? <StatusBadge options={VACANCY_RELEVANCE} value={d.relevantie} /> : null],
  ];
  const details = alleDetails.filter(([, waarde]) => waarde !== null && waarde !== "");

  return (
    <div className="space-y-6">
      <KpiStrook>
        <Kpi
          label="Stappen klaar"
          waarde={`${klaar} van ${STAPPEN.length}`}
          sub="vacature · tekst · website · social"
          leeg={klaar === 0}
        />
        <Kpi
          label="Website-tekst"
          waarde={`${d.websiteGevuld} van ${TEKST_SECTIES}`}
          sub="secties op q4s.nl gevuld"
          leeg={d.websiteGevuld === 0}
        />
        <Kpi label="Bekeken" waarde={String(d.bekeken)} sub="op de vacaturepagina" leeg={d.bekeken === 0} />
        <Kpi
          label="Sollicitaties"
          waarde={String(d.sollicitaties)}
          sub={d.posities > 1 ? `voor ${d.posities} posities` : "via de website"}
          leeg={d.sollicitaties === 0}
        />
      </KpiStrook>

      {details.length > 0 && (
        <Sectie titel="De opdracht">
          <dl className="grid gap-px overflow-hidden rounded-[10px] border border-ink-200 bg-ink-200 sm:grid-cols-2">
            {details.map(([label, waarde]) => (
              <div key={label} className="bg-white px-4 py-3">
                <dt className="text-[12px] font-semibold text-ink-500">{label}</dt>
                <dd className="mt-0.5 text-[13.5px] break-words text-ink-900">{waarde}</dd>
              </div>
            ))}
          </dl>
        </Sectie>
      )}

      {blokken.length > 0 ? (
        blokken.map((b) => (
          <Sectie key={b.titel} titel={b.titel} aantal={b.regels.length}>
            <ul className="space-y-1.5 rounded-[10px] border border-ink-200 bg-white px-4 py-3">
              {b.regels.map((r, i) => (
                <li key={i} className="flex gap-2.5 text-[13.5px] leading-relaxed text-ink-800">
                  <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-ink-400" />
                  {r}
                </li>
              ))}
            </ul>
          </Sectie>
        ))
      ) : (
        <Sectie titel="Wat de opdrachtgever vraagt">
          <div className="rounded-[10px] border border-dashed border-ink-200 px-4 py-6 text-center text-[13px] text-ink-500">
            Nog geen werkzaamheden of eisen vastgelegd.
            {d.dealId && (
              <>
                {" "}
                <Link href={`/online/vacatures/${d.dealId}/bewerken`} className="font-semibold text-ink-700 underline">
                  Vul ze aan bij de vacature
                </Link>
                .
              </>
            )}
          </div>
        </Sectie>
      )}

      {d.relevantieReden && (
        <Sectie titel="Onderbouwing relevantie">
          <p className="rounded-[10px] border border-ink-200 bg-white px-4 py-3 text-[13.5px] whitespace-pre-wrap text-ink-700">
            {d.relevantieReden}
          </p>
        </Sectie>
      )}

      {t.ruweTekst && (
        <details className="group rounded-[10px] border border-ink-200 bg-white">
          <summary className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3 text-[14px] font-bold text-ink-900">
            Originele tekst zoals binnengekomen
            <span className="text-[12.5px] font-medium text-ink-400 group-open:hidden">tonen</span>
            <span className="hidden text-[12.5px] font-medium text-ink-400 group-open:inline">verbergen</span>
          </summary>
          <p className="border-t border-ink-100 px-4 py-3 text-[13px] whitespace-pre-wrap text-ink-700">{t.ruweTekst}</p>
        </details>
      )}

      {/* De volgende stap in de flow: hier maak je de tekst. */}
      <div className="flex justify-end">
        <Link href={`/online/vacatures/${d.id}/tekst`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          <PencilLine className="h-4 w-4" /> Naar de tekst <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
