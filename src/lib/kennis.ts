// Het bedrijfsbrein: welke OneDrive-bestanden erin mogen en hoe de tekst wordt
// opgeschoond en geknipt. Puur (geen database), zodat browser én server dezelfde
// regels gebruiken. Alleen wat hieronder staat komt erin; al het andere niet.

export type KennisMap = { id: string; label: string; uitleg: string; beheer: boolean; bron: string[] };

/** `beheer` = alleen zichtbaar voor beheerders (prijzen, contracten, bedrijfsstukken). */
export const KENNIS_MAPPEN: KennisMap[] = [
  { id: "klanten", label: "Klanten", uitleg: "Klantdossiers en contactpersonen", beheer: false, bron: ["Q4S - Klantgegevens/"] },
  { id: "projecten", label: "Projecten", uitleg: "Projectdossiers, rapporten en procedures", beheer: false, bron: ["Q4S - Projecten/"] },
  { id: "kwaliteit", label: "Kwaliteit & veiligheid", uitleg: "ISO 9001, VCU, NEN 4400-1 en Wtta", beheer: false, bron: ["Q4S - Managementsysteem/"] },
  { id: "werving", label: "Vacatures & acquisitie", uitleg: "Vacatures en acquisitielijsten", beheer: false, bron: ["Q4S - Vacatures/", "Q4S - Gezamenlijke Actiepunten/"] },
  { id: "offertes", label: "Offertes", uitleg: "Verzonden en ontvangen aanbiedingen", beheer: true, bron: ["Q4S - Offertes & Voorstellen/"] },
  { id: "contracten", label: "Contracten", uitleg: "Afspraken met opdrachtgevers en sjablonen", beheer: true, bron: ["Q4S - Contracten & Overeenkomsten/Bedrijfsdocumenten/", "Q4S - Contracten & Overeenkomsten/Blanco Sjablonen/"] },
  { id: "tarieven", label: "Tarieven & omzet", uitleg: "Tarievenlijst en factuuroverzichten", beheer: true, bron: ["Q4S_Rates_", "factuuroverzicht/"] },
  { id: "bedrijf", label: "Bedrijf", uitleg: "KvK, certificaten en verzekeringen", beheer: true, bron: ["Bedrijf Documenten Q4S/"] },
];

/** Wat iemand zelf aan het brein vertelt; geen OneDrive-map. */
export const NOTITIES: KennisMap = { id: "notities", label: "Zelf verteld", uitleg: "Afspraken en weetjes van kantoor", beheer: false, bron: [] };

export const LEESBAAR = /\.(pdf|docx|xlsx|xlsm|xls|csv|txt)$/i;
export const MAX_TEKENS = 200_000;
/** Wijzig je het filter of `schoonTekst`, zet dit op nu: alles van daarvoor wordt opnieuw gelezen. */
export const REGELS_SINDS = new Date("2026-12-29T16:47:00Z");

// Oude versies geven verouderde antwoorden.
const OUD = /archief|prullenbak|old-dump|^\W*(old|oud)\b/i;
// Persoonsdossiers, privé- en bankstukken; ook als ze in een toegestane map staan.
const PRIVE = new RegExp(
  [
    "paspoo|passport|identiteit|legitimatie|rijbewijs|\\bid[ _-]?(kaart|card|bewijs)|\\bbsn\\b|geboorte",
    "loonstr|loonsta|loonheff|loonbel|looncumul|loonsom|salaris|salary|payslip|pensioen|grootboek|grbk|journaalpost",
    "wachtwoord|password|inlog|eherkenning|bankafschrift|\\bing[ -]bank|g-rekening \\d|dividend|notaris|(^|[^a-z])ubo([^a-z]|$)|herkomst eigen|uitgetreden|auto gegevens",
    "(^|[^a-z])cv([^a-z]|$)|curriculum|resume|diploma|oogtest|eye ?test|vil-vcu|\\bhvk\\b|personeels kwalificaties",
    "dossier uitzendkracht|aanvraag, selectie|register werkzame|evaluatie register|ongeval|verzuim|ziekte|medisch|medical",
    "timesheet|tijdlijst|urenstaat|urenregistratie|^kandidaten|biosheet|bcard|pasje|persoons ?dossier|\\(compleet\\)|team for offshore|reactie vcu audit|nen 4400 - 5-11|nen4400 2025",
  ].join("|"),
  "i",
);
// Normen (rechten van derden), stukken van leveranciers en het geschildossier Vijverberg.
const PROJECT_NIET =
  /^1\. Normen|specs-norms|^(nen|iso|dnv|astm|asme|api|en)[ _-]?(en|iso)?[ _-]?\d|^Vijverberg|drawing|tekening|dump|doc(ument)? review|transmittal|pipe gas|ndo piping|mat(eriaa?l)?\.? ?cert|forgings|jetwater/i;
