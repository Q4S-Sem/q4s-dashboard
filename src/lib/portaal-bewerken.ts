import { z } from "zod";
import { normaliseUrl } from "./portal-import";
import { decryptSecret, encryptSecret } from "./vault";

const link = z.string().trim().min(1).max(2048)
  .refine(s => !/[\s\\]/.test(s) && !s.startsWith("/") &&
    (!/^[a-z][\w+.-]*:/i.test(s) || /^https?:\/\/[^/]/i.test(s)))
  .transform(normaliseUrl)
  .refine(s => {
    const url = URL.parse(s);
    return !!url && !url.username && !url.password;
  });

export const portaalWijziging = z.strictObject({
  id: z.string().min(1).max(128),
  updatedAt: z.iso.datetime(),
  url: link.optional(),
  password: z.string().max(1024).optional(),
}).refine(v => !!(v.url || v.password));

// Localhost may use a different session secret. Never replace a shared login
// until the local vault key has authenticated an existing ciphertext.
export function portaalVelden({ url, password }: z.infer<typeof portaalWijziging>, bewijs?: string, secret?: string) {
  const data: {url?: string; passwordEnc?: string} = {};
  if (url) data.url = url;
  if (password) {
    if (!bewijs) throw new Error("Kluis niet geverifieerd");
    decryptSecret(bewijs, secret);
    data.passwordEnc = encryptSecret(password, secret);
  }
  return data;
}
