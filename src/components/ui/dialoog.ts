import { cn } from "@/lib/utils";

/**
 * Eén stijl voor elke waarschuwing/bevestiging in het dashboard (ConfirmSubmit,
 * ConfirmSave, ConfirmCancel, UnsavedGuard): rustig wit vlak, icoon in een
 * zachte ring naast titel + uitleg, en een grijze knoppenbalk onderin waarin de
 * knoppen rechts staan (op hun eigen breedte, lopen nooit buiten het vak; past het
 * niet op één regel dan breken ze af, op de telefoon onder elkaar).
 */
export const DIALOOG = {
  laag: "q4s-mobile-dialog fixed inset-0 z-[100] flex items-center justify-center p-4",
  achter: "animate-overlay-in fixed inset-0 bg-ink-900/40 backdrop-blur-[2px]",
  paneel:
    "q4s-mobile-dialog-panel animate-dialog-in relative z-10 w-full grid max-w-[460px] grid-cols-[40px_minmax(0,1fr)] content-start gap-x-4 overflow-hidden rounded-xl border border-ink-200 bg-white px-6 pt-6 shadow-[0_24px_60px_-16px_rgb(0_0_0/0.3)]",
  titel: "col-start-2 pt-0.5 text-[15px] font-semibold leading-snug text-ink-900",
  uitleg: "col-start-2 mt-1 text-[13px] leading-relaxed text-ink-500",
  knoppen:
    "col-span-2 -mx-6 mt-6 flex flex-col-reverse gap-2 border-t border-ink-100 bg-ink-50 px-6 py-4 sm:flex-row sm:flex-wrap sm:justify-end [&>*]:whitespace-nowrap",
};

export function dialoogIcoon(toon: "rood" | "amber") {
  return cn(
    "row-span-2 flex h-10 w-10 items-center justify-center rounded-full ring-[6px] [&_svg]:h-[18px] [&_svg]:w-[18px]",
    toon === "rood" ? "bg-red-50 text-red-600 ring-red-50/60" : "bg-amber-50 text-amber-600 ring-amber-50/60",
  );
}
