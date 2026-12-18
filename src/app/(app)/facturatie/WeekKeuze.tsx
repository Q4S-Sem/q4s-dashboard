"use client";

import { useRouter } from "next/navigation";
import { Select } from "@/components/ui/field";

/** Zoekbare weekkeuze; navigeert zonder naar boven te springen. */
export function WeekKeuze({ opties, gekozen }: { opties: { href: string; label: string; key: string }[]; gekozen: string }) {
  const router = useRouter();
  return (
    <Select
      key={gekozen}
      aria-label="Werkweek kiezen"
      defaultValue={gekozen}
      onValueChange={(k) => {
        const o = opties.find((x) => x.key === k);
        if (o) router.push(o.href, { scroll: false });
      }}
      className="w-72 max-w-full"
    >
      {opties.map((o) => (
        <option key={o.key} value={o.key}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}
