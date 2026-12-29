import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cardFromParams, CARD_W, CARD_H } from "@/lib/linkedin-card";
import { fotoNaam } from "@/lib/linkedin-foto";

// Assets worden per proces één keer ingelezen en gecachet.
let assets: {
  logo: string;
  interReg: Buffer;
  interSemi: Buffer;
  interBold: Buffer;
} | null = null;
async function loadAssets() {
  if (assets) return assets;
  const pub = path.join(process.cwd(), "public");
  const [logoBuf, interReg, interSemi, interBold] = await Promise.all([
    readFile(path.join(pub, "logo", "cv", "q4s-logo.png")),
    readFile(path.join(pub, "fonts", "Inter-Regular.ttf")),
    readFile(path.join(pub, "fonts", "Inter-SemiBold.ttf")),
    readFile(path.join(pub, "fonts", "Inter-Bold.ttf")),
  ]);
  assets = {
    logo: `data:image/png;base64,${logoBuf.toString("base64")}`,
    interReg,
    interSemi,
    interBold,
  };
  return assets;
}

/** De foto als data-URI. `naam` komt uit de URL: alleen kale bestandsnamen uit onze eigen set. */
async function fotoData(naam: string): Promise<string> {
  const veilig = /^[a-z]+-\d+$/.test(naam) ? naam : "kwaliteit-1";
  const dir = path.join(process.cwd(), "public", "linkedin", "foto");
  const buf = await readFile(path.join(dir, `${veilig}.jpg`)).catch(() => readFile(path.join(dir, "kwaliteit-1.jpg")));
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

// Q4S-huisstijl (q4s.nl): zwart/wit + oranje #E8430A, Inter.
// Opbouw = het logo zelf: boven wit, onder zwart, met de schuine "4"-balken die over
// de deellijn van massief naar omtrek wisselen. Alle schuine lijnen delen één hoek.
const ORANJE = "#E8430A";
const INK = "#0b0b0c";
const GRIJS = "#8f8f96";
const MARGE = 72;
const SPLIT = 660; // y van de deellijn
const BALK_H = 132; // oranje actiebalk onderaan
const HOEK = 0.25; // horizontale verschuiving per pixel hoogte
const FOTO_X = 470; // linkerrand van de foto op de deellijn
const FOTO_W = CARD_W - FOTO_X;

const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

const PIN = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="${ORANJE}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
);

