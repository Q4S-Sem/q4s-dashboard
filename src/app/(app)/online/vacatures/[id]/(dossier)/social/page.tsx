import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Image as ImageIcon, Megaphone, PencilLine, Send } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Sectie } from "@/components/ui/lijst";
import { KopieerKnop } from "@/components/ui/kopieer-knop";
import { Actie } from "@/app/(app)/facturatie/TestBron";
import { GepostKnop } from "./GepostKnop";
import { SOCIAL_PLATFORMS, SOCIAL_POST_STATUSES } from "@/lib/domain";
import { getCompanySettings } from "@/lib/settings";
import { cardDefaultsFromVacancy, cardToParams } from "@/lib/linkedin-card";
import { buildLinkedinPost, eersteReactie, hookOpties, postLength, LINKEDIN_MAX } from "@/lib/linkedin-template";
import { BINNENKORT } from "@/lib/online-flow";
import { postInput } from "@/lib/vacature-teksten";
import { formatDate } from "@/lib/utils";
import { getVacatureDossier } from "../data";

// ---------------------------------------------------------------------------
// Tabblad 4 van 4 — SOCIAL: de LinkedIn-post van deze vacature met de
// afbeelding in Q4S-huisstijl ernaast, klaar om te kopiëren en te plaatsen.
// Tekst en afbeelding komen uit de bestaande bouwstenen (linkedin-template +
// linkedin-card/-og), dus ze zien er precies zo uit als in de LinkedIn-studio.
// Instagram en TikTok staan als grijze kaarten in beeld.
//
// "Gepost" vinkt af dat de post op LinkedIn staat (dezelfde `markeerGepost` als
// de studio) — er gaat nooit iets automatisch naar LinkedIn; plaatsen doe je
// zelf met "Open LinkedIn".
// ---------------------------------------------------------------------------

export const dynamic = "force-dynamic";

/** Vaste startfoto per vacature, zodat twee posts niet dezelfde foto krijgen. */
const fotoVan = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 0);

