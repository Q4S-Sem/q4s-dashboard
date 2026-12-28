"use client";

import { useRouter } from "next/navigation";
import { Select } from "@/components/ui/field";

/** Zoekbare filterkeuze; navigeert zonder naar boven te springen. */
export function WeekKeuze({ label, opties, gekozen, className }: {
  label: string; opties: { href: string; label: string; key: string }[]; gekozen: string; className?: string;
}) {
  const router = useRouter();
  return (
    <Select
      key={gekozen}
      aria-label={label}
      defaultValue={gekozen}
      onValueChange={(k) => {
        const o = opties.find((x) => x.key === k);
        if (o) router.push(o.href, { scroll: false });
      }}
      className={className}
    >
      {opties.map((o) => (
        <option key={o.key} value={o.key}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}
