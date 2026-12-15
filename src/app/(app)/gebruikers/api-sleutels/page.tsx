import Link from "next/link";
import { CheckCircle2, Save, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { getKeyStatuses } from "@/lib/ai-keys";
import { aiProviderSummary } from "@/lib/ai";
import { beheerder } from "../toegang";
import { Gegevens } from "../Gegevens";
import { saveAiKey, clearAiKey } from "./actions";
import { TestConnectionButton } from "./TestConnectionButton";

export const metadata = { title: "API-sleutels" };
// Status komt uit de database + de serveromgeving en moet na opslaan meteen
// kloppen — nooit uit een cache.
export const dynamic = "force-dynamic";

export default async function ApiSleutelsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; cleared?: string }>;
}) {
  await beheerder();
  const [sp, statuses] = await Promise.all([searchParams, getKeyStatuses()]);
  return <div className="max-w-4xl space-y-5">
    <PageHeader title="API-sleutels" description="Een opgeslagen sleutel is niet meer op te vragen — ook niet hier. Je kunt hem wel vervangen en de verbinding testen."/>
    {sp.ok && <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
      <CheckCircle2 className="h-4 w-4"/> Sleutel opgeslagen. Controleer hieronder welke bron actief is.
    </p>}
    {sp.cleared && <p className="flex items-center gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
      <ShieldAlert className="h-4 w-4"/> Sleutel verwijderd. AI-functies stoppen tot je een nieuwe invult.
    </p>}
    {statuses.filter(s => s.provider === "hermes").map(s => <div key={s.provider} className="space-y-4">
      <Gegevens velden={{
        Aanbieder: s.label, Status: s.configured ? "Ingesteld" : "Niet ingesteld",
        Bron: !s.configured ? "—" : s.source === "env" ? "Serverconfiguratie" : "Dashboard", Model: aiProviderSummary(),
      }}/>
      <Card><CardContent className="space-y-3">
        <p className="text-xs text-ink-400">{s.help}</p>
        {s.source === "env" && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          De sleutel uit de serverconfiguratie heeft <strong>voorrang</strong>. Wat je hier invult wordt bewaard, maar gaat pas tellen als die daar weg is.
        </p>}
        <form action={saveAiKey} data-no-persist className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="provider" value={s.provider}/>
          <Field label={s.configured ? "Nieuwe sleutel" : "Sleutel"} htmlFor={`key-${s.provider}`} className="flex-1"
            hint={s.configured ? "Leeg laten = de huidige sleutel blijft staan." : undefined}>
            <Input id={`key-${s.provider}`} name="apiKey" type="password" autoComplete="off" spellCheck={false}
              placeholder={s.configured ? "Leeg = behouden" : `Sleutel voor ${s.label}`}/>
          </Field>
          <SubmitButton pendingLabel="Opslaan…" aria-label={`${s.label}-sleutel opslaan`}><Save className="h-4 w-4"/> Opslaan</SubmitButton>
        </form>
        {/* Bewust het kleine prullenbak-icoon (huisstijl): wissen is onomkeerbaar. */}
        {s.source === "dashboard" && <div className="flex justify-end">
          <ConfirmSubmit action={clearAiKey} hidden={{ provider: s.provider }}
            message={`${s.label}-sleutel verwijderen?`}
            description="AI-functies die deze sleutel gebruiken stoppen tot je een nieuwe invult.">
            Sleutel verwijderen
          </ConfirmSubmit>
        </div>}
        <TestConnectionButton provider={s.provider} configured={s.configured}/>
      </CardContent></Card>
    </div>)}
    <Link className="block text-sm underline" href="/gebruikers/tokenverbruik">AI-verbruik bekijken</Link>
  </div>;
}