export default async function VacatureSocialPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [d, settings] = await Promise.all([getVacatureDossier(id), getCompanySettings()]);
  if (!d) notFound();

  const t = d.werkTekst;
  const input = postInput(t, settings.companyName || "Q4S");
  // Dezelfde openingszin als waarmee het tabblad Tekst opent; daar kies je een
  // andere. Hier gaat het om kopiëren en plaatsen.
  const post = buildLinkedinPost(input, { hook: hookOpties(input)[0], linksInReactie: true });
  const reactie = eersteReactie(input);
  const tekens = postLength(post);
  // Al afgevinkt? Dan de datum van die geplaatste LinkedIn-post.
  const linkedinGepostOp =
    d.posts.find((p) => p.platform === "LINKEDIN" && p.status === "PUBLISHED")?.gepostOp ?? null;

  const kaart = {
    ...cardDefaultsFromVacancy({
      title: t.functie,
      discipline: d.discipline,
      location: t.plaats,
      employmentType: t.dienstverband,
      salary: t.vergoeding,
      responsibilities: t.werkzaamheden,
      summary: t.samenvatting,
      durationText: t.duur,
    }),
    foto: fotoVan(d.id),
  };
  const beeldUrl = `/website/linkedin-afbeelding/og?${cardToParams({ ...kaart, points: kaart.points.slice(0, 3) })}`;
  const afbeeldingHref = d.dealId ? `/online/vacatures/${d.dealId}/linkedin` : "/website/linkedin-afbeelding";

  return (
    <div className="space-y-5">
      {/* LinkedIn: tekst + afbeelding naast elkaar */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-4 py-3">
          <h2 className="flex items-center gap-2 text-[14px] font-bold text-ink-900">
            <Megaphone className="h-4 w-4 text-ink-400" /> LinkedIn
            <span className="font-medium text-ink-400">post + afbeelding</span>
          </h2>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <KopieerKnop text={post} label="Kopieer post" />
            <KopieerKnop text={reactie} label="Kopieer eerste reactie" variant="outline" />
            <a
              href="https://www.linkedin.com/company/q4s/"
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ExternalLink className="h-4 w-4" /> Open LinkedIn
            </a>
            {d.vacatureId ? (
              <GepostKnop vacatureId={d.vacatureId} tekst={post} gepostOp={linkedinGepostOp} />
            ) : (
              <Actie
                href={null}
                title="Afvinken kan zodra de vacature als website-vacature bestaat (Website → Concept) — de post hangt aan die vacature."
              >
                <Send className="h-4 w-4" /> Gepost
              </Actie>
            )}
          </div>
        </div>

        <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            <pre className="max-h-[520px] overflow-y-auto rounded-[10px] border border-ink-200 bg-white px-3.5 py-3 font-sans text-[13.5px] leading-relaxed whitespace-pre-wrap text-ink-800">
              {post}
            </pre>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 text-[12px] text-ink-400">
              <span className={tekens > LINKEDIN_MAX ? "font-semibold text-red-600" : undefined}>
                {tekens.toLocaleString("nl-NL")} / {LINKEDIN_MAX.toLocaleString("nl-NL")} tekens
              </span>
              <Link href={`/online/vacatures/${d.id}/tekst`} className="font-semibold text-ink-700 hover:underline">
                andere openingszin kiezen of aanpassen
              </Link>
            </div>
            <div className="mt-3 rounded-[10px] bg-ink-50 px-3.5 py-3">
              <p className="text-[12.5px] font-semibold text-ink-900">Eerste reactie (direct na het plaatsen)</p>
              <pre className="mt-1 font-sans text-[12.5px] whitespace-pre-wrap text-ink-600">{reactie}</pre>
            </div>
          </div>

          <div>
            <div className="overflow-hidden rounded-[10px] border border-ink-200 bg-ink-100">
              {/* eslint-disable-next-line @next/next/no-img-element -- eigen OG-route, niet via de Next-image-optimalisatie */}
              <img src={beeldUrl} alt={`LinkedIn-afbeelding ${kaart.title}`} className="block aspect-[4/5] w-full" />
            </div>
            <p className="mt-1.5 text-[12px] text-ink-400">
              Voorbeeld · 1080×1350. In de studio wordt de tekst op de afbeelding in het Engels gezet.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link href={afbeeldingHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <ImageIcon className="h-4 w-4" /> Afbeelding aanpassen
              </Link>
              {d.websiteStatus === "PUBLISHED" && d.vacatureId && (
                <Link href={`/website/linkedin?vac=${d.vacatureId}`} className={buttonVariants({ size: "sm" })}>
                  LinkedIn-studio
                </Link>
              )}
            </div>
            {d.websiteStatus !== "PUBLISHED" && (
              <p className="mt-2 text-[12px] text-ink-500">
                De studio (post, afbeelding en archief in één) kent alleen vacatures die online staan op q4s.nl.
              </p>
            )}
          </div>
        </div>
      </Card>

      {/* Wat er al voor deze vacature klaarstaat of gepost is */}
      {d.posts.length > 0 && (
        <Sectie titel="Posts van deze vacature" aantal={d.posts.length}>
          <ul className="divide-y divide-ink-100 overflow-hidden rounded-[10px] border border-ink-200 bg-white">
            {d.posts.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <StatusBadge options={SOCIAL_PLATFORMS} value={p.platform} />
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink-900">{p.titel}</span>
                <StatusBadge options={SOCIAL_POST_STATUSES} value={p.status} />
                <span className="text-[12.5px] text-ink-400">
                  {p.gepostOp ? formatDate(p.gepostOp) : <span className="text-ink-300">—</span>}
                </span>
                {p.tekst ? <KopieerKnop text={p.tekst} label="Kopieer" variant="outline" /> : <span className="w-[92px]" />}
              </li>
            ))}
          </ul>
        </Sectie>
      )}

      {d.linkedinTekst && (
        <Sectie titel="Klaargezette tekst bij de vacature">
          <div className="rounded-[10px] border border-ink-200 bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <PencilLine className="h-3.5 w-3.5 text-ink-400" />
              <span className="text-[12.5px] text-ink-500">Eerder voor deze vacature opgeslagen</span>
              <span className="ml-auto">
                <KopieerKnop text={d.linkedinTekst} label="Kopieer" variant="outline" />
              </span>
            </div>
            <pre className="mt-2 max-h-48 overflow-y-auto font-sans text-[12.5px] whitespace-pre-wrap text-ink-700">
              {d.linkedinTekst}
            </pre>
          </div>
        </Sectie>
      )}

      {/* De kanalen die er later bij komen */}
      <div className="grid gap-4 sm:grid-cols-2">
        {BINNENKORT.map((k) => (
          <Card key={k.id} className="border-dashed bg-ink-50/40">
            <div className="flex flex-wrap items-center gap-2 px-4 py-3">
              <h2 className="flex items-center gap-2 text-[14px] font-bold text-ink-400">
                <Megaphone className="h-4 w-4" /> {k.label}
              </h2>
              <span className="rounded-full bg-ink-100 px-1.5 py-px text-[10.5px] font-semibold text-ink-400 uppercase">
                binnenkort
              </span>
              <span className="ml-auto text-[12.5px] text-ink-400">nog niet aangesloten</span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
