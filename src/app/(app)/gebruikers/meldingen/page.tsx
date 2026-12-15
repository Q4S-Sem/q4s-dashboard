import { Meldingsvoorkeuren } from "@/components/meldingsvoorkeuren";
import { PageHeader } from "@/components/ui/page-header";
import { eigenAccount } from "../toegang";

export const metadata = { title: "Meldingen" };
export default async function Meldingen() {
  const user = await eigenAccount();
  return <div className="max-w-4xl space-y-5">
    <PageHeader title="Meldingen" description="Kies wat je in het belletje ziet. Je keuze geldt direct voor je account in deze browser."/>
    <Meldingsvoorkeuren id={user.id}/>
    <p className="text-sm text-ink-600">Het volledige meldingenoverzicht, taken en e-mails blijven ongewijzigd.</p>
  </div>;
}
