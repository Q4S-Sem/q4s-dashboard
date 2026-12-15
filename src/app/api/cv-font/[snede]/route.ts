import { requireApiSession } from "@/lib/api-auth";
import { CV_SNEDES, type CvSnede } from "@/lib/cv-assets";
import { leesHuisstijlFont } from "@/lib/cv-systeemfonts";

/**
 * Eén snede van de CV-huisstijlfonts, gelezen van de machine waar de app op
 * draait (`C:/Windows/Fonts`).
 *
 * WAAROM DEZE ROUTE BESTAAT. De CV-editor maakt de PDF in de browser — v2 is
 * alleen-lezen, dus de bewerkte CV-JSON kán niet naar een render-route (zie
 * cv-pdf-browser.ts). Die browser moet dus exact dezelfde lettertype-bytes
 * insluiten als de server, anders breken de regels in het voorbeeld ergens
 * anders af dan in de PDF die de klant krijgt. Omdat de .ttf's niet in `public/`
 * mogen staan (Microsoft-fonts, openbare repo — zie cv-assets.ts), is dit de
 * enige plek waar de browser ze vandaan kan halen.
 *
 * Staan de bestanden er niet (Vercel, Linux), dan geeft dit een 404 en valt de
 * browser net als de server terug op Inter uit `public/fonts/`. Allebei dezelfde
 * terugval, dus de twee PDF's blijven gelijk.
 *
 * ACHTER DE LOGIN. Het gaat om bestanden van Microsoft; alleen de eigen
 * back-office mag erbij, net als bij de andere bestand-routes. Zie het
 * eindrapport bij de livegang: op Linux hoort hier een open look-alike (Barlow,
 * OFL) te staan in plaats van deze route.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/cv-font/[snede]">) {
  const gate = await requireApiSession();
  if (gate) return gate;

  const { snede } = await ctx.params;
  if (!CV_SNEDES.includes(snede as CvSnede)) {
    return new Response("Onbekende snede", { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const bytes = leesHuisstijlFont(snede as CvSnede);
  if (!bytes) {
    // Geen huisstijlfont op deze machine — de browser pakt dan Inter.
    return new Response("Niet op deze machine", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "font/ttf",
      // `private`: wél in de browsercache (de editor haalt ze bij elk voorbeeld
      // op), nooit in een gedeelde cache onderweg.
      "Cache-Control": "private, max-age=86400",
    },
  });
}
