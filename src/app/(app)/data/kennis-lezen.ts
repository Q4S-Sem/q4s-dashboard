import { MAX_TEKENS } from "@/lib/kennis";

/** Lees de tekst uit een bestand, in de browser: het origineel verlaat de computer niet. */
export async function leesTekst(bestand: File): Promise<string> {
  const data = await bestand.arrayBuffer();
  const soort = bestand.name.split(".").pop()!.toLowerCase();

  if (soort === "txt") return new TextDecoder().decode(data);
  if (soort === "docx") {
    const { default: mammoth } = await import("mammoth");
    return (await mammoth.extractRawText({ arrayBuffer: data })).value;
  }
  if (soort === "pdf") {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    const taak = pdfjs.getDocument({ data, verbosity: 0 });
    try {
      const doc = await taak.promise;
      let tekst = "";
      for (let i = 1; i <= doc.numPages && tekst.length < MAX_TEKENS; i++) {
        const { items } = await (await doc.getPage(i)).getTextContent();
        tekst += items.map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : "")).join("") + "\n\n";
      }
      return tekst;
    } finally {
      await taak.destroy();
    }
  }
  const XLSX = await import("xlsx");
  const boek = XLSX.read(data, { type: "array", cellDates: true });
  return boek.SheetNames.map((naam) => `# Blad: ${naam}\n${XLSX.utils.sheet_to_csv(boek.Sheets[naam], { blankrows: false, FS: ";" }).replace(/;{2,}/g, ";")}`)
    .join("\n\n")
    .slice(0, MAX_TEKENS);
}
