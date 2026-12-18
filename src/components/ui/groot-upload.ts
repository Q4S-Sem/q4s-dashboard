import { GROOT_PREFIX, STUK_BYTES, type GrootRef } from "@/lib/groot-bestand";
import { bewaarStuk } from "@/app/(app)/groot-bestand-actions";

/** Browser: zet een groot bestand in stukken in de opslag en geef de verwijzing terug. */
export async function naarOpslag(file: File): Promise<string> {
  const ref: GrootRef = {
    id: crypto.randomUUID(),
    naam: file.name,
    type: file.type,
    stukken: Math.ceil(file.size / STUK_BYTES),
    grootte: file.size,
  };
  for (let i = 0; i < ref.stukken; i++) {
    const fd = new FormData();
    fd.set("id", ref.id);
    fd.set("i", String(i));
    fd.set("stuk", file.slice(i * STUK_BYTES, (i + 1) * STUK_BYTES), "stuk");
    await bewaarStuk(fd);
  }
  return GROOT_PREFIX + JSON.stringify(ref);
}