// Contracten van losse zzp'ers horen bij de persoon, niet bij de opdrachtgever.
const CONTRACT_NIET = /overeenkomst van opdracht|opdracht van overeenkomst|modelovereen|overeenkomst virgil|naw gegevens/i;

/** Streepjes en accenten gelijktrekken, zodat een map altijd herkend wordt. */
const normaal = (pad: string) => pad.normalize("NFC").replace(/[\u2010-\u2015]/g, "-").replace(/\\/g, "/");

/**
 * In welke map van het brein hoort dit bestand? Null = mag er niet in. Het pad begint
 * daarna altijd bij de bronmap, welke bovenliggende map je ook hebt gekozen.
 */
export function kennisPlek(ruwPad: string): { map: KennisMap; pad: string } | null {
  const vol = `/${normaal(ruwPad)}`;
  for (const map of KENNIS_MAPPEN) {
    for (const bron of map.bron) {
      const i = vol.indexOf(`/${bron}`);
      if (i < 0) continue;
      const pad = vol.slice(i + 1);
      const delen = pad.split("/");
      if (!LEESBAAR.test(pad) || delen.at(-1)!.startsWith("~$") || delen.includes("..")) return null;
      if (delen.some((d) => OUD.test(d) || PRIVE.test(d))) return null;
      if (map.id === "projecten" && delen.some((d) => PROJECT_NIET.test(d))) return null;
      if (bron.endsWith("Bedrijfsdocumenten/") && delen.some((d) => CONTRACT_NIET.test(d))) return null;
      return { map, pad };
    }
  }
  return null;
}

/** Een BSN voldoet aan de elfproef; zo blijven andere nummers van 9 cijfers meestal staan. */
const isBsn = (n: string) => Number(n) > 0 && [...n].reduce((s, c, i) => s + Number(c) * (i === 8 ? -1 : 9 - i), 0) % 11 === 0;

/** Haal BSN, IBAN, geboortedatums en wachtwoorden uit de tekst en trek witruimte recht. */
export function schoonTekst(tekst: string): string {
  return tekst
    .replace(/\u0000/g, "")
    .replace(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g, "[rekeningnummer]")
    .replace(/(?<![\dA-Za-z])\d{4}[ .]?\d{2}[ .]?\d{3}(?![\dA-Za-z])/g, (n) => (isBsn(n.replace(/\D/g, "")) ? "[bsn]" : n))
    .replace(/((?:geboren|geboortedatum|geb\.? ?datum|date of birth)[^\d]{0,40})\d{1,2}[-/. ](?:\d{1,2}|[a-z]{3,9})[-/. ]\d{2,4}/gi, "$1[geboortedatum]")
    .replace(/((?:wachtwoord|password|pincode)\s*[:=]\s*)\S+/gi, "$1[verborgen]")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_TEKENS);
}

/** Knip in stukken van hooguit `max` tekens, bij voorkeur op een regel- of zinseinde. */
export function knip(tekst: string, max = 1500): string[] {
  const uit: string[] = [];
  let rest = tekst;
  while (rest.length > max) {
    const kop = rest.slice(0, max);
    const bij = [kop.lastIndexOf("\n"), kop.lastIndexOf(". ") + 1, kop.lastIndexOf(" ")].find((i) => i > max / 2) ?? max;
    uit.push(rest.slice(0, bij).trim());
    rest = rest.slice(bij).trim();
  }
  if (rest) uit.push(rest);
  return uit.filter(Boolean);
}
