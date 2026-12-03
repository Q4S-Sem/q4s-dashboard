// ---------------------------------------------------------------------------
// Inleverritme per persoon: niet iedereen levert wekelijks. Bepaalt wanneer
// een periode eindigt en wanneer de herinnering klaarstaat: woensdag 08:00 na
// de eerste maandag na het einde van de periode ("2 dagen na maandag").
// Puur rekenwerk op kalenderdagen (lokale datum, geen tijdzone-logica).
// ---------------------------------------------------------------------------

export type Cadans =
  | { soort: "week" }
  | { soort: "weken"; n: number; vanaf: Date } // bv. elke 7 weken, gerekend vanaf een startweek
  | { soort: "maand" }
  | { soort: "halfjaar" };

const dag = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const maandagVan = (d: Date) => plus(dag(d), -((d.getDay() + 6) % 7));
const zelfdeDag = (a: Date, b: Date) => dag(a).getTime() === dag(b).getTime();

/** Laatste dag van de periode waarin `d` valt. */
export function periodeEinde(c: Cadans, d: Date): Date {
  switch (c.soort) {
    case "week":
      return plus(maandagVan(d), 6);
    case "weken": {
      const start = maandagVan(c.vanaf);
      const blok = 7 * Math.max(1, Math.round(c.n));
      const i = Math.floor((dag(d).getTime() - start.getTime()) / 86_400_000 / blok);
      return plus(start, (i + 1) * blok - 1);
    }
    case "maand":
      return new Date(d.getFullYear(), d.getMonth() + 1, 0);
    case "halfjaar":
      return d.getMonth() < 6 ? new Date(d.getFullYear(), 5, 30) : new Date(d.getFullYear(), 11, 31);
  }
}

/** Herinnering: woensdag na de eerste maandag ná het periode-einde (08:00 zet de job). */
export function herinneringOp(einde: Date): Date {
  const maandag = plus(maandagVan(plus(einde, 1)), (einde.getDay() === 0 ? 0 : 7));
  return plus(maandag, 2);
}

/** Staat er vandaag een herinnering klaar? Geeft het einde van die periode, of null. */
export function herinneringVandaag(c: Cadans, vandaag: Date): Date | null {
  for (let terug = 2; terug <= 14; terug++) {
    const einde = periodeEinde(c, plus(vandaag, -terug));
    if (zelfdeDag(herinneringOp(einde), vandaag)) return einde;
  }
  return null;
}

/** Korte omschrijving voor op het scherm. */
export function cadansLabel(c: Cadans): string {
  return c.soort === "week" ? "Elke week" : c.soort === "maand" ? "Elke maand" : c.soort === "halfjaar" ? "Elk half jaar" : `Elke ${c.n} weken`;
}
