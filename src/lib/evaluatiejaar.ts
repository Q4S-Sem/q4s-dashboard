import { parseJsonMap } from "./evaluation-forms";
export function jaarBereik(year:number) {
  return {gte:new Date(Date.UTC(year,0,1)),lt:new Date(Date.UTC(year+1,0,1))};
}
export function jaarstand(p:{id:string;consultantId:string}, rows:{id:string;type:string;status:string;consultantId:string;year:number;answersJson:string|null}[], year:number,type:string) {
  const matches = rows.filter(r=>r.year===year && r.type===type && r.consultantId===p.consultantId && parseJsonMap(r.answersJson)._placementId===p.id);
  return matches.find(r=>r.status==="DEFINITIEF") ?? matches[0];
}
