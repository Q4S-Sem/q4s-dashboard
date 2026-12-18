"use client";

import { useEffect, useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/field";
import { historieBestand } from "@/lib/historie-import";
import { GROOT_VANAF } from "@/lib/groot-bestand";
import { naarOpslag } from "@/components/ui/groot-upload";
import { importeerHistorisch, type HistorieUitslag } from "../actions";

type Regel = { pad: string; file: File; nogFactureren: boolean; uitslag?: HistorieUitslag };

const KLEUR = { ok: "green", overgeslagen: "slate", fout: "red" } as const;
// ponytail: 3 tegelijk houdt de AI-uitlezing en de server rustig; hoger als het te traag blijkt.
const TEGELIJK = 3;

export function HistorieKiezer() {
  const [regels, setRegels] = useState<Regel[]>([]);
  const [allesNogFactureren, setAllesNogFactureren] = useState(false);
  const [soort, setSoort] = useState<"werk" | "bon">("werk");
  const [bezig, setBezig] = useState(false);
  const mapRef = useRef<HTMLInputElement>(null);
  // `webkitdirectory` staat niet in de React-typen (zelfde aanpak als de contractimport).
  useEffect(() => {
    mapRef.current?.setAttribute("webkitdirectory", "");
  }, []);

  const kies = (files: FileList | null) =>
    setRegels(
      [...(files ?? [])].flatMap((file) => {
        const pad = file.webkitRelativePath || file.name;
        const b = historieBestand(pad);
        return b.meenemen ? [{ pad, file, nogFactureren: b.nogFactureren }] : [];
      }),
    );

  async function start() {
    setBezig(true);
    let volgende = 0;
    const werker = async () => {
      while (volgende < regels.length) {
        const i = volgende++;
        if (regels[i].uitslag) continue;
        const { file } = regels[i];
        const uitslag = await (async () => {
          const fd = new FormData();
          fd.set("file", file.size > GROOT_VANAF ? await naarOpslag(file) : file);
          fd.set("soort", soort);
          if (allesNogFactureren || regels[i].nogFactureren) fd.set("nogFactureren", "1");
          return importeerHistorisch(fd);
        })().catch(
          (e): HistorieUitslag => ({ status: "fout", tekst: e instanceof Error ? e.message : "mislukt" }),
        );
        setRegels((r) => r.map((x, j) => (j === i ? { ...x, uitslag } : x)));
      }
    };
    await Promise.all(Array.from({ length: TEGELIJK }, werker));
    setBezig(false);
  }

  const klaar = regels.filter((r) => r.uitslag).length;
  const telling = (s: HistorieUitslag["status"]) => regels.filter((r) => r.uitslag?.status === s).length;

  return (
    <Card>
      <CardContent className="space-y-4 pt-5">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-[13px] font-semibold text-ink-900">
            Soort
            <Select
              aria-label="Soort"
              defaultValue="werk"
              disabled={bezig}
              onValueChange={(v) => setSoort(v as "werk" | "bon")}
              className="mt-1 w-64 font-normal"
            >
              <option value="werk">Urenstaten en ZZP-facturen</option>
              <option value="bon">Bonnetjes en declaraties</option>
            </Select>
          </label>
          <label className="text-[13px] font-semibold text-ink-900">
            Map kiezen
            <input
              type="file"
              multiple
              ref={mapRef}
              disabled={bezig}
              onChange={(e) => kies(e.target.files)}
              className="mt-1 block text-[13px]"
            />
          </label>
          <label className="flex items-center gap-2 text-[13px] text-ink-700">
            <input type="checkbox" checked={allesNogFactureren} disabled={bezig} onChange={(e) => setAllesNogFactureren(e.target.checked)} />
            Deze weken moeten nog naar de klant gefactureerd worden
          </label>
        </div>
        {regels.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 text-[13px]">
            <span>
              {klaar} / {regels.length} verwerkt · {telling("ok")} ingelezen · {telling("overgeslagen")} overgeslagen · {telling("fout")} fout
            </span>
            <span className="flex-1" />
            <Button size="sm" disabled={bezig || klaar === regels.length} onClick={start}>
              {bezig ? "Bezig…" : `${regels.length - klaar} bestanden importeren`}
            </Button>
          </div>
        )}
        <ul className="max-h-[60vh] divide-y divide-ink-100 overflow-auto rounded-md border border-ink-100 text-[13px]" aria-live="polite">
          {regels.map((r) => (
            <li key={r.pad} className="flex flex-wrap items-start gap-2 px-3 py-2">
              <span className="min-w-0 flex-1 break-words">{r.pad}</span>
              {r.nogFactureren && <Badge color="amber">nog factureren</Badge>}
              {r.uitslag && <Badge color={KLEUR[r.uitslag.status]}>{r.uitslag.status}</Badge>}
              {r.uitslag && <span className="basis-full text-xs text-ink-500">{r.uitslag.tekst}</span>}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
