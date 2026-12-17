import Link from "next/link";
import { AppIcon, type AppIconName } from "@/components/ui/app-icon";

export type AppTegel = {
  href: string;
  label: string;
  /** Eén regel uitleg; wijkt voor de teller zodra er acties openstaan. */
  sub: string;
  illustration: AppIconName;
  count: number;
};

/**
 * Het startscherm: elke werkplek als tegel van 96px met zijn illustratie-icoon.
 * De icoon-animaties lopen altijd door (`icons-play`); alleen wie in het
 * besturingssysteem "minder beweging" aan heeft, ziet ze stil (dat zit in de CSS).
 */
export function AppsRaster({ apps }: { apps: AppTegel[] }) {
  return (
    <div className="icons-play grid grid-cols-3 gap-x-1 gap-y-4 sm:gap-x-3 sm:gap-y-6 md:grid-cols-4 lg:grid-cols-6">
      {apps.map((app, i) => (
        <Link
          key={app.href}
          href={app.href}
          className="group animate-tile-pop flex min-w-0 flex-col items-center gap-2 sm:gap-3 rounded-lg px-1.5 pb-2.5 pt-1.5 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
          style={{ animationDelay: `${i * 45 + 100}ms` }}
        >
          <span className="grid size-16 place-items-center rounded-2xl max-sm:[&_svg]:size-9 sm:size-24 sm:rounded-[24px] border border-ink-100 bg-white shadow-[0_2px_4px_rgb(16_24_40/0.03),0_10px_24px_rgb(16_24_40/0.07)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] group-hover:-translate-y-1 group-hover:scale-[1.04] group-hover:shadow-[0_4px_8px_rgb(16_24_40/0.04),0_18px_36px_rgb(255_95_70/0.16)]">
            <AppIcon name={app.illustration} size={52} animate />
          </span>
          <span className="flex min-w-0 max-w-full flex-col items-center gap-1">
            <span className="max-w-full text-xs leading-tight sm:truncate sm:text-[14px] font-semibold text-ink-900">{app.label}</span>
            {app.count > 0 ? (
              <span
                className="rounded-md bg-brand-50 px-1.5 py-px text-[12px] font-semibold tabular-nums text-brand-700"
                aria-label={`${app.count} openstaande acties`}
              >
                {app.count > 99 ? "99+" : app.count} open
              </span>
            ) : (
              <span className="hidden max-w-full truncate text-[12px] text-ink-400 sm:block">{app.sub}</span>
            )}
          </span>
        </Link>
      ))}
    </div>
  );
}
