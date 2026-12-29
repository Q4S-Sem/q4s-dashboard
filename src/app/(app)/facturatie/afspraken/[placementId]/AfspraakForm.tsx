"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Check, CheckCircle2, ChevronDown } from "lucide-react";
import { Button, SEGMENT_GROEP, segmentVariants } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { SearchSelect } from "@/components/ui/search-select";
import { configVan, getal, isDubbel, maakVol, stappenAan, TOESLAG_NAAM, TOESLAG_SOORTEN, volTarief, wisselEenheid, type AfspraakGeld, type BedragInvoer, type ToeslagInvoer } from "@/lib/afspraak-geld";
import { emptyFormState } from "@/lib/form";
import { computeTimesheetMoney, surchargeName, type SurchargeKind } from "@/lib/toeslag";
import { cn, formatCurrency, formatHours, round2 } from "@/lib/utils";
import { updatePlacement } from "../../../plaatsingen/actions";
import type { AfspraakDossier } from "../data";

const VINK = "mt-0.5 h-4 w-4 shrink-0 rounded border-ink-300 accent-brand-600";
const RIJ = "grid gap-x-4 gap-y-2 border-b border-ink-100 px-4 py-3 last:border-b-0 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_5.5rem] md:items-center";

/** Velden in het ingeklapte blok Persoonsgegevens; mist er een, dan staat het open. */
const PERSOON_VELDEN = ["bill_phone", "bill_email", "bill_address", "bill_postalCode", "bill_dateOfBirth", "bill_nationality", "bill_bsn"];

/** Waar je heen springt als je op een ontbrekend gegeven klikt. */
const PLEK: Record<string, string> = {
  Klant: "clientId", Inkooptarief: "inkoop", Verkooptarief: "verkoop", "Verkoop lager dan inkoop": "verkoop",
  Telefoon: "bill_phone", "E-mail": "bill_email", Adres: "bill_address", "Postcode & plaats": "bill_postalCode",
  Geboortedatum: "bill_dateOfBirth", Nationaliteit: "bill_nationality", IBAN: "bill_iban",
  ...Object.fromEntries(TOESLAG_SOORTEN.map((k) => [`${TOESLAG_NAAM[k]} telt dubbel`, `toeslag-${k}`])),
  Bedrijfsnaam: "bill_companyName", "KvK-nummer": "bill_kvkNumber", "BTW-nummer": "bill_vatNumber", BSN: "bill_bsn",
};

function Blok({ titel, uitleg, inklap, children }: {
  titel: string; uitleg?: string;
  /** Minder belangrijk voor de factuur: dicht te klappen, met de beginstand erbij. */
  inklap?: "open" | "dicht"; children: React.ReactNode;
}) {
  if (inklap) {
    return (
      <details open={inklap === "open"} className="group rounded-lg border border-ink-200 bg-white">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-ink-900">{titel}</span>
            {uitleg && <span className="mt-0.5 block text-[13px] text-ink-500">{uitleg}</span>}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-ink-500 transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-ink-100">{children}</div>
      </details>
    );
  }
  return (
    <section className="rounded-lg border border-ink-200 bg-white">
      <div className="border-b border-ink-100 px-4 py-3">
        <h2 className="text-[15px] font-semibold text-ink-900">{titel}</h2>
        {uitleg && <p className="mt-0.5 text-[13px] text-ink-500">{uitleg}</p>}
      </div>
      {children}
    </section>
  );
}

function Vinkje({ label, sub, ...props }: { label: string; sub: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5">
      <input type="checkbox" className={VINK} {...props} />
      <span>
        <span className="block text-[13px] font-medium text-ink-900">{label}</span>
        <span className="block text-[12.5px] text-ink-500">{sub}</span>
      </span>
    </label>
  );
}

