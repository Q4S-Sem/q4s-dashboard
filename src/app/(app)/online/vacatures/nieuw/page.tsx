import { BackLink } from "@/components/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { DealForm } from "@/app/(app)/crm/deals/DealForm";
import { createDeal } from "@/app/(app)/crm/deals/actions";
import { loadDealFormOptions } from "@/app/(app)/crm/deals/options";

export const metadata = { title: "Nieuwe vacature" };
export const dynamic = "force-dynamic";

export default async function NewVacaturePage({
  searchParams,
}: {
  searchParams: Promise<{ company?: string }>;
}) {
  const sp = await searchParams;
  const defaultCompany = sp.company?.trim() || "";
  const opts = await loadDealFormOptions();

  return (
    <div className="space-y-6">
      <BackLink href="/online/vacatures">Terug naar vacatures</BackLink>
      <PageHeader
        title={<>Nieuwe vacature <span id="vacature-titel-live" className="text-ink-500" /></>}
        description="Lees een vacature in (bestand, foto of link) of vul hem zelf in. In vier korte stappen; opslaan kan altijd."
      />
      <DealForm
        action={createDeal}
        submitLabel="Vacature vastleggen"
        cancelHref="/online/vacatures"
        currentRecruiterId={opts.currentId}
        stages={opts.stages}
        recruiters={opts.recruiters}
        targets={opts.targets}
        clients={opts.clients}
        companies={opts.companies}
        vacancies={opts.vacancies}
        vacatureDeals={opts.vacatureDeals}
        contacts={opts.contacts}
        defaultCompany={defaultCompany}
      />
    </div>
  );
}
