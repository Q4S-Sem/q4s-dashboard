"use client";

import { useEffect, useRef, useState } from "react";
import { UploadCloud, FileText, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { GROOT_VANAF } from "@/lib/groot-bestand";
import { naarOpslag } from "./groot-upload";

// Subtiele schuine streepjes op de grijze box (lichte hatch).
const STRIPES =
  "repeating-linear-gradient(45deg, rgba(148,163,184,0.14) 0, rgba(148,163,184,0.14) 1px, transparent 1px, transparent 9px)";

/**
 * Herbruikbare sleep-hier upload: de grijze gestreepte box + gekozen-bestanden.
 * Slepen én klikken vullen dezelfde verborgen file-input (name), dus de FormData
 * blijft identiek — wrap 'm gewoon in je eigen <form action={...}> met een eigen
 * submit-knop. onFilesChange laat de ouder bijv. de knop dis/enablen.
 */
export function Dropzone({
  name = "file",
  accept,
  capture,
  multiple = false,
  label = "Sleep je bestanden hierheen of klik om te selecteren",
  hint,
  className,
  onFilesChange,
  compact = false,
  groot = false,
}: {
  name?: string;
  accept?: string;
  capture?: "user" | "environment";
  multiple?: boolean;
  label?: string;
  hint?: string;
  className?: string;
  onFilesChange?: (files: File[]) => void;
  /** Lager sleepvlak, voor twee naast elkaar. */
  compact?: boolean;
  /** Bestanden boven ±3,5 MB in stukken via de opslag sturen. De actie moet
   *  dan eerst `vulGroteBestanden(formData)` aanroepen. */
  groot?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [refs, setRefs] = useState<string[]>([]);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const ronde = useRef(0);
  const wachtend = useRef<File[] | null>(null);

  // Pas melden als de verwijzingen in het formulier staan (na de render), zodat
  // een ouder die direct verstuurt (StapUpload) het grote bestand meestuurt.
  useEffect(() => {
    if (refs.length && wachtend.current) {
      onFilesChange?.(wachtend.current);
      wachtend.current = null;
    }
  }, [refs, onFilesChange]);

  function update(list: File[]) {
    setFiles(list);
    const metGroot = groot && list.some((f) => f.size > GROOT_VANAF);
    wachtend.current = metGroot ? list : null;
    if (!metGroot) onFilesChange?.(list);
    if (groot) void stuurGroot(list);
  }

  /** Grote bestanden uit het file-veld halen en in stukken naar de opslag sturen. */
  async function stuurGroot(list: File[]) {
    const deze = ++ronde.current;
    const groteLijst = list.filter((f) => f.size > GROOT_VANAF);
    setRefs([]);
    setFout(null);
    if (groteLijst.length === 0) return;
    const dt = new DataTransfer();
    for (const f of list) if (f.size <= GROOT_VANAF) dt.items.add(f);
    if (inputRef.current) inputRef.current.files = dt.files;
    setBezig(true);
    try {
      const nieuw = await Promise.all(groteLijst.map(naarOpslag));
      if (deze === ronde.current) setRefs(nieuw);
    } catch {
      if (deze === ronde.current) setFout("Het grote bestand kon niet worden geüpload. Kies het opnieuw.");
    } finally {
      if (deze === ronde.current) setBezig(false);
    }
  }

  function applyFiles(list: FileList | File[]) {
    const dt = new DataTransfer();
    const arr = Array.from(list);
    const picked = multiple ? arr : arr.slice(0, 1);
    for (const f of picked) dt.items.add(f);
    if (inputRef.current) inputRef.current.files = dt.files;
    update(Array.from(dt.files));
  }

  /** Haal een URL op en maak er een File van. */
  async function fileFromUrl(url: string): Promise<File | null> {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const blob = await res.blob();
      let name = "bijlage";
      try {
        name = decodeURIComponent(new URL(url, window.location.href).pathname.split("/").pop() || "") || "bijlage";
      } catch {
        /* laat 'bijlage' staan */
      }
      return new File([blob], name, { type: blob.type || "application/octet-stream" });
    } catch {
      // Cross-origin/afgeschermde bron (of een data:-URL die faalt): overslaan.
      return null;
    }
  }

  /**
   * Sleep-bron uitpakken, van meest- naar minst-betrouwbaar. Zo lukt "direct
   * vanuit de mail erin slepen" voor WEBMAIL (Gmail/Outlook-web) en bijlagen die
   * als bestand meekomen:
   *  1. dtIn.files — echte bestanden (verkenner, tweede scherm, veel bijlagen).
   *  2. DataTransferItems.getAsFile() — vangt bestanden die soms niet in .files
   *     komen (o.a. gesleepte afbeeldingen uit webmail-previews).
   *  3. text/html — webmail zet een gesleepte bijlage vaak als <img src>/<a href>;
   *     we pakken de eerste http(s)-bron en halen die op.
   *  4. text/uri-list of text/plain — een kale URL.
   *
   * NB: bijlagen uit de Outlook-DESKTOP-app kan een browser niet ontvangen (het
   * OS levert die als "virtueel bestand" dat browsers niet vrijgeven). Sleep die
   * dan eerst naar je bureaublad, of gebruik webmail.
   */
  async function handleDataTransfer(dtIn: DataTransfer) {
    // 1. Echte bestanden.
    if (dtIn.files && dtIn.files.length) {
      applyFiles(dtIn.files);
      return;
    }

    // 2. Items → getAsFile (vangt wat .files mist).
    if (dtIn.items && dtIn.items.length) {
      const picked: File[] = [];
      for (const item of Array.from(dtIn.items)) {
        if (item.kind === "file") {
          const f = item.getAsFile();
          if (f && f.size > 0) picked.push(f);
        }
      }
      if (picked.length) {
        applyFiles(picked);
        return;
      }
    }

    // 3. text/html van webmail: pak de eerste http(s)- of data-bron.
    const html = dtIn.getData("text/html");
    if (html) {
      const m =
        html.match(/<(?:img|a)[^>]+(?:src|href)\s*=\s*["']([^"']+)["']/i) ?? null;
      const cand = m?.[1];
      if (cand && /^(https?:|data:)/i.test(cand)) {
        const file = await fileFromUrl(cand);
        if (file) {
          applyFiles([file]);
          return;
        }
      }
    }

    // 4. Kale URL.
    const uri = dtIn.getData("text/uri-list") || dtIn.getData("text/plain") || "";
    const url = uri.split(/\s+/).find((l) => /^https?:\/\//i.test(l))?.trim();
    if (url) {
      const file = await fileFromUrl(url);
      if (file) applyFiles([file]);
    }
  }

  function clear() {
    if (inputRef.current) inputRef.current.value = "";
    update([]);
  }

  return (
    <div className={cn("space-y-3", className)}>
      <div
        role="button"
        tabIndex={0}
        aria-label={label}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onPaste={(e) => {
          if (e.clipboardData?.files.length || e.clipboardData?.getData("text")) {
            e.preventDefault();
            void handleDataTransfer(e.clipboardData);
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void handleDataTransfer(e.dataTransfer);
        }}
        style={dragOver ? undefined : { backgroundImage: STRIPES }}
        className={cn(
        "q4s-mobile-upload flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 text-center transition-colors focus:outline-none focus:ring-2 focus:ring-brand-400",
          compact ? "py-5" : "py-10",
          dragOver
            ? "border-brand-400 bg-brand-50"
            : "border-ink-300 bg-ink-100 hover:border-ink-400 hover:bg-ink-50",
        )}
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-ink-500 shadow-sm">
          <UploadCloud className="h-5 w-5" />
        </span>
        <p className="text-sm font-medium text-ink-700">{label}</p>
        {hint && <p className="text-xs text-ink-400">{hint}</p>}

        <input
          ref={inputRef}
          name={name}
          type="file"
          multiple={multiple}
          accept={accept}
          capture={capture}
          className="hidden"
          onChange={(e) => update(e.target.files ? Array.from(e.target.files) : [])}
        />
      </div>

      {refs.map((r) => (
        <input key={r} type="hidden" name={name} value={r} />
      ))}
      {bezig && (
        <>
          {/* Houdt het formulier tegen tot het grote bestand in de opslag staat. */}
          <input
            required
            tabIndex={-1}
            aria-hidden
            value=""
            onChange={() => {}}
            className="sr-only"
            ref={(el) => el?.setCustomValidity("Even wachten: het grote bestand wordt nog geüpload.")}
          />
          <p className="text-xs text-ink-500" role="status">Groot bestand wordt geüpload…</p>
        </>
      )}
      {fout && <p className="text-xs text-red-700" role="alert">{fout}</p>}

      {!capture && /image\/(?:\*|jpeg)|\.jpe?g/i.test(accept ?? "") && (
        <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-ink-200 text-sm font-semibold min-[900px]:hidden">
          Foto maken
          <input type="file" className="sr-only" accept="image/jpeg" capture="environment"
            onChange={(e) => {
              const photo = e.target.files?.[0];
              if (photo) applyFiles(multiple ? [...files, photo] : [photo]);
              e.target.value = "";
            }} />
        </label>
      )}
      {files.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-ink-500">
            {files.length} bestand{files.length === 1 ? "" : "en"} gekozen:
          </span>
          {files.slice(0, 6).map((f, i) => (
            <span
              key={i}
              className="inline-flex max-w-[16rem] items-center gap-1 truncate rounded-sm bg-ink-100 px-2.5 py-1 text-xs text-ink-600"
              title={f.name}
            >
              <FileText className="h-3 w-3 shrink-0 text-ink-400" />
              <span className="truncate">{f.name}</span>
            </span>
          ))}
          {files.length > 6 && (
            <span className="text-xs text-ink-400">+{files.length - 6} meer</span>
          )}
          <button
            type="button"
            onClick={clear}
            className="inline-flex items-center gap-1 rounded-sm px-2 py-1 text-xs text-ink-400 hover:text-ink-700"
          >
            <X className="h-3 w-3" /> wissen
          </button>
        </div>
      )}
    </div>
  );
}