/** Witte wig over de foto (schuine linkerrand) plus de logo-balken, over de hele kaart. */
const VORMEN = (() => {
  const onder = CARD_H - BALK_H;
  const x = (opDeellijn: number, y: number) => opDeellijn + (SPLIT - y) * HOEK;
  const balk = (l: number, y1: number, y2: number) => `<polygon points="${x(l, y1)},${y1} ${x(l + 66, y1)},${y1} ${x(l + 66, y2)},${y2} ${x(l, y2)},${y2}"/>`;
  const balken = (y1: number, y2: number) => [858, 960].map((l) => balk(l, y1, y2)).join("");
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}">
  <defs><linearGradient id="v" gradientUnits="userSpaceOnUse" x1="0" y1="${SPLIT}" x2="0" y2="${onder}"><stop offset="0" stop-color="${ORANJE}"/><stop offset="1" stop-color="${ORANJE}" stop-opacity="0.12"/></linearGradient></defs>
  <polygon points="${FOTO_X - 2},0 ${x(FOTO_X, 0)},0 ${FOTO_X},${SPLIT} ${FOTO_X - 2},${SPLIT}" fill="#ffffff"/>
  <g fill="${ORANJE}">${balken(470, SPLIT)}</g>
  <g fill="none" stroke="url(#v)" stroke-width="4">${balken(SPLIT, onder)}</g>
</svg>`);
})();

const FONT_SPEC = [
  { name: "Inter", weight: 400 as const, style: "normal" as const },
  { name: "Inter", weight: 600 as const, style: "normal" as const },
  { name: "Inter", weight: 700 as const, style: "normal" as const },
];

function fonts(a: { interReg: Buffer; interSemi: Buffer; interBold: Buffer }) {
  return FONT_SPEC.map((f) => ({ ...f, data: f.weight === 400 ? a.interReg : f.weight === 600 ? a.interSemi : a.interBold }));
}

/**
 * Een punt voor op de kaart: nooit afgekapt met "…". Haakjes-toelichting eraf;
 * nog te lang (>95) → terug naar het laatste hele zinsdeel (komma / " en ").
 */
export function puntKort(t: string): string {
  let s = t.replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim().replace(/[.;:,]$/, "");
  if (s.length <= 95) return s;
  const kop = s.slice(0, 95);
  const knip = Math.max(kop.lastIndexOf(", "), kop.lastIndexOf(" en "), kop.lastIndexOf(" of "));
  s = knip > 30 ? kop.slice(0, knip) : kop.slice(0, kop.lastIndexOf(" "));
  return s.replace(/[\s,;:-]+$/, "");
}

/** Vakgebied op de (Engelse) kaart; de NL-naam blijft de sleutel voor de foto. */
const VAK_EN: Record<string, string> = {
  "NDO / NDT": "NDT",
  Werkvoorbereiding: "Work Preparation",
  Projectmanagement: "Project Management",
  "Lassen / Welding": "Welding",
  Opdracht: "",
  Overig: "",
};

/** VACATUREKAART (1080x1350), AIDA: functie boven, feiten + taken onder, actiebalk. */
export async function renderLinkedInCard(searchParams: URLSearchParams): Promise<ImageResponse> {
  const c = cardFromParams(searchParams);
  const [a, foto] = await Promise.all([loadAssets(), fotoData(c.fotoNaam ?? fotoNaam(c.discipline, c.title, c.foto))]);

  // "/" mag afbreken ("Mechanical/Hydraulic" → twee regels) zodat de titel groot kan.
  const titel = c.title.replace(/\s*\/\s*/g, " / ");
  // Ook het langste woord moet naast de foto passen.
  const langsteWoord = Math.max(...titel.split(/\s+/).map((w) => w.length), 1);
  const titelSize = Math.min(titel.length > 40 ? 62 : titel.length > 20 ? 78 : 92, Math.floor(760 / langsteWoord));
  const feiten = [
    { label: "Location", value: c.location.replace(/^the\s+/i, "") },
    { label: "Duration", value: c.duration },
    // Duur en dienstverband kunnen allebei "Project-based" zijn: dan één keer.
    { label: "Hours", value: c.hours === c.duration ? "" : c.hours },
  ].filter((f) => f.value);
  // Drie feiten moeten naast elkaar passen vóór de balken: lange waarden → kleiner.
  const feitTekens = feiten.reduce((n, f) => n + f.value.length, 0);
  const feitSize = feitTekens > 38 ? 24 : feitTekens > 30 ? 28 : 34;
  // Punten (werk), anders de pitch als losse zinnen.
  const punten = (c.points.length ? c.points : (c.intro.match(/[^.!?]+[.!?]+/g) ?? []).map((z) => z.trim())).slice(0, 3).map(puntKort);

  return new ImageResponse(
    (
      <div style={{ width: CARD_W, height: CARD_H, display: "flex", flexDirection: "column", backgroundColor: INK, fontFamily: "Inter", position: "relative" }}>
        <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: CARD_W, height: SPLIT, backgroundColor: "#fff" }} />
        {/* Foto (4:5) op verhouding, bovenaan uitgelijnd zodat hoofden in beeld blijven */}
        <div style={{ display: "flex", position: "absolute", left: FOTO_X, top: 0, width: FOTO_W, height: SPLIT, overflow: "hidden" }}>
          <img src={foto} width={FOTO_W} height={FOTO_W * 1.25} alt="" style={{ position: "absolute", left: 0, top: -8 }} />
        </div>
        <img src={VORMEN} width={CARD_W} height={CARD_H} alt="" style={{ position: "absolute", left: 0, top: 0 }} />

        <div style={{ display: "flex", flexDirection: "column", height: SPLIT, padding: `64px 0 52px ${MARGE}px` }}>
          <img src={a.logo} height={92} alt="Q4S Project Partners" style={{ objectFit: "contain", alignSelf: "flex-start" }} />
          <div style={{ display: "flex", flexDirection: "column", marginTop: "auto", width: FOTO_X - MARGE - 4 }}>
            <div style={{ display: "flex", fontSize: 22, fontWeight: 700, letterSpacing: 2.5, color: ORANJE, textTransform: "uppercase" }}>
              {[c.badge, VAK_EN[c.discipline] ?? c.discipline].filter(Boolean).join(" · ")}
            </div>
            <div style={{ display: "flex", fontSize: titelSize, fontWeight: 700, lineHeight: 0.98, letterSpacing: titelSize * -0.045, color: INK, marginTop: 18 }}>{titel}</div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: `42px 0 0 ${MARGE}px` }}>
          <div style={{ display: "flex", gap: feitTekens > 30 ? 32 : 52 }}>
            {feiten.map((f) => (
              <div key={f.label} style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", fontSize: 19, fontWeight: 600, letterSpacing: 2, color: GRIJS, textTransform: "uppercase" }}>{f.label}</div>
                <div style={{ display: "flex", alignItems: "center", fontSize: feitSize, fontWeight: 700, letterSpacing: -0.5, color: "#fff", marginTop: 8, whiteSpace: "nowrap" }}>
                  {f.label === "Location" ? <img src={PIN} width={30} height={30} alt="" style={{ marginRight: 8 }} /> : null}
                  {f.value}
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", width: 610, marginTop: 32 }}>
            {punten.map((pt, i) => (
              <div key={i} style={{ display: "flex", alignItems: "flex-start", borderTop: "2px solid #2b2b2f", padding: "14px 0" }}>
                <div style={{ display: "flex", width: 14, height: 14, backgroundColor: ORANJE, marginTop: 12, marginRight: 22, flexShrink: 0 }} />
                <div style={{ display: "flex", flex: 1, fontSize: 28, lineHeight: 1.3, color: "#fff" }}>{pt}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: BALK_H, backgroundColor: ORANJE, padding: `0 ${MARGE}px`, color: "#fff" }}>
          <div style={{ display: "flex", fontSize: 42, fontWeight: 700, letterSpacing: -1 }}>{c.cta || "Apply in 2 minutes"} &#8594;</div>
          <div style={{ display: "flex", fontSize: 27, fontWeight: 600 }}>q4s.nl/vacatures</div>
        </div>
      </div>
    ),
    { width: CARD_W, height: CARD_H, fonts: fonts(a) },
  );
}
