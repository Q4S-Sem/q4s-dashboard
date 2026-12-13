import assert from "node:assert/strict";
import test from "node:test";
import { aiUsageLogUit, zonderAiUsageLog } from "../src/lib/ai-usage-scope";

// De proefmodus van "CV opmaak" mag niets in de database achterlaten — ook geen
// verbruiksregel. recordAiUsage() kijkt hiernaar; buiten de scope moet het
// verbruik van alle andere features gewoon geregistreerd blijven worden.

test("buiten de scope wordt verbruik gewoon gelogd", () => {
  assert.equal(aiUsageLogUit(), false);
});

test("binnen de scope staat de logging uit, ook na een await", async () => {
  const gezien: boolean[] = [];
  const uit = await zonderAiUsageLog(async () => {
    gezien.push(aiUsageLogUit());
    await new Promise((r) => setTimeout(r, 1));
    gezien.push(aiUsageLogUit());
    // Zoals aiJSONFromFile() het doet: een genest await diep in de keten.
    const diep = await (async () => (async () => aiUsageLogUit())())();
    gezien.push(diep);
    return aiUsageLogUit();
  });
  assert.deepEqual(gezien, [true, true, true]);
  assert.equal(uit, true);
  // En erna staat de logging weer aan.
  assert.equal(aiUsageLogUit(), false);
});

test("een gelijktijdige aanroep buiten de scope blijft gewoon loggen", async () => {
  const buiten: boolean[] = [];
  const binnen: boolean[] = [];
  await Promise.all([
    zonderAiUsageLog(async () => {
      await new Promise((r) => setTimeout(r, 2));
      binnen.push(aiUsageLogUit());
    }),
    (async () => {
      await new Promise((r) => setTimeout(r, 1));
      buiten.push(aiUsageLogUit());
    })(),
  ]);
  assert.deepEqual(binnen, [true]);
  assert.deepEqual(buiten, [false]);
});

test("een fout in de scope laat de logging niet uit staan", async () => {
  await assert.rejects(
    zonderAiUsageLog(async () => {
      throw new Error("AI-provider deed het niet");
    }),
    /AI-provider/,
  );
  assert.equal(aiUsageLogUit(), false);
});
