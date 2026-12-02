import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function Table({
  className,
  ...props
}: React.TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="w-full overflow-x-auto">
      <table
        className={cn("w-full border-collapse text-[13px]", className)}
        {...props}
      />
    </div>
  );
}

/** Eén tabelkop-stijl voor het hele dashboard: 11,5px kapitalen op een ink-50 balk.
 *  `[&_button]`: sorteerknoppen erven anders geen uppercase/tracking (preflight). */
export const TABEL_KOP =
  "border-b border-ink-100 bg-ink-50 text-left text-[11.5px] font-semibold uppercase tracking-[0.04em] text-ink-500 [&_button]:font-semibold [&_button]:uppercase [&_button]:tracking-[0.04em]";

export function THead({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      className={cn(
        // Kop zoals in de mockup: kleine kapitalen, rustig en muted, op een
        // lichte balk met een dunne onderrand.
        TABEL_KOP,
        className,
      )}
      {...props}
    />
  );
}

export function TBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("divide-y divide-ink-100", className)} {...props} />;
}

export function TR({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableRowElement>) {
  // `relative` + `group` staan er standaard op, zodat een <RowLink> in de rij
  // zich over de héle rij kan uitrekken. Kost niets als je 'm niet gebruikt.
  return (
    <tr
      className={cn("group relative transition-colors hover:bg-ink-50", className)}
      {...props}
    />
  );
}

/**
 * De naam-link in de eerste cel, die de hele rij klikbaar maakt.
 *
 * Het blijft één echte link (dus middelklik, "openen in nieuw tabblad" en
 * vooruitladen werken gewoon) — hij rekt alleen zijn klikvlak op tot de rand
 * van de rij. Knoppen en keuzelijsten verderop in de rij zetten we met
 * `relative z-10` erbovenop, zodat die hun eigen klik houden.
 */
export function RowLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "font-medium text-ink-900 after:absolute after:inset-0 after:content-[''] group-hover:text-brand-600",
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function TH({
  className,
  ...props
}: React.ThHTMLAttributes<HTMLTableCellElement>) {
  // Spreadsheet-dichtheid: compacte rijen, cijfers op één lijn (tabular-nums).
  // font-semibold hoort bij TABEL_KOP; zonder deze regel wint `th` met een
  // lichter gewicht van de thead.
  return <th className={cn("h-9 whitespace-nowrap px-4 font-semibold", className)} {...props} />;
}

export function TD({
  className,
  ...props
}: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("px-4 py-2.5 tabular-nums text-ink-700", className)} {...props} />;
}
