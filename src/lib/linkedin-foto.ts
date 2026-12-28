import { DISCIPLINES } from "@/lib/domain";

// Eigen fotoset voor de LinkedIn-kaart: public/linkedin/foto/<naam>.jpg (1080x1350).
// Eén bestand = één unieke foto. De functietitel wint van het vakgebied, zodat een
// Coating Inspector een coatingfoto krijgt en niet zomaar iets uit "QA/QC".

const KWALITEIT = ["kwaliteit-1", "kwaliteit-2", "kwaliteit-3", "kwaliteit-4", "lasinspectie-1", "audit-1"];
const SCHEEPSBOUW = ["scheepsbouw-1", "scheepsbouw-2", "scheepsbouw-3", "productie-1", "planning-2"];
const INTEGRITEIT = ["integriteit-1", "integriteit-2", "integriteit-3", "ndo-1"];
const LASSEN = ["lassen-1", "lassen-2", "lasinspectie-2", "lasinspectie-1"];
const FITTER = ["fitter-1", "stop-1", "bouw-2", "stop-2"];
const PRODUCTIE = ["productie-1", "productie-2", "planning-1", "kwaliteit-2"];
const BOUW = ["bouw-1", "bouw-2", "productie-2", "veiligheid-1"];
const PLANNING = ["planning-1", "planning-2", "productie-2"];
const NDO = ["ndo-1", "integriteit-1", "lasinspectie-1"];
const ELEKTRO = ["elektro-1", "hydrauliek-1", "scheepsbouw-3"];

/** Volgorde telt: de eerste die in de titel past, wint. */
const OP_TITEL: [RegExp, string[]][] = [
  [/laser\s?scan|landmeet|survey|geodes/i, ["laserscan-1", "laserscan-2"]],
  [/coating|paint|verf|schilder|conserver/i, ["coating-1", "coating-2"]],
  [/offshore|noordzee|\bwind/i, ["offshore-1", "offshore-2"]],
  [/integrity|integriteit|\bplant\b|asset/i, INTEGRITEIT],
  [/audit/i, ["audit-1", "documentatie-1", "kwaliteit-2"]],
  [/document|administra|bedrijfsbureau/i, ["documentatie-1", "planning-1", "audit-1"]],
  [/turn\s?around|shutdown|onderhoud|maintenance/i, ["stop-1", "stop-2", "fitter-1"]],
  [/transport|hijs|lifting|rigg|logist/i, ["transport-1", "transport-2"]],
  [/mechani|hydraul|monteur|millwright|machin/i, ["hydrauliek-1", "kwaliteit-3", "stop-2", "stop-1"]],
  [/elektr|electr|instrument/i, ELEKTRO],
  [/(weld|\blas).*(inspe|\bq[ac]\b|co[oö]rdinat)|(inspe|\bq[ac]\b).*(weld|\blas)/i, ["lasinspectie-1", "lasinspectie-2", "ndo-1", "kwaliteit-2"]],
  [/weld|\blas/i, LASSEN],
  [/\bndt\b|\bndo\b|ultraso|radiogra/i, NDO],
  [/assembl|samenbouw/i, ["productie-1", "scheepsbouw-2", "bouw-2", "kwaliteit-1"]],
  [/\bpip|fitter|leiding(?!gev)/i, FITTER],
  [/hse|safety|veiligheid/i, ["veiligheid-1", "bouw-1", "bouw-2"]],
  [/\bq[ac]\b|quality|kwaliteit|inspe/i, KWALITEIT],
  [/planner|planning|project control|\bcost/i, PLANNING],
  [/construction|site manager|aanbouw|uitvoerder|supervisor/i, BOUW],
  [/produc|voorman|foreman/i, PRODUCTIE],
];

const OP_VAK: Record<string, string[]> = {
  QA_QC: KWALITEIT,
  HSEQ: ["veiligheid-1", "bouw-1", "bouw-2"],
  CIVIL: BOUW,
  NDO,
  E_I: ELEKTRO,
  WERKVOORBEREIDING: PLANNING,
  PROJECT_CONTROLS: PLANNING,
  PROJECTMANAGEMENT: PRODUCTIE,
  COMMISSIONING: ["hydrauliek-1", "elektro-1", "integriteit-3"],
  ENGINEERING: SCHEEPSBOUW,
  LASSEN,
  FITTER,
};
const OVERIG = ["kwaliteit-1", "productie-1", "bouw-1", "stop-1", "scheepsbouw-1"];

/** De foto's die bij deze vacature passen, beste eerst. Nooit leeg. */
export function fotosVoor(vakgebied: string, titel = ""): string[] {
  const vak = DISCIPLINES.find((d) => d.value === vakgebied || d.label === vakgebied)?.value ?? "";
  return OP_TITEL.find(([re]) => re.test(titel))?.[1] ?? OP_VAK[vak] ?? OVERIG;
}

/** Welke foto hoort bij `nr` (loopt rond, zodat "andere foto" altijd kan). */
export function fotoNaam(vakgebied: string, titel: string, nr = 0): string {
  const set = fotosVoor(vakgebied, titel);
  return set[Math.abs(Math.trunc(nr)) % set.length];
}

/**
 * Verdeel de foto's over een lijst vacatures (oudste eerst): elke vacature krijgt de
 * passende foto die het langst niet gebruikt is, dus nooit twee keer kort na elkaar als
 * het anders kan. Geeft per vacature het nummer.
 */
export function verdeelFotos(lijst: { id: string; vakgebied: string; titel: string }[]): Map<string, number> {
  const laatst = new Map<string, number>();
  const uit = new Map<string, number>();
  for (const [beurt, v] of lijst.entries()) {
    const set = fotosVoor(v.vakgebied, v.titel);
    const wanneer = (naam: string) => laatst.get(naam) ?? -1;
    const nr = set.reduce((best, naam, i) => (wanneer(naam) < wanneer(set[best]) ? i : best), 0);
    uit.set(v.id, nr);
    laatst.set(set[nr], beurt);
  }
  return uit;
}
