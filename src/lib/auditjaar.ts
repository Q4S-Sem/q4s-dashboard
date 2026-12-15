export function auditJaar(value:string|undefined,current:number) {
  return value && /^20\d{2}$/.test(value) ? Number(value) : current;
}

export function bewijsPad(path:string,map:string) {
  const parts=path.split("/");
  const name=parts.pop() ?? "";
  return parts.slice(-3).join("/")===map && !/^[.~]|[\\:\x00-\x1f]/.test(name) && /\.(pdf|docx|xlsx|csv|png|jpe?g)$/i.test(name);
}

export function jaarStatus(hashes:string[],review?:string) {
  if (!hashes.length) return "Ontbreekt";
  return hashes.slice().sort().join(":")===review ? "Gecontroleerd" : "Te controleren";
}

export type Norm = "ISO"|"NEN"|"VCU";
export type Punt = [map:string,onderwerp:string,bewijs:string,ritme:string];
