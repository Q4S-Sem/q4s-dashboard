import { test } from "node:test";
import assert from "node:assert/strict";
import { leesInschrijving, inschrijvingenCsv } from "../src/lib/nieuwsbrief";

test("leesInschrijving: geldig e-mailadres met keuzes", () => {
  const r = leesInschrijving({ email: "  Jan@Example.NL ", alerts: "on", nieuwsbrief: "true" });
  assert.deepEqual(r, { ok: true, email: "jan@example.nl", alerts: true, newsletter: true });
});

test("leesInschrijving: ontbrekende vinkjes zijn nee, maar minstens één keuze nodig", () => {
  assert.deepEqual(leesInschrijving({ email: "a@b.nl", alerts: true }), { ok: true, email: "a@b.nl", alerts: true, newsletter: false });
  assert.equal(leesInschrijving({ email: "a@b.nl" }).ok, false);
});

test("leesInschrijving: ongeldig adres en honeypot worden geweigerd", () => {
  assert.equal(leesInschrijving({ email: "geen-adres", alerts: true }).ok, false);
  assert.equal(leesInschrijving({ email: "a@b.nl", alerts: true, _gotcha: "bot" }).ok, false);
  assert.equal(leesInschrijving({ email: "x".repeat(300) + "@b.nl", alerts: true }).ok, false);
});

test("inschrijvingenCsv: kopregel, puntkomma's en status", () => {
  const csv = inschrijvingenCsv([
    { email: "a@b.nl", alerts: true, newsletter: false, createdAt: new Date("2026-12-21T10:00:00Z"), unsubscribedAt: null },
    { email: "c;d@e.nl", alerts: false, newsletter: true, createdAt: new Date("2026-12-20T10:00:00Z"), unsubscribedAt: new Date("2026-12-21T10:00:00Z") },
  ]);
  const regels = csv.split("\r\n");
  assert.equal(regels[0], "E-mail;Vacature-alerts;Nieuwsbrief;Aangemeld op;Status");
  assert.equal(regels[1], "a@b.nl;ja;nee;2026-12-21;Actief");
  assert.equal(regels[2], '"c;d@e.nl";nee;ja;2026-12-20;Uitgeschreven');
});
