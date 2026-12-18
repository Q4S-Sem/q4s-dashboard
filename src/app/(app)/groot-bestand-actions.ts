"use server";

import { putObject } from "@/lib/storage";
import { currentUser } from "@/lib/session";
import { MAX_STUKKEN, STUK_BYTES, geldigId } from "@/lib/groot-bestand";
import { stukKey } from "@/lib/groot-bestand-server";

/** Eén stuk van een groot bestand in de opslag zetten (zie lib/groot-bestand.ts). */
export async function bewaarStuk(formData: FormData): Promise<void> {
  if (!(await currentUser())) throw new Error("Niet ingelogd.");
  const id = formData.get("id");
  const i = Number(formData.get("i"));
  const stuk = formData.get("stuk");
  if (!geldigId(id) || !Number.isInteger(i) || i < 0 || i >= MAX_STUKKEN) throw new Error("Ongeldig stuk.");
  if (!(stuk instanceof File) || stuk.size === 0 || stuk.size > STUK_BYTES) throw new Error("Ongeldig stuk.");
  await putObject(stukKey(id, i), new Uint8Array(await stuk.arrayBuffer()));
}
