import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// Eén zijpaneel voor het hele dashboard: `components/ui/zij-paneel.tsx`. Daar
// zitten vergroten/verkleinen (F), "open als pagina", Esc-sluiten en de
// onthouden breedte. Een lijst die zijn eigen <aside aria-label="Snel-paneel …">
// bouwt mist dat allemaal — vandaar deze test.

const ROOT = join(__dirname, "..", "src");
const PANEEL = join("components", "ui", "zij-paneel.tsx");
/** Zowel aria-label="Snel-paneel …" als aria-label={`Snel-paneel …`}. */
const LABEL = /aria-label=\{?[`"]Snel-paneel/;

function tsx(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? tsx(p) : p.endsWith(".tsx") ? [p] : [];
  });
}

test("alleen zij-paneel.tsx bouwt een snel-paneel", () => {
  const fout = tsx(ROOT)
    .map((f) => relative(ROOT, f))
    .filter((rel) => rel !== PANEEL && LABEL.test(readFileSync(join(ROOT, rel), "utf8")));
  assert.deepEqual(fout, [], `Gebruik ZijPaneel uit ui/zij-paneel i.p.v. een eigen <aside>:\n${fout.join("\n")}`);
});

test("zij-paneel.tsx zet het label er wel", () => {
  // Anders zou de test hierboven stil blijven slagen na een hernoeming.
  assert.match(readFileSync(join(ROOT, PANEEL), "utf8"), LABEL);
});
