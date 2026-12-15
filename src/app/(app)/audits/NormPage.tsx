import { JaarDossier, type JaarQuery } from "./JaarDossier";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

// Eén normpagina: wat de auditor wil zien + waar dat bewijs in het dashboard staat.
export function NormPage({
  title,
  description,
  norm,query,
  links,
}: {
  title: string;
  description: string;
  norm: "ISO"|"VCU"; query:JaarQuery;
  links: { href: string; label: string; uitleg: string }[];
}) {
  return (
    <div className="space-y-6">

      <JaarDossier norm={norm} query={query}/>
      <details className="rounded-2xl border border-ink-200 p-4 open:space-y-3">
        <summary className="cursor-pointer font-semibold">Meer over {title} en snelkoppelingen</summary>
        <p className="text-sm text-ink-600">{description}</p>
        <Card>
          <CardHeader>
            <CardTitle>Bewijs in het dashboard</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y divide-ink-100">
              {links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="group flex items-center justify-between gap-3 px-5 py-3 hover:bg-ink-50">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink-900">{l.label}</span>
                      <span className="block text-xs text-ink-500">{l.uitleg}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-ink-400 group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </details>
    </div>
  );
}
