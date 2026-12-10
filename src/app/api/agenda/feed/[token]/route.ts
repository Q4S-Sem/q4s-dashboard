import { isFullAccess } from "@/components/nav";
import { sessionSigningSecret } from "@/lib/auth-policy";
import {
  FEED_DAGEN_TERUG,
  FEED_DAGEN_VOORUIT,
  feedItems,
  naarIcs,
  userIdUitFeedToken,
} from "@/lib/agenda-feed";
import { zichtbareLagen } from "@/lib/agenda-lagen";
import { dashboardBaseUrl } from "@/lib/public-api";
import { clientIp, rateLimited } from "@/lib/ratelimit";
import { userById } from "@/lib/session";
import { agendaData } from "@/app/(app)/agenda/lagen-data";

/**
 * DE TELEFOONFEED: `GET /api/agenda/feed/<userId>.<hmac>.ics`
 *
 * Een persoonlijke, geheime agenda-URL om op je telefoon (iPhone/Android) of in
 * Outlook te abonneren. Publiek bereikbaar — een agenda-app stuurt geen cookies
 * mee — maar alleen met het ondertekende token uit `src/lib/agenda-feed.ts`.
 *
 * Harde regels:
 *  - ALLEEN LEZEN. Deze route doet geen enkele schrijfactie; `agendaData` leest
 *    en rekent, niets meer.
 *  - Geen geld: de gevoelige lagen (facturen, freelancers betalen) gaan er
 *    nooit in, ook niet voor een beheerder.
 *  - Alleen de lagen die bij de werkplekken van deze gebruiker horen
 *    (`allowedHubs`), en persoonsgegevens zo kort als het kan ("Jan B.").
 *  - Gedeactiveerde gebruiker → 404; zijn link doet dan niets meer.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NIET_GEVONDEN = { status: 404, headers: { "Cache-Control": "no-store" } } as const;

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  // De URL is geheim, dus niemand hoort hem te raden: een ruime limiet per IP
  // (een telefoon vraagt hem één keer per kwartier op) houdt proberen af.
  if (rateLimited(`agenda-feed:${await clientIp()}`, 60, 60_000)) {
    return new Response("Te veel verzoeken", { status: 429, headers: { "Cache-Control": "no-store" } });
  }

  const { token } = await ctx.params;
  const userId = userIdUitFeedToken(token, sessionSigningSecret());
  if (!userId) return new Response("Niet gevonden", NIET_GEVONDEN);

  const gebruiker = await userById(userId);
  if (!gebruiker) return new Response("Niet gevonden", NIET_GEVONDEN);

  const nu = new Date();
  const vanaf = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - FEED_DAGEN_TERUG);
  const tot = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() + FEED_DAGEN_VOORUIT + 1);

  // `outlook: false` — de feed abonneer je júist IN Outlook; die afspraken
  // terugsturen zou ze op je telefoon dubbel zetten.
  const { items } = await agendaData(vanaf, tot, nu, { gebruiker, outlook: false });
  const mag = zichtbareLagen(isFullAccess(gebruiker) ? null : gebruiker.allowedHubs);
  const ics = naarIcs(feedItems(items, mag), {
    basisUrl: dashboardBaseUrl(),
    nu,
    naam: "Q4S agenda",
  });

  return new Response(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="q4s-agenda.ics"',
      // Niet in een CDN of browsercache: de agenda verandert met het werk mee,
      // en dit is een persoonlijke URL.
      "Cache-Control": "private, no-store, max-age=0",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
