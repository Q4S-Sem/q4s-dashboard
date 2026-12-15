// ---------------------------------------------------------------------------
// Links waarmee een MENS zelf contact opneemt: `mailto:` en `tel:`.
//
// Het dashboard mailt nooit uit zichzelf naar een klant, kandidaat of freelancer.
// "Herinneren" en "Versturen" betekenen hier: een concept KLAARZETTEN in de eigen
// mailclient, met onderwerp en tekst er al in — verzenden doet de mens zelf.
//
// Puur en zonder database, zodat dezelfde link overal uitkomt en te testen is.
// ---------------------------------------------------------------------------

/**
 * Hoeveel tekens de body hooguit mag zijn. Een `mailto:`-URL loopt in Outlook en
 * in oudere browsers vast rond de 2000 tekens; na het URL-coderen wordt elke
 * regelovergang 6 tekens (`%0D%0A`), dus we houden ruim marge.
 */
export const MAX_MAILTO_BODY = 1200;

/** Wat er onderaan komt als de tekst niet volledig in de link past. */
export const MAILTO_AFGEKAPT = "[…] — de volledige tekst staat in het dashboard.";

/** Lege/witruimte-waarde → null, zodat "geen adres" nooit als leeg adres doorgaat. */
function schoon(waarde: string | null | undefined): string | null {
  const s = (waarde ?? "").trim();
  return s === "" ? null : s;
}

/**
 * Kap de tekst af op een REGELGRENS, zodat een concept nooit midden in een zin
 * (of midden in een bedrag) stopt. Past alles, dan verandert er niets.
 */
export function kapAf(tekst: string, max: number = MAX_MAILTO_BODY): string {
  if (max <= 0) return MAILTO_AFGEKAPT;
  if (tekst.length <= max) return tekst;
  const ruimte = Math.max(0, max - MAILTO_AFGEKAPT.length - 2);
  const stuk = tekst.slice(0, ruimte);
  const grens = stuk.lastIndexOf("\n");
  const kop = (grens > 0 ? stuk.slice(0, grens) : stuk).trimEnd();
  return `${kop}\n\n${MAILTO_AFGEKAPT}`;
}

/**
 * Een `mailto:`-link met onderwerp en tekst er al in. Geen adres → null: de
 * aanroeper laat de knop dan uitstaan in plaats van een kapotte link te tonen.
 *
 * Regelovergangen worden CRLF (RFC 6068), anders plakken mailclients de alinea's
 * aan elkaar.
 */
export function mailtoHref(args: {
  to: string | null | undefined;
  subject?: string;
  body?: string;
  /** Mee in CC, bijv. de eigen administratie. Lege waarden vallen weg. */
  cc?: readonly (string | null | undefined)[];
}): string | null {
  const to = schoon(args.to);
  if (!to) return null;

  const velden: string[] = [];
  const cc = (args.cc ?? []).map(schoon).filter((x): x is string => x !== null);
  if (cc.length > 0) velden.push(`cc=${encodeURIComponent(cc.join(","))}`);
  const subject = schoon(args.subject);
  if (subject) velden.push(`subject=${encodeURIComponent(subject)}`);
  const body = schoon(args.body);
  if (body) {
    const crlf = kapAf(body).replace(/\r\n|\r|\n/g, "\r\n");
    velden.push(`body=${encodeURIComponent(crlf)}`);
  }

  // Het adres zelf hoort niet volledig ge-encodeerd te worden (@ en . blijven),
  // maar een spatie of accent in een adres moet wél weg.
  const adres = encodeURIComponent(to).replace(/%40/g, "@");
  return velden.length > 0 ? `mailto:${adres}?${velden.join("&")}` : `mailto:${adres}`;
}

/**
 * Een `tel:`-link. Telefoonnummers staan in het dossier zoals ze opgeschreven
 * zijn ("06 12 34 56 78", "+31 (0)10 - 123 45 67"); een telefoon wil alleen de
 * cijfers en een eventuele landcode. Geen cijfers → null.
 */
export function telHref(nummer: string | null | undefined): string | null {
  const ruw = schoon(nummer);
  if (!ruw) return null;
  // Een "(0)" na een landcode is de nationale nul — die hoort er internationaal
  // niet in en moet dus weg, niet blijven staan.
  const zonderNul = ruw.replace(/\(\s*0\s*\)/g, "");
  const plus = zonderNul.trimStart().startsWith("+");
  const cijfers = zonderNul.replace(/\D/g, "");
  if (cijfers === "") return null;
  return `tel:${plus ? "+" : ""}${cijfers}`;
}
