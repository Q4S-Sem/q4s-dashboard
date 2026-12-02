import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { currentUser, authRequired } from "@/lib/session";
import { AuthShell } from "@/components/auth-shell";

export const metadata = { title: "Inloggen — Q4S" };
export const dynamic = "force-dynamic";

// Inloggen gaat (voorlopig) alleen via het Microsoft-werkaccount. Het
// wachtwoordformulier (LoginForm + actions.ts) blijft in de code staan zodat
// het terug kan, maar wordt hier niet meer getoond.
const FOUTEN: Record<string, string> = {
  "niet-ingesteld": "Inloggen met Microsoft is nog niet ingesteld. Neem contact op met de beheerder.",
  sessie: "Inloggen is tijdelijk niet beschikbaar (sessiesleutel ontbreekt). Neem contact op met de beheerder.",
  verlopen: "De inlogpoging is verlopen. Probeer het opnieuw.",
  geweigerd: "Je hebt het inloggen bij Microsoft geannuleerd.",
  microsoft: "Microsoft kon je niet aanmelden. Gebruik je Q4S-werkaccount en probeer het opnieuw.",
  "geen-toegang": "Dit Microsoft-account heeft (nog) geen toegang tot het dashboard. Vraag de beheerder om je toe te voegen.",
};

function MicrosoftLogo() {
  return (
    <svg viewBox="0 0 21 21" className="h-[18px] w-[18px]" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ fout?: string }>;
}) {
  // Al ingelogd? Door naar de app.
  if (await currentUser()) redirect("/");
  const { fout } = await searchParams;
  const melding = fout ? (FOUTEN[fout] ?? FOUTEN.microsoft) : null;

  return (
    <AuthShell
      title="Welkom terug"
      subtitle="Log in met je Microsoft-account van Q4S."
      footer={<>Geen toegang? Vraag de beheerder om je account toe te voegen.</>}
    >
      {melding && (
        <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {melding}
        </p>
      )}

      {/* Gewone link (geen POST): de route is een GET, dus werkt ook in alleen-lezen v2. */}
      <a
        href="/api/auth/microsoft"
        className="flex h-11 w-full items-center justify-center gap-3 rounded-md border border-ink-300 bg-white px-4 text-[15px] font-semibold text-ink-900 transition-colors hover:border-ink-400 hover:bg-ink-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
      >
        <MicrosoftLogo /> Inloggen met Microsoft
      </a>

      {!authRequired() && (
        <Link
          href="/"
          className="mt-3 flex h-11 items-center justify-center gap-1.5 rounded-md border border-ink-200 bg-white px-4 py-2.5 text-sm font-medium text-ink-700 transition-colors hover:bg-ink-50"
        >
          Doorgaan zonder inloggen <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </AuthShell>
  );
}
