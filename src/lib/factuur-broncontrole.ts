export type Brondata = {
  register: { rij: number; naam: string; klant: string; inkoop: string; verkoop: string; kost: number | null; omzet: number | null; ontvangen: string; verzonden: string; kandidaten: string[] }[];
  pdfs: { nummer: string; bestand: string; kwartaal: string; netto: number | null; prijzen: number[]; controle: string }[];
};

type Pdf = Pick<Brondata["pdfs"][number], "nummer" | "netto" | "controle">;

export function vergelijk(pdf: Pdf, pdfs: Pdf[], register: Pick<Brondata["register"][number], "verkoop" | "omzet">[]) {
  if (!pdf.nummer || pdfs.filter(p => p.nummer === pdf.nummer).length !== 1) return "Nummer ontbreekt of komt vaker voor";
  if (pdf.controle) return pdf.controle;
  const regels = register.filter(r => r.verkoop === pdf.nummer);
  if (!regels.length) return "Niet in register";
  if (pdf.netto === null || regels.some(r => r.omzet === null)) return "Bedrag ontbreekt";
  return regels.reduce((som, r) => som + r.omzet!, 0) === pdf.netto ? "Bedrag klopt" : "Bedrag wijkt af";
}
