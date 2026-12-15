import { productie } from "@/lib/livegang";
import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { SEGMENT_GROEP, buttonVariants, segmentVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// De drie onderdelen die élk scherm van de nieuwe facturatie-hub deelt.
//
// Elke stap staat standaard in TESTMODUS: dan komen de regels uit
// src/lib/facturatie-testdata.ts en is elke actieknop dood — voorbeeldgegevens
// zijn niets om aan te werken. `?bron=echt` laat de echte administratie zien,
// mét werkende knoppen.
//
// Eén plek voor de schakelaar, de waarschuwingsbalk, de melding achteraf en de
// dode knop, zodat de zes stappen niet langzaam uit elkaar gaan lopen.
// ---------------------------------------------------------------------------

/** De linkjes van de schakelaar: dezelfde pagina, met en zonder `?bron=echt`. */
export function bronHref(
  basePath: string,
  naarEcht: boolean,
  extra?: Record<string, string | undefined>,
): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(extra ?? {})) if (v) q.set(k, v);
  if (naarEcht) q.set("bron", "echt");
  const qs = q.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

/** Testgegevens ⇄ Echte gegevens — rechts in de paginakop. */
export function BronSchakelaar({
  basePath,
  echt,
  extra,
}: {
  basePath: string;
  echt: boolean;
  /** Parameters die bij het omschakelen moeten blijven staan (week, selectie…). */
  extra?: Record<string, string | undefined>;
}) {
  if (productie(process.env.VERCEL_ENV)) return null;
  return (
    <div className={SEGMENT_GROEP}>
      <Link href={bronHref(basePath, false, extra)} scroll={false} className={segmentVariants(!echt)}>
        Testgegevens
      </Link>
      <Link href={bronHref(basePath, true, extra)} scroll={false} className={segmentVariants(echt)}>
        Echte gegevens
      </Link>
    </div>
  );
}

/** De amber balk zolang Testmodus aan staat. `children` = wat er extra bij hoort. */
export function TestmodusBalk({ children }: { children?: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-sm border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        Testmodus — voorbeeldgegevens. Er wordt niets opgeslagen of verstuurd.{" "}
        {children}
      </span>
    </p>
  );
}

/**
 * Een actieknop. `href` is null in Testmodus (en bij een regel zonder bestaand
 * scherm): dan dezelfde knop, maar dood — zo blijft de lay-out gelijk en kan er
 * in Testmodus niets gebeuren.
 */
export function Actie({
  href,
  children,
  variant = "outline",
  size = "sm",
  title,
  volledig,
}: {
  href: string | null;
  children: React.ReactNode;
  variant?: "primary" | "outline" | "ghost";
  size?: "sm" | "md";
  title?: string;
  /** Op een telefoon over de volle breedte (knoppen onder elkaar). */
  volledig?: boolean;
}) {
  const stijl = buttonVariants({ variant, size, className: volledig ? "w-full sm:w-auto" : undefined });
  if (!href) {
    return (
      <span aria-disabled="true" title={title} className={cn(stijl, "pointer-events-none opacity-40")}>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} title={title} className={stijl}>
      {children}
    </Link>
  );
}

/**
 * Wat er net gebeurd is (of misging), in gewoon Nederlands. Elke schrijfactie
 * van de hub komt met een `?...`-parameter terug; dit is de strip die hem toont,
 * zodat geen enkele klik stilletjes voorbijgaat.
 */
export function Melding({
  toon,
  children,
}: {
  toon: "groen" | "oranje" | "rood";
  children: React.ReactNode;
}) {
  const cls = {
    groen: "border-emerald-200 bg-emerald-50 text-emerald-800",
    oranje: "border-amber-200 bg-amber-50 text-amber-900",
    rood: "border-red-200 bg-red-50 text-red-700",
  }[toon];
  const Icon = toon === "groen" ? CheckCircle2 : AlertTriangle;
  return (
    <p className={cn("flex items-start gap-2 rounded-sm border px-3 py-2 text-[13px]", cls)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Een knop die er is maar (nog) niets doet — met uitleg waarom. Nooit klikbaar. */
export function NogNiet({
  children,
  title,
  variant = "outline",
  volledig,
}: {
  children: React.ReactNode;
  title: string;
  variant?: "primary" | "outline" | "ghost";
  volledig?: boolean;
}) {
  return (
    <span
      aria-disabled="true"
      title={title}
      className={cn(
        buttonVariants({ variant, size: "sm", className: volledig ? "w-full sm:w-auto" : undefined }),
        "pointer-events-none opacity-40",
      )}
    >
      {children}
    </span>
  );
}
