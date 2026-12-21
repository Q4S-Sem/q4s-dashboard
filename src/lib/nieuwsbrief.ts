// Inschrijvingen voor vacature-alerts en de nieuwsbrief via de footer van q4s.nl.
// Pure logica (geen database) zodat het endpoint en de dashboardpagina hetzelfde
// lezen en de tests zonder Postgres draaien.

export type Inschrijving =
  | { ok: true; email: string; alerts: boolean; newsletter: boolean }
  | { ok: false; fout: string };

const JA = new Set(["on", "true", "1", "ja", "yes"]);
const isJa = (v: unknown) => v === true || (typeof v === "string" && JA.has(v.trim().toLowerCase()));

/** Leest een inschrijving uit JSON of formuliervelden. Honeypot `_gotcha` gevuld = weigeren. */
export function leesInschrijving(input: Record<string, unknown>): Inschrijving {
  if (typeof input._gotcha === "string" && input._gotcha.trim()) return { ok: false, fout: "spam" };
  const email = String(input.email ?? "").trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, fout: "ongeldig e-mailadres" };
  const alerts = isJa(input.alerts);
  const newsletter = isJa(input.nieuwsbrief ?? input.newsletter);
  if (!alerts && !newsletter) return { ok: false, fout: "kies vacature-alerts of de nieuwsbrief" };
  return { ok: true, email, alerts, newsletter };
}

type Rij = { email: string; alerts: boolean; newsletter: boolean; createdAt: Date; unsubscribedAt: Date | null };

const veld = (v: string) => (/[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** CSV met puntkomma's (Excel NL), kopregel en Actief/Uitgeschreven. */
export function inschrijvingenCsv(rijen: Rij[]): string {
  const kop = "E-mail;Vacature-alerts;Nieuwsbrief;Aangemeld op;Status";
  const regels = rijen.map((r) =>
    [veld(r.email), r.alerts ? "ja" : "nee", r.newsletter ? "ja" : "nee",
      r.createdAt.toISOString().slice(0, 10), r.unsubscribedAt ? "Uitgeschreven" : "Actief"].join(";"));
  return [kop, ...regels].join("\r\n");
}
