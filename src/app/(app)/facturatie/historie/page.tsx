import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { isAdminSession } from "@/lib/session";
import { HistorieKiezer } from "./HistorieKiezer";

export const metadata = { title: "Historie importeren" };
export const dynamic = "force-dynamic";
// Eén archiefbestand = splitsen + uitlezen (sterk vision-model), soms meerdere weken.
export const maxDuration = 300;

/**
 * Oude urenstaten en ZZP-facturen uit het archief één keer inlezen als al
 * afgehandeld (niets mailen, betalen of factureren). Alleen een beheerder; de
 * server action `importeerHistorisch` controleert dat zelf nog een keer.
 */
export default async function HistoriePage() {
  if (!(await isAdminSession())) {
    return (
      <div className="mx-auto max-w-xl py-10 text-center">
        <ShieldAlert className="mx-auto h-7 w-7 text-amber-600" />
        <h1 className="mt-3 text-[20px] font-bold text-ink-900">Alleen voor een beheerder</h1>
        <Link href="/facturatie" className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-600 hover:text-ink-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Terug naar Facturatie
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Historie importeren"
        description="Oude urenstaten en ZZP-facturen inlezen als al afgehandeld: de weken worden vastgelegd en tellen mee in de cijfers. Er wordt niets gemaild, betaald of gefactureerd."
      />
      <HistorieKiezer />
    </div>
  );
}