/** Een bedrag of percentage, met de eenheid erachter. */
function Getal({ waarde, zet, label, achter, id, className }: {
  waarde: string; zet: (v: string) => void; label: string; achter?: string; id?: string; className?: string;
}) {
  return (
    <span className={cn("relative block", className)}>
      <NumberInput id={id} value={waarde} onChange={(e) => zet(e.target.value)} min={0} step="any" inputMode="decimal" placeholder="0" aria-label={label} className={cn("text-right tabular-nums", achter && (achter.length > 1 ? "pr-14" : "pr-8"))} />
      {achter && <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-ink-500">{achter}</span>}
    </span>
  );
}

/** Kopje boven een bedrag op de telefoon; op een breed scherm staat het in de tabelkop. */
const Kant = ({ children }: { children: React.ReactNode }) => <span className="mb-1 block text-xs font-medium text-ink-500 md:hidden">{children}</span>;

const Marge = ({ koop, verkoop, toon }: { koop: number; verkoop: number; toon: boolean }) => {
  const m = round2(verkoop - koop);
  return (
    <span className={cn("text-[13px] font-semibold tabular-nums md:text-right", !toon ? "text-ink-300" : m < 0 ? "text-red-700" : "text-ink-900")}>
      <span className="font-medium text-ink-500 md:hidden">Marge </span>
      {toon ? formatCurrency(m) : "–"}
    </span>
  );
};

/** Eén punt uit "Dit moet kloppen". Klikken springt naar het veld. */
type Punt = { label: string; waarde: string; sub?: string; veld: string; stand?: "mist" | "let op" };

const GEWONE_WEEK = [8, 8, 8, 8, 8, 0, 0].map(String);
const DRUKKE_WEEK = [11, 11, 10, 10, 8, 6, 0].map(String);
const DAGEN = ["ma", "di", "wo", "do", "vr", "za", "zo"];

export function AfspraakForm({ d, echt }: { d: AfspraakDossier; echt: boolean }) {
  const [state, opslaan, bezig] = React.useActionState(updatePlacement, emptyFormState);
  const [soort, setSoort] = React.useState(d.soort);
  const [klantId, setKlantId] = React.useState(d.clientId);
  const [g, setG] = React.useState(d.geld);
  const [uren, setUren] = React.useState(GEWONE_WEEK);
  const [los, setLos] = React.useState("2");
  const [km, setKm] = React.useState("100");

  // Wat er nu in de gewone velden staat, zodat het overzicht bovenaan direct meeloopt.
  const [nu, setNu] = React.useState<Record<string, FormDataEntryValue>>(() => ({
    ...d.velden,
    ...Object.fromEntries(Object.entries(d.vinkjes).filter(([, aan]) => aan).map(([k]) => [k, "on"])),
  }));
  const tekst = (k: string) => String(nu[k] ?? "").trim();

  const zzp = soort === "ZZP";
  const inDienst = soort === "LOONDIENST";
  const klant = d.klanten.find((k) => k.id === klantId);
  const fout = state.fieldErrors ?? {};
  const stappen = stappenAan(g);
  const per = g.eenheid === "DAY" ? "dag" : "uur";
  const zet = (x: Partial<AfspraakGeld>) => setG((oud) => ({ ...oud, ...x }));
  const zetToeslag = (k: SurchargeKind, x: Partial<ToeslagInvoer>) =>
    setG((oud) => ({
      ...oud,
      // Een overurenstap zonder vanaf-uur kan niet; 8 uur is de gewone werkdag.
      vanaf: (k === "weekday" || k === "weekday2") && x.aan && !oud.vanaf ? "8" : oud.vanaf,
      toeslagen: { ...oud.toeslagen, [k]: { ...oud.toeslagen[k], ...x } },
    }));

  const config = configVan(g, inDienst);
  const geld = computeTimesheetMoney(
    {
      // Een gewone week zonder feestdagen: maandag 11 januari 2027 en verder.
      entries: uren.map((u, i) => ({ date: new Date(2027, 0, 11 + i, 12), hours: getal(u) })),
      overtimeHours: g.overuren.aan && !g.allIn ? getal(los) : 0,
      kilometers: g.km.aan ? getal(km) : 0,
    },
    config,
  );
  const soorten = [...new Set([...geld.buy.surcharges, ...geld.sell.surcharges].map((r) => r.type))];
  const regels = [
    { label: geld.days != null ? `${geld.days} dagen` : `${formatHours(geld.hours)} uur, gewoon tarief`, koop: geld.buy.base, verkoop: geld.sell.base },
    ...soorten.map((t) => {
      const b = geld.buy.surcharges.find((r) => r.type === t);
      const s = geld.sell.surcharges.find((r) => r.type === t);
      const naam = t === "weekend" ? surchargeName(t) : TOESLAG_NAAM[t];
      return { label: `${naam}, extra over ${formatHours((b ?? s)!.hours)} ${per}`, koop: b?.amount ?? 0, verkoop: s?.amount ?? 0 };
    }),
    ...(geld.overtimeHours > 0 ? [{ label: `${formatHours(geld.overtimeHours)} losse overuren`, koop: geld.buy.overtime, verkoop: geld.sell.overtime }] : []),
    ...(geld.kilometers > 0 ? [{ label: `${formatHours(geld.kilometers)} km`, koop: geld.buy.km, verkoop: geld.sell.km }] : []),
  ];

  const veld = (naam: string, label: string, x: { hint?: string; type?: string; className?: string; required?: boolean; placeholder?: string } = {}) => (
    <Field label={label} htmlFor={naam} hint={x.hint} error={fout[naam]} className={x.className} required={x.required}>
      {x.type === "date" ? (
        <DateInput id={naam} name={naam} defaultValue={d.velden[naam] ?? ""} required={x.required} />
      ) : (
        <Input id={naam} name={naam} type={x.type} step={x.type === "number" ? "any" : undefined} min={x.type === "number" ? 0 : undefined} defaultValue={d.velden[naam] ?? ""} required={x.required} placeholder={x.placeholder} />
      )}
    </Field>
  );
  const vink = (naam: string, label: string, sub: string) => <Vinkje id={naam} name={naam} defaultChecked={d.vinkjes[naam]} label={label} sub={sub} />;

  const toeslagRij = (k: SurchargeKind, titel: string, uitleg: string) => {
    const t = g.toeslagen[k];
    if (!t.aan) return null;
    const kant = (zijde: "buy" | "sell") => {
      const x = t[zijde];
      const basis = zijde === "buy" ? g.inkoop : g.verkoop;
      const wie = zijde === "buy" ? "wij betalen" : "klant betaalt";
      return (
        <div>
          <Kant>{zijde === "buy" ? "Wij betalen" : "Klant betaalt"}</Kant>
          <div className="flex items-center gap-2">
            <div className={SEGMENT_GROEP}>
              {(["PCT", "FIXED"] as const).map((u) => (
                <button key={u} type="button" aria-pressed={x.unit === u} aria-label={`${titel}, ${wie}: ${u === "PCT" ? "percentage bovenop het gewone tarief" : "volledig tarief"}`} onClick={() => zetToeslag(k, { [zijde]: wisselEenheid(basis, x, u) })} className={segmentVariants(x.unit === u, "px-2")}>
                  {u === "PCT" ? "%" : "€"}
                </button>
              ))}
            </div>
            <Getal className="w-20" waarde={x.waarde} zet={(waarde) => zetToeslag(k, { [zijde]: { ...x, waarde } })} label={`${titel}, ${wie}`} />
            <span className="text-[12.5px] whitespace-nowrap text-ink-500 tabular-nums">{x.unit === "PCT" || !x.waarde ? `= ${formatCurrency(volTarief(basis, x))}` : `per ${per}`}</span>
          </div>
        </div>
      );
    };
    const dubbel = (!inDienst && isDubbel(g.inkoop, t.buy)) || isDubbel(g.verkoop, t.sell);
    const hersteld = { buy: maakVol(g.inkoop, t.buy), sell: maakVol(g.verkoop, t.sell) };
    return (
      <div key={k} id={`toeslag-${k}`} tabIndex={-1} className={RIJ}>
        <Vinkje checked={t.aan} onChange={(e) => zetToeslag(k, { aan: e.target.checked })} label={titel} sub={uitleg} />
        {inDienst ? <span className="text-[13px] text-ink-500">via zijn loon</span> : kant("buy")}
        {kant("sell")}
        <Marge koop={volTarief(g.inkoop, t.buy)} verkoop={volTarief(g.verkoop, t.sell)} toon={!inDienst} />
        {dubbel && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-red-50 px-3 py-2 text-[13px] text-red-800 md:col-span-4">
            <span>
              Nu {isDubbel(g.verkoop, t.sell) ? `betaalt de klant ${formatCurrency(volTarief(g.verkoop, t.sell))}` : `betalen wij ${formatCurrency(volTarief(g.inkoop, t.buy))}`} per {per}: het tarief is opgeteld bij het gewone tarief.
            </span>
            <Button type="button" size="sm" variant="outline" onClick={() => zetToeslag(k, hersteld)}>
              Maak er {inDienst ? "" : `${formatCurrency(volTarief(g.inkoop, hersteld.buy))} inkoop en `}{formatCurrency(volTarief(g.verkoop, hersteld.sell))} verkoop van
            </Button>
          </div>
        )}
      </div>
    );
  };

  const bedragRij = (k: "overuren" | "km", titel: string, uitleg: string, achter: string) => {
    const x: BedragInvoer = g[k];
    if (!x.aan) return null;
    return (
      <div className={RIJ}>
        <Vinkje checked={x.aan} onChange={(e) => zet({ [k]: { ...x, aan: e.target.checked } })} label={titel} sub={uitleg} />
        {inDienst ? (
          <span className="text-[13px] text-ink-500">via zijn loon</span>
        ) : (
          <div><Kant>Wij betalen</Kant><Getal className="w-32" waarde={x.buy} zet={(buy) => zet({ [k]: { ...x, buy } })} label={`${titel}, wij betalen`} achter={achter} /></div>
        )}
        <div><Kant>Klant betaalt</Kant><Getal className="w-32" waarde={x.sell} zet={(sell) => zet({ [k]: { ...x, sell } })} label={`${titel}, klant betaalt`} achter={achter} /></div>
        <Marge koop={getal(x.buy)} verkoop={getal(x.sell)} toon={!inDienst} />
      </div>
    );
  };

  // Wat (nog) niet is afgesproken, om alsnog aan te vinken.
  const over: { naam: string; aan: () => void }[] = [
    ...(g.allIn ? [] : TOESLAG_SOORTEN)
      .filter((k) => !g.toeslagen[k].aan && (g.eenheid === "HOUR" || (k !== "weekday" && k !== "weekday2")))
      .map((k) => ({ naam: TOESLAG_NAAM[k], aan: () => zetToeslag(k, { aan: true }) })),
    ...(g.allIn || g.overuren.aan ? [] : [{ naam: "Losse overuren", aan: () => zet({ overuren: { ...g.overuren, aan: true } }) }]),
    ...(g.km.aan ? [] : [{ naam: "Kilometers", aan: () => zet({ km: { ...g.km, aan: true } }) }]),
  ];

  const spring = (id: string) => {
    const el = document.getElementById(id);
    const dicht = el?.closest("details");
    if (dicht) dicht.open = true;
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    el?.focus({ preventScroll: true });
  };
  const { blokkeert, letOp } = d.stand;
  const persoonMist = [...blokkeert, ...letOp].some((x) => PERSOON_VELDEN.includes(PLEK[x]));

  const [koop, verkoop] = [getal(g.inkoop), getal(g.verkoop)];
  const mail = tekst("invoiceEmail") || klant?.mail || "";
  const punten: Punt[] = [
    { label: "Klant", waarde: klant?.naam ?? "Nog kiezen", sub: klant ? `factuur ${klant.ritme.toLowerCase()}` : undefined, veld: "clientId", stand: klant ? undefined : "mist" },
    inDienst
      ? { label: "Wij betalen", waarde: "Loon", sub: "stuurt geen factuur", veld: "employmentType" }
      : { label: "Wij betalen", waarde: koop > 0 ? formatCurrency(koop) : "Nog invullen", sub: `per ${per}, zonder btw`, veld: "inkoop", stand: koop > 0 ? undefined : "mist" },
    { label: "Klant betaalt", waarde: verkoop > 0 ? formatCurrency(verkoop) : "Nog invullen", sub: `per ${per}, zonder btw`, veld: "verkoop", stand: verkoop > 0 ? undefined : "mist" },
    { label: "Marge", waarde: koop > 0 && verkoop > 0 ? formatCurrency(round2(verkoop - koop)) : "–", sub: `per ${per}`, veld: "verkoop", stand: koop > 0 && verkoop > 0 && verkoop < koop ? "let op" : undefined },
    { label: "Onze factuur gaat naar", waarde: mail || "Geen e-mailadres", sub: nu.salesVatReverseCharge ? "0%, btw verlegd" : "21% btw", veld: "invoiceEmail", stand: mail ? undefined : "let op" },
    { label: "Nummer op onze factuur", waarde: tekst("poNumber") || "Geen PO-nummer", sub: "PO of referentie", veld: "poNumber" },
  ];
  if (zzp) {
    punten.push(
      { label: "Wij betalen op", waarde: tekst("bill_iban") || "Geen IBAN", sub: `binnen ${tekst("paymentTermDays") || "30"} dagen`, veld: "bill_iban", stand: tekst("bill_iban") ? undefined : "let op" },
      { label: "Btw op zijn factuur", waarde: nu.vatReverseCharge ? "0%, btw verlegd" : "21% btw", sub: tekst("bill_vatNumber") || "geen btw-nummer", veld: "vatReverseCharge", stand: tekst("bill_vatNumber") ? undefined : "mist" },
    );
  }

  return (
    <form
      // Zelf versturen: anders maakt React de velden leeg als de server een fout teruggeeft.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        React.startTransition(() => opslaan(data));
      }}
      onChange={(e) => setNu(Object.fromEntries(new FormData(e.currentTarget)))}
      // Een fout in een dichtgeklapt blok moet te zien zijn, anders lijkt Opslaan niets te doen.
      onInvalidCapture={(e) => {
        const dicht = (e.target as HTMLElement).closest("details");
        if (dicht) dicht.open = true;
      }}
      // Altijd de opgeslagen gegevens tonen, nooit een oud concept uit deze browser.
      data-no-persist
      className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]"
    >
      <input type="hidden" name="vanaf" value="afspraken" />
      <input type="hidden" name="id" value={d.id} />
      <input type="hidden" name="consultantId" value={d.consultantId} />
      <input type="hidden" name="bill_consultantId" value={d.consultantId} />
      <input type="hidden" name="status" value={d.status} />
      {Object.entries(config).map(([k, v]) => (v === false ? null : <input key={k} type="hidden" name={k} value={v === null ? "" : String(v)} />))}

      <div className="min-w-0 space-y-4">
        <section className="overflow-hidden rounded-lg border border-ink-200 bg-white">
          <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 border-b px-4 py-3 text-[13px]", blokkeert.length ? "border-red-200 bg-red-50 text-red-800" : letOp.length ? "border-amber-200 bg-amber-50 text-amber-900" : "border-emerald-200 bg-emerald-50 text-emerald-800")}>
            {blokkeert.length || letOp.length ? <AlertTriangle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0" />}
            <strong className="font-semibold">
              {blokkeert.length ? "Kan nog niet op de factuur. Eerst oplossen:" : letOp.length ? "Factureren kan. Nog aanvullen:" : "Compleet, deze persoon kan gefactureerd worden."}
            </strong>
            {[...blokkeert, ...letOp].map((x, i) => (
              <React.Fragment key={x}>
                {i > 0 && i === blokkeert.length && <span>Mag later:</span>}
                <button type="button" onClick={() => spring(PLEK[x] ?? "")} className="font-medium underline underline-offset-2">{x}</button>
              </React.Fragment>
            ))}
          </div>
          <h2 className="px-4 pt-3 text-[15px] font-semibold text-ink-900">Dit moet kloppen voor de factuur</h2>
          <div className="grid gap-px p-2 sm:grid-cols-2 lg:grid-cols-4">
            {punten.map((p) => (
              <button key={p.label} type="button" onClick={() => spring(p.veld)} className="min-w-0 rounded-md px-2 py-2 text-left hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-200 focus-visible:outline-none">
                <span className="block text-[12.5px] text-ink-500">{p.label}</span>
                <span className={cn("block truncate text-[15px] font-bold tabular-nums", p.stand === "mist" ? "text-red-700" : p.stand ? "text-amber-700" : "text-ink-900")} title={p.waarde}>{p.waarde}</span>
                {p.sub && <span className="block truncate text-[12.5px] text-ink-500">{p.sub}</span>}
              </button>
            ))}
          </div>
        </section>

        <Blok titel="Wie en waar">
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Field label="Klant" htmlFor="clientId" hint="Deze klant krijgt de factuur." error={fout.clientId}>
              <SearchSelect id="clientId" name="clientId" defaultValue={d.clientId} onValueChange={setKlantId} options={d.klanten.map((k) => ({ value: k.id, label: k.naam }))} placeholder="Typ een klant om te zoeken…" emptyText="Geen klant gevonden." />
            </Field>
            <Field label="Hoe werkt hij voor ons?" htmlFor="employmentType" hint={zzp ? "We verwachten elke week een timesheet én zijn factuur." : "We verwachten alleen een timesheet, geen factuur."}>
              <Select id="employmentType" name="employmentType" defaultValue={d.soort} onValueChange={setSoort}>
                <option value="ZZP">Stuurt ons een factuur (zzp of eigen bedrijf)</option>
                <option value="LOONDIENST">In dienst bij Q4S</option>
                {d.soort === "UITZEND" && <option value="UITZEND">Uitzend, zonder factuur</option>}
              </Select>
            </Field>
            {veld("title", "Functie", { required: true })}
            {veld("workLocation", "Werklocatie", { hint: "Staat op de factuur." })}
            {veld("startDate", "Eerste werkdag", { type: "date", required: true })}
            {veld("endDate", "Laatste werkdag", { type: "date", hint: "Leeg zolang hij doorwerkt. Komt hij later terug? Gebruik dan de schakelaar bovenaan." })}
          </div>
        </Blok>

        <Blok titel="Tarieven" uitleg="Zonder btw. Bij een toeslag vul je een percentage in, of kies je € en vul je het volledige tarief in.">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-ink-100 px-4 py-3">
            <div className={SEGMENT_GROEP}>
              {([["HOUR", "Per uur"], ["DAY", "Per dag"]] as const).map(([v, l]) => (
                <button key={v} type="button" aria-pressed={g.eenheid === v} onClick={() => zet({ eenheid: v })} className={segmentVariants(g.eenheid === v)}>{l}</button>
              ))}
            </div>
            <Vinkje checked={g.allIn} onChange={(e) => zet({ allIn: e.target.checked })} label="All-in tarief" sub="Eén tarief voor alles, alleen kilometers komen er nog bij" />
          </div>
          <div className={cn(RIJ, "hidden py-2 text-xs font-semibold text-ink-500 md:grid")}>
            <span>Soort {per}</span><span>Wij betalen</span><span>Klant betaalt</span><span className="text-right">Marge</span>
          </div>
          <div className={RIJ}>
            <span className="text-[13px] font-semibold text-ink-900">Gewoon {per}</span>
            <div><Kant>{inDienst ? "Loonkosten" : "Wij betalen"}</Kant><Getal id="inkoop" className="w-32" waarde={g.inkoop} zet={(inkoop) => zet({ inkoop })} label={inDienst ? "Loonkosten, mag leeg" : "Inkooptarief"} achter="€" /></div>
            <div><Kant>Klant betaalt</Kant><Getal id="verkoop" className="w-32" waarde={g.verkoop} zet={(verkoop) => zet({ verkoop })} label="Verkooptarief" achter="€" /></div>
            <Marge koop={getal(g.inkoop)} verkoop={getal(g.verkoop)} toon={getal(g.inkoop) > 0 && getal(g.verkoop) > 0} />
          </div>
          {!g.allIn && (
            <>
              {g.eenheid === "HOUR" && (
                <>
                  {toeslagRij("weekday", "Overuren op een werkdag, stap 1", stappen ? `De eerste ${g.stap1 || 0} uur na ${g.vanaf || "…"} uur werk` : "De eerste overuren van de dag")}
                  {toeslagRij("weekday2", "Overuren op een werkdag, stap 2", stappen ? `Alles na ${getal(g.vanaf) + getal(g.stap1)} uur werk op een dag` : "Alle overuren daarna")}
                  {stappen && (
                    <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 bg-ink-50 px-4 py-3 text-[13px] text-ink-700">
                      Overuren gaan in na
                      <Getal className="w-16" waarde={g.vanaf} zet={(vanaf) => zet({ vanaf })} label="Overuren gaan in na zoveel uur per dag" />
                      uur per dag. Stap 1 duurt
                      <Getal className="w-16" waarde={g.stap1} zet={(stap1) => zet({ stap1 })} label="Aantal uren in stap 1" />
                      uur.
                      {fout.otFromHours && <span className="w-full text-xs text-red-600">{fout.otFromHours}</span>}
                    </div>
                  )}
                </>
              )}
              {toeslagRij("saturday", "Zaterdag", "Alle uren op zaterdag")}
              {toeslagRij("sunday", "Zondag", g.eenheid === "HOUR" && (stappen || g.feestdag) ? "Alle uren op zondag en feestdagen" : "Alle uren op zondag")}
              {g.eenheid === "HOUR" && g.toeslagen.sunday.aan && (
                <div className="border-b border-ink-100 bg-ink-50 px-4 py-3">
                  <Vinkje checked={stappen || g.feestdag} disabled={stappen} onChange={(e) => zet({ feestdag: e.target.checked })} label="Feestdagen tellen als zondag" sub={stappen ? "Hoort bij de overurenafspraak" : "Bijvoorbeeld Koningsdag op een dinsdag"} />
                </div>
              )}
              {toeslagRij("shift", "Ploegendienst", "Over alle uren van de week")}
              {toeslagRij("offshore", "Offshore", "Over alle uren van de week")}
              {toeslagRij("abroad", "Buitenland", "Over alle uren van de week")}
              {bedragRij("overuren", "Losse overuren met een eigen tarief", "Alleen als ze apart op de timesheet staan", "€/u")}
            </>
          )}
          {bedragRij("km", "Kilometers", "Per gereden kilometer", "€/km")}
          {over.length > 0 && (
            <div className="bg-ink-50 px-4 py-3 text-[13px]">
              <p className="text-ink-500">Niet afgesproken. Vink aan wat toch geldt:</p>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                {over.map((o) => (
                  <label key={o.naam} className="flex cursor-pointer items-center gap-2 text-ink-900">
                    <input type="checkbox" checked={false} onChange={o.aan} className="h-4 w-4 rounded border-ink-300 accent-brand-600" /> {o.naam}
                  </label>
                ))}
              </div>
            </div>
          )}
        </Blok>

        <Blok titel="Onze factuur aan de klant" uitleg="Leeg betekent: de gegevens van de klant zelf.">
          {klant && (
            <p className="border-b border-ink-100 px-4 py-3 text-[13px] text-ink-700">
              {klant.naam}: factuur {klant.ritme.toLowerCase()}, betaalt binnen {klant.termijn} dagen{klant.mail ? `, naar ${klant.mail}` : ", nog geen factuuradres"}.{" "}
              {echt && <Link href={`/klanten/${klant.id}/bewerken`} className="font-medium underline underline-offset-2">Aanpassen voor deze klant</Link>}
            </p>
          )}
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            {veld("poNumber", "PO- of referentienummer")}
            {veld("invoiceAttention", "Ter attentie van")}
            {veld("projectManager", "Projectmanager")}
            {veld("invoiceEmail", "Factuur mailen naar", { type: "email" })}
            {veld("invoiceEmail2", "Ook mailen naar", { type: "email" })}
            <div className="sm:pt-6">{vink("salesVatReverseCharge", "Btw verlegd naar de klant", "De klant krijgt 0% btw, bijvoorbeeld een Duitse klant")}</div>
          </div>
        </Blok>

        {zzp && (
          <Blok titel="Zijn factuur aan ons">
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              {veld("bill_companyName", "Bedrijfsnaam")}
              {veld("bill_iban", "IBAN", { hint: "Staat er een ander nummer op zijn factuur, dan krijg je een melding." })}
              {veld("bill_kvkNumber", "KvK-nummer")}
              {veld("bill_vatNumber", "Btw-nummer")}
              {veld("paymentTermDays", "Wij betalen binnen (dagen)", { type: "number", hint: d.contract && String(d.contract.termijn) !== d.velden.paymentTermDays ? `In het contract staat ${d.contract.termijn} dagen.` : "Na zijn factuurdatum. Bepaalt de datum in Inkoop en het bankbestand." })}
              <div className="sm:pt-6">{vink("vatReverseCharge", "Btw verlegd naar ons", "Zijn factuur hoort 0% btw te hebben")}</div>
            </div>
          </Blok>
        )}

        <Blok titel="Uitzonderingen bij de controle" uitleg="Alleen nodig als het bij deze persoon anders gaat." inklap={d.vinkjes.hoursViaPortal || d.vinkjes.alwaysReview || d.vinkjes.noReminder || d.velden.maxPaidHoursPerDay ? "open" : "dicht"}>
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            {vink("hoursViaPortal", "Uren komen uit het klantportaal", "Dan is er geen handtekening op de timesheet nodig")}
            {vink("alwaysReview", "Altijd zelf controleren", "Gaat niet mee met alle groene weken tegelijk verwerken")}
            {vink("noReminder", "Geen automatische herinnering", "Als je hem liever zelf belt")}
            {veld("maxPaidHoursPerDay", "Hoogstens te betalen uren per dag", { type: "number", hint: "Leeg is geen maximum." })}
          </div>
        </Blok>

        <Blok titel="Persoonsgegevens" uitleg="Voor contracten en herinneringen, staat niet op de factuur." inklap={persoonMist ? "open" : "dicht"}>
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            {veld("bill_phone", "Telefoon")}
            {veld("bill_email", "E-mail", { type: "email", hint: "Hier gaan herinneringen naartoe." })}
            {veld("bill_address", "Adres")}
            <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3">
              {veld("bill_postalCode", "Postcode")}
              {veld("bill_city", "Plaats")}
            </div>
            {veld("bill_dateOfBirth", "Geboortedatum", { type: "date" })}
            {veld("bill_nationality", "Nationaliteit")}
            {!zzp && veld("bill_bsn", "BSN")}
            <Field label="Notitie" htmlFor="notes" className="sm:col-span-2">
              <Textarea id="notes" name="notes" rows={2} defaultValue={d.velden.notes ?? ""} />
            </Field>
          </div>
        </Blok>

        <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-end gap-3 border-t border-ink-200 bg-white/95 px-4 py-3 backdrop-blur">
          {(state.error || Object.keys(fout).length > 0) && (
            <p role="alert" className="mr-auto text-[13px] font-medium text-red-700">
              Niet opgeslagen. {state.error ?? Object.values(fout).join(" ")}
            </p>
          )}
          <Button type="submit" disabled={bezig || !echt} title={echt ? undefined : "In Testmodus wordt er niets opgeslagen"}>
            <Check className="h-4 w-4" /> {bezig ? "Opslaan…" : "Afspraken opslaan"}
          </Button>
        </div>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-16">
        <section className="rounded-lg border border-ink-200 bg-white p-4">
          <h2 className="text-[15px] font-semibold text-ink-900">Zo rekent een week</h2>
          <p className="mt-0.5 text-[13px] text-ink-500">Verandert direct mee met de tarieven.</p>
          <div className={cn(SEGMENT_GROEP, "mt-3")}>
            {([["Gewone week", GEWONE_WEEK], ["Drukke week", DRUKKE_WEEK]] as const).map(([l, u]) => (
              <button key={l} type="button" aria-pressed={uren === u} onClick={() => setUren(u)} className={segmentVariants(uren === u)}>{l}</button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1">
            {DAGEN.map((dag, i) => (
              <label key={dag} className="text-center text-xs text-ink-500">
                {dag}
                <NumberInput value={uren[i]} min={0} max={24} step="any" onChange={(e) => setUren(uren.map((u, j) => (j === i ? e.target.value : u)))} aria-label={`Uren ${dag}`} className="mt-1 [appearance:textfield] px-1 text-center tabular-nums [&::-webkit-inner-spin-button]:appearance-none" />
              </label>
            ))}
          </div>
          {((g.overuren.aan && !g.allIn) || g.km.aan) && (
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-ink-500">
              {g.overuren.aan && !g.allIn && <label>Losse overuren<Getal className="mt-1" waarde={los} zet={setLos} label="Losse overuren" /></label>}
              {g.km.aan && <label>Kilometers<Getal className="mt-1" waarde={km} zet={setKm} label="Kilometers" /></label>}
            </div>
          )}
          <table className="mt-4 w-full text-[13px]">
            <thead>
              <tr className="text-xs text-ink-500">
                <th className="pb-1.5 text-left font-medium">Regel</th>
                <th className="pb-1.5 text-right font-medium">Inkoop</th>
                <th className="pb-1.5 pl-3 text-right font-medium">Verkoop</th>
              </tr>
            </thead>
            <tbody>
              {regels.map((r) => (
                <tr key={r.label} className="border-t border-ink-100 align-top">
                  <td className="py-1.5 pr-2 text-ink-700">{r.label}</td>
                  <td className="py-1.5 text-right whitespace-nowrap tabular-nums">{formatCurrency(r.koop)}</td>
                  <td className="py-1.5 pl-3 text-right whitespace-nowrap tabular-nums">{formatCurrency(r.verkoop)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-ink-300 font-semibold text-ink-900">
                <td className="py-2">Totaal zonder btw</td>
                <td className="py-2 text-right whitespace-nowrap tabular-nums">{formatCurrency(geld.buy.total)}</td>
                <td className="py-2 pl-3 text-right whitespace-nowrap tabular-nums">{formatCurrency(geld.sell.total)}</td>
              </tr>
            </tfoot>
          </table>
          <p className={cn("mt-1 flex items-baseline justify-between gap-3 rounded-md px-3 py-2.5 text-[13px] font-semibold", geld.margin < 0 ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800")}>
            {inDienst && !getal(g.inkoop) ? "Omzet, loonkosten niet ingevuld" : "Marge deze week"} <span className="text-[17px] tabular-nums">{formatCurrency(geld.margin)}</span>
          </p>
          {geld.sell.total > 0 && TOESLAG_SOORTEN.every((k) => !g.toeslagen[k].aan) && !g.allIn && (
            <p className="mt-2 text-[12.5px] text-ink-500">Er zijn geen toeslagen afgesproken: overuren en weekend rekenen tegen het gewone tarief.</p>
          )}
        </section>

        {d.contract && (
          <section className="rounded-lg border border-ink-200 bg-white p-4 text-[13px]">
            <h2 className="text-[15px] font-semibold text-ink-900">In het contract</h2>
            <p className="mt-0.5 text-ink-500">{d.contract.nummer ?? "Zonder nummer"}, {d.contract.getekend ? "getekend" : "nog niet getekend"}</p>
            <dl className="mt-2">
              {d.contract.regels.map(([l, v]) => (
                <div key={l} className="flex justify-between gap-3 border-t border-ink-100 py-1.5"><dt className="text-ink-500">{l}</dt><dd className="text-right text-ink-900">{v}</dd></div>
              ))}
            </dl>
          </section>
        )}
      </aside>
    </form>
  );
}
