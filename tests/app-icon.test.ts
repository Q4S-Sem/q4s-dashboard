import { test } from "node:test";
import assert from "node:assert/strict";
import { HUBS } from "../src/components/nav";
import { APP_ICON_NAMES, hasAppIcon } from "../src/components/ui/app-icon";

// Elke werkplek krijgt op het startscherm (en in de werkplek-wisselaar) zijn
// illustratie-icoon. Een hub zonder of met een onbekend icoon zou een leeg
// vierkant geven; deze test vangt dat bij een nieuwe of omgedoopte hub.

test("elke hub heeft een illustratie die in de icoonkaart bestaat", () => {
  const fout = HUBS.filter((h) => !h.illustration || !hasAppIcon(h.illustration)).map(
    (h) => `${h.label} (${h.href}): ${String(h.illustration)}`,
  );
  assert.deepEqual(fout, [], `Onbekende illustratie. Bekend: ${APP_ICON_NAMES.join(", ")}`);
});

test("de icoonkaart bevat de iconen van de mockup plus de vier nieuwe", () => {
  for (const naam of [
    // overgenomen uit mockups/v2-structuur.html
    "rapport", "agenda", "vacature", "social", "cv", "audit", "cloud", "team",
    "archief", "gear", "search", "send", "coins", "user", "phone", "cert", "tray", "building",
    // nieuw getekend voor v2
    "receipt", "contract", "clipboard", "database",
  ]) {
    assert.ok(hasAppIcon(naam), `icoon "${naam}" ontbreekt`);
  }
});
