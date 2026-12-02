import * as React from "react";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { Card } from "./card";
import { buttonVariants } from "./button";
import { AppIcon, type AppIconName } from "./app-icon";

/**
 * A clickable hub tile used on the hub overview pages: an icon, a title,
 * a short description, a primary "open" link and an optional "Nieuw" link.
 *
 * Vormgeving volgt de app-tegels van de v2-mockup: het illustratie-icoon van de
 * werkplek (40px) op een wit vlakje dat bij hover een licht oranje rand krijgt.
 */
export function HubCard({
  icon,
  illustration,
  title,
  description,
  href,
  cta,
  newHref,
}: {
  /** Klein icoon als terugval wanneer er geen illustratie is meegegeven. */
  icon?: React.ReactNode;
  /** Illustratie-icoon van de werkplek — heeft de voorkeur boven `icon`. */
  illustration?: AppIconName;
  title: string;
  description: string;
  href: string;
  cta: string;
  newHref?: string;
}) {
  return (
    <Card className="q4s-hoverable group flex flex-col p-6">
      <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-ink-100 bg-white text-brand-600 transition-transform duration-300 group-hover:-translate-y-0.5">
        {illustration ? <AppIcon name={illustration} size={40} animate /> : icon}
      </div>
      <h3 className="mt-5 text-lg font-semibold tracking-[-0.01em] text-ink-900">
        {title}
      </h3>
      <p className="mt-1.5 flex-1 text-sm text-ink-400">{description}</p>
      <div className="mt-5 flex items-center gap-2">
        <Link href={href} className={buttonVariants({ variant: "outline", size: "sm" })}>
          {cta}{" "}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
        {newHref && (
          <Link href={newHref} className={buttonVariants({ size: "sm" })}>
            <Plus className="h-4 w-4" /> Nieuw
          </Link>
        )}
      </div>
    </Card>
  );
}
