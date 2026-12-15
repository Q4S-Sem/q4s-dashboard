export function productie(omgeving:string|undefined) {
  return omgeving === "production";
}

export function echteFacturatie(bron:string|undefined,omgeving=process.env.VERCEL_ENV) {
  return productie(omgeving) || bron === "echt";
}
