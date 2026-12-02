import { Globe, Lock } from "lucide-react";
import { getLogoSrc } from "@/lib/branding";
import { AppIcon, type AppIconName } from "@/components/ui/app-icon";

/**
 * Gedeelde schil voor de openbare auth-pagina's (login, wachtwoord vergeten/
 * herstellen). Opzet zoals de grote platforms (Databricks, Stripe, Linear):
 * één gecentreerde witte kaart op een lichte achtergrond met een zachte
 * merkgloed en een vervagend stippenraster. Op brede schermen zweven de
 * werkplek-iconen rustig rond de kaart (puur decoratie, aria-hidden; staan
 * stil bij prefers-reduced-motion).
 */
const ZWEVEND: { name: AppIconName; pos: string; delay: string }[] = [
  { name: "receipt", pos: "left-[9%] top-[16%] -rotate-6", delay: "0s" },
  { name: "team", pos: "left-[15%] top-[50%] rotate-3", delay: "1.2s" },
  { name: "agenda", pos: "left-[7%] bottom-[12%] rotate-6", delay: "2.4s" },
  { name: "rapport", pos: "right-[9%] top-[14%] rotate-6", delay: "0.6s" },
  { name: "contract", pos: "right-[15%] top-[48%] -rotate-3", delay: "1.8s" },
  { name: "audit", pos: "right-[7%] bottom-[13%] -rotate-6", delay: "3s" },
];

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const logoSrc = getLogoSrc();
  const year = new Date().getFullYear();

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-canvas">
      {/* Achtergrond: merkgloed bovenin + stippenraster dat naar de randen vervaagt. */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-[-18rem] h-[36rem] w-[56rem] -translate-x-1/2 rounded-full bg-brand-200/45 blur-[120px]" />
        <div
          className="absolute inset-0 opacity-60"
          style={{
            backgroundImage: "radial-gradient(#d4d4d8 1px, transparent 1px)",
            backgroundSize: "22px 22px",
            maskImage: "radial-gradient(ellipse 70% 60% at 50% 40%, #000 30%, transparent 75%)",
            WebkitMaskImage: "radial-gradient(ellipse 70% 60% at 50% 40%, #000 30%, transparent 75%)",
          }}
        />
        <div className="icons-play hidden xl:block">
          {ZWEVEND.map((z) => (
            <span key={z.name} className={`absolute ${z.pos}`}>
              <span
                className="flex h-20 w-20 items-center justify-center rounded-[20px] border border-ink-100 bg-white shadow-[0_10px_30px_rgba(16,24,40,0.08)] motion-safe:animate-float-y"
                style={{ animationDelay: z.delay }}
              >
                <AppIcon name={z.name} size={44} animate />
              </span>
            </span>
          ))}
        </div>
      </div>

      <main className="relative flex flex-1 items-center justify-center px-5 py-10">
        <div className="animate-fade-up w-full max-w-[420px]">
          <div className="mb-7 flex justify-center">
            {logoSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoSrc} alt="Q4S Project Partners" className="h-12 w-auto object-contain" />
            ) : (
              <span className="text-xl font-bold text-ink-900">Q4S</span>
            )}
          </div>

          <div className="rounded-xl border border-ink-200 bg-white p-7 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_16px_40px_rgba(16,24,40,0.08)] sm:p-9">
            <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-ink-900">{title}</h1>
            <p className="mt-1.5 text-[14px] text-ink-500">{subtitle}</p>
            <div className="mt-7">{children}</div>
            {footer && (
              <div className="mt-6 border-t border-ink-100 pt-5 text-center text-[13px] leading-relaxed text-ink-500">
                {footer}
              </div>
            )}
          </div>

          <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-ink-400">
            <Lock className="h-3.5 w-3.5" /> Beveiligde verbinding · alleen voor Q4S-medewerkers
          </p>
        </div>
      </main>

      <footer className="relative flex items-center justify-between px-6 pb-6 text-xs text-ink-400">
        <span>© {year} Q4S Project Partners</span>
        <span className="inline-flex items-center gap-1.5">
          <Globe className="h-3.5 w-3.5" /> NL
        </span>
      </footer>
    </div>
  );
}
