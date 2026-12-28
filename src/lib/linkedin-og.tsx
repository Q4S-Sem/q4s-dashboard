import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cardFromParams, CARD_W, CARD_H } from "@/lib/linkedin-card";
import { fotoNaam } from "@/lib/linkedin-foto";

// Assets worden per proces één keer ingelezen en gecachet.
let assets: {
  logoWhite: string;
  interReg: Buffer;
  interSemi: Buffer;
  interBold: Buffer;
} | null = null;
async function loadAssets() {
  if (assets) return assets;
  const pub = path.join(process.cwd(), "public");
  const [logoWhiteBuf, interReg, interSemi, interBold] = await Promise.all([
    readFile(path.join(pub, "logo", "cv", "q4s-logo-wit.png")),
    readFile(path.join(pub, "fonts", "Inter-Regular.ttf")),
    readFile(path.join(pub, "fonts", "Inter-SemiBold.ttf")),
    readFile(path.join(pub, "fonts", "Inter-Bold.ttf")),
  ]);
  assets = {
    logoWhite: `data:image/png;base64,${logoWhiteBuf.toString("base64")}`,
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
// De foto doet het werk; daaronder de functie, de feiten en één oranje actiebalk.
const ORANJE = "#E8430A";
const INK = "#0b0b0c";
const BALK_H = 132; // oranje actiebalk onderaan

const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

const PIN = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="${ORANJE}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
);

const FONT_SPEC = [
  { name: "Inter", weight: 400 as const, style: "normal" as const },
  { name: "Inter", weight: 600 as const, style: "normal" as const },
  { name: "Inter", weight: 700 as const, style: "normal" as const },
];

function fonts(a: { interReg: Buffer; interSemi: Buffer; interBold: Buffer }) {
  return FONT_SPEC.map((f) => ({ ...f, data: f.weight === 400 ? a.interReg : f.weight === 600 ? a.interSemi : a.interBold }));
}

type KaartProps = { foto: string; logo: string; kop: string; titel: string; titelSize: number; feiten: string[]; punten: string[]; actie: string; heel: boolean };

/**
 * De kaart. `heel` = foto over de hele kaart met donker verloop; anders foto boven en
 * een zwart vlak eronder (lager als er ook taken op staan). De foto's zijn 1080x1350,
 * dus op ware grootte: niets wordt uitgerekt en hoofden blijven in beeld.
 */
function Kaart({ foto, logo, kop, titel, titelSize, feiten, punten, actie, heel }: KaartProps) {
  const fotoH = heel ? CARD_H - BALK_H : punten.length ? 580 : 780;
  return (
    <div style={{ width: CARD_W, height: CARD_H, display: "flex", flexDirection: "column", backgroundColor: INK, fontFamily: "Inter", position: "relative" }}>
      <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: CARD_W, height: fotoH, overflow: "hidden" }}>
        <img src={foto} width={CARD_W} height={CARD_H} alt="" style={{ position: "absolute", left: 0, top: heel ? 0 : -70 }} />
        <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: CARD_W, height: 300, backgroundImage: "linear-gradient(180deg, rgba(11,11,12,0.62), rgba(11,11,12,0))" }} />
        {heel ? <div style={{ display: "flex", position: "absolute", left: 0, top: 480, width: CARD_W, height: fotoH - 480, backgroundImage: "linear-gradient(180deg, rgba(11,11,12,0) 0%, rgba(11,11,12,0.82) 48%, rgba(11,11,12,0.96) 100%)" }} /> : null}
      </div>
      <img src={logo} height={84} alt="Q4S Project Partners" style={{ position: "absolute", left: 72, top: 64, objectFit: "contain" }} />
      {heel ? null : <div style={{ display: "flex", position: "absolute", left: 0, top: fotoH, width: CARD_W, height: 10, backgroundColor: ORANJE }} />}
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", flex: 1, padding: "0 72px 54px" }}>
        <div style={{ display: "flex", fontSize: 26, fontWeight: 700, letterSpacing: 3, color: "#ff6a35", textTransform: "uppercase" }}>{kop}</div>
        <div style={{ display: "flex", fontSize: titelSize, fontWeight: 700, lineHeight: 1.04, letterSpacing: -2.5, color: "#fff", marginTop: 14 }}>{titel}</div>
        {feiten.length > 0 ? (
          <div style={{ display: "flex", alignItems: "center", marginTop: 26, fontSize: 32, fontWeight: 600, color: "#e9e9ec" }}>
            <img src={PIN} width={34} height={34} alt="" style={{ marginRight: 12 }} />
            {feiten.join("   ·   ")}
          </div>
        ) : null}
        {punten.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 30 }}>
            {punten.map((pt, i) => (
              <div key={i} style={{ display: "flex", alignItems: "flex-start" }}>
                <div style={{ display: "flex", width: 14, height: 14, backgroundColor: ORANJE, marginTop: 13, marginRight: 20, flexShrink: 0 }} />
                <div style={{ display: "flex", flex: 1, fontSize: 29, lineHeight: 1.32, color: "#fff" }}>{pt}</div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: BALK_H, backgroundColor: ORANJE, padding: "0 72px", color: "#fff" }}>
        <div style={{ display: "flex", fontSize: 38, fontWeight: 700, letterSpacing: -0.5 }}>{actie} &#8594;</div>
        <div style={{ display: "flex", fontSize: 26, fontWeight: 600 }}>q4s.nl/vacatures</div>
      </div>
    </div>
  );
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

/** VACATUREKAART (1080x1350) in een van de KAART_STIJLEN: 0 foto groot, 1 hele foto, 2 met taken. */
export async function renderLinkedInCard(searchParams: URLSearchParams): Promise<ImageResponse> {
  const c = cardFromParams(searchParams);
  const [a, foto] = await Promise.all([loadAssets(), fotoData(c.fotoNaam ?? fotoNaam(c.discipline, c.title, c.foto))]);

  // "/" mag afbreken ("Mechanical/Hydraulic" → twee regels) zodat de titel groot kan.
  const titel = c.title.replace(/\s*\/\s*/g, " / ");
  const langsteWoord = Math.max(...titel.split(/\s+/).map((w) => w.length), 1);
  // Punten (werk), anders de pitch als losse zinnen. Alleen op de stijl met taken.
  const punten = c.stijl === 2 ? (c.points.length ? c.points : (c.intro.match(/[^.!?]+[.!?]+/g) ?? []).map((z) => z.trim())).slice(0, 3).map(puntKort) : [];
  // 936 = breedte tussen de marges; het langste woord moet op één regel passen.
  const basis = titel.length > 44 ? 72 : titel.length > 26 ? 84 : 100;
  const titelSize = Math.min(punten.length ? Math.min(basis, 72) : basis, Math.floor(936 / (langsteWoord * 0.6)));

  return new ImageResponse(
    (
      <Kaart
        foto={foto}
        logo={a.logoWhite}
        kop={[c.badge, VAK_EN[c.discipline] ?? c.discipline].filter(Boolean).join("  ·  ")}
        titel={titel}
        titelSize={titelSize}
        feiten={[...new Set([c.location.replace(/^the\s+/i, ""), c.duration, c.hours].filter(Boolean))]}
        punten={punten}
        actie={c.cta || "Apply in 2 minutes"}
        heel={c.stijl === 1}
      />
    ),
    { width: CARD_W, height: CARD_H, fonts: fonts(a) },
  );
}
