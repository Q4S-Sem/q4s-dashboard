import * as React from "react";

// Actieknoppen in tabellen staan ALTIJD exact onder elkaar (eigenaar, prio):
// één actie per cel, vaste volgorde over alle rijen, ontbrekende actie = lege
// <ActieCel />. De knop vult zijn cel, dus elke kolom heeft één breedte.

export function ActieKop({ aantal }: { aantal: number }) {
  return (
    <th colSpan={aantal} className="px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-ink-500">
      Acties
    </th>
  );
}

export function ActieCel({ children }: { children?: React.ReactNode }) {
  return <td className="w-px whitespace-nowrap py-2 pr-2 align-middle [&>*]:w-full [&>*]:justify-center">{children}</td>;
}
