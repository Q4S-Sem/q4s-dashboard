import * as React from "react";
import { TH } from "./table";

// Actieknoppen in tabellen staan ALTIJD exact onder elkaar (eigenaar, prio):
// één actie per cel, vaste volgorde over alle rijen, ontbrekende actie = lege
// <ActieCel />. De knop vult zijn cel, dus elke kolom heeft één breedte.
// `relative z-10` houdt knoppen klikbaar boven een <RowLink>.

export function ActieKop({ aantal }: { aantal: number }) {
  return (
    <TH colSpan={aantal} className="text-right">
      Acties
    </TH>
  );
}

export function ActieCel({ children }: { children?: React.ReactNode }) {
  return (
    <td className="relative z-10 w-px whitespace-nowrap py-2 pr-2 align-middle [&>*]:w-full [&>*]:justify-center">
      {children}
    </td>
  );
}
