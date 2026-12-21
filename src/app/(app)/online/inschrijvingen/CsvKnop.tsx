"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Download de (gefilterde) lijst als CSV voor Excel of een mailprogramma. */
export function CsvKnop({ csv }: { csv: string }) {
  return (
    <Button
      size="sm"
      variant="secondary"
      onClick={() => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
        a.download = `Q4S-inschrijvingen-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      }}
    >
      <Download /> Exporteer CSV
    </Button>
  );
}
