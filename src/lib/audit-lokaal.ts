import { createHash } from "node:crypto";
import { appendFile, lstat, mkdir, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { bewijsPad, jaarStatus, type Norm } from "./auditjaar";
import { programma } from "../app/(app)/audits/programma";

export function auditToegang(host:string|null,origin:string|null,auth:boolean,role?:string) {
  return host==="localhost:3000" && origin==="http://localhost:3000" && auth && role==="ADMIN";
}
export function vingerafdruk(name:string,bytes:Uint8Array) {
  return createHash("sha256").update(name).update("\0").update(bytes).digest("hex");
}
async function veilig(pad:string,map:boolean) {
  const s=await lstat(pad);
  if(s.isSymbolicLink() || (map ? !s.isDirectory() : !s.isFile() || s.nlink!==1)) throw Error("Ongeldig pad");
  return s;
}
async function map(parent:string,id:string) {
  const path=join(parent,id);
  try {await mkdir(path);} catch(e) {if((e as NodeJS.ErrnoException).code!=="EEXIST") throw e;}
  await veilig(path,true);
  return path;
}
export async function scanAudit(root:string,jaar:number,norm:Norm,selectie:string[]=[],actie?:{id:string;code:string;akkoord:boolean;user:string}) {
  await veilig(root,true);
  const base=await map(await map(root,String(jaar)),norm);
  const rows=[];
  const files:Record<string,Uint8Array>={};
  let size=0;
  for(const [id,titel,info,ritme] of programma[norm]) {
    const path=await map(base,id);
    const log=join(path,".controle.jsonl");
    const names=await readdir(path);
    let last:{code:string;datum:string}|undefined;
    if(names.includes(".controle.jsonl")) {
      await veilig(log,false);
      last=JSON.parse((await readFile(log,"utf8")).trim().split("\n").at(-1)!);
    }
    const stukken=[];
    let overgeslagen=0;
    const prefix=`${jaar}/${norm}/${id}`;
    for(const name of names.sort()) {
      if(name===".controle.jsonl") continue;
      if(!bewijsPad(`${prefix}/${name}`,prefix)) {overgeslagen++;continue;}
      const p=join(path,name);
      const stat=await veilig(p,false);
      if(!stat.size || stat.size>50_000_000) {overgeslagen++;continue;}
      const bytes=await readFile(p);
      const hash=vingerafdruk(name,bytes);
      stukken.push({name,hash});
      if(selectie.includes(`${id}/${hash}`)) {
        size+=bytes.length;
        if(size>100_000_000) throw Error("Max 100 MB");
        files[`${prefix}/${name}`]=bytes;
      }
    }
    const code=vingerafdruk(JSON.stringify([id,titel,info,ritme]),Buffer.from(stukken.map(s=>s.hash).join(":")));
    if(actie?.id===id) {
      if(actie.code!==code || !stukken.length || (actie.akkoord && overgeslagen)) throw Error("Gewijzigd");
      last={code:actie.akkoord?code:"",datum:new Date().toISOString()};
      await appendFile(log,JSON.stringify({...last,user:actie.user})+"\n");
    }
    const status=overgeslagen?"Te controleren":jaarStatus(stukken.length?[code]:[],last?.code);
    if(status!=="Gecontroleerd" && stukken.some(s=>selectie.includes(`${id}/${s.hash}`))) throw Error("Niet akkoord");
    rows.push({id,stukken,code,status,overgeslagen,datum:status==="Gecontroleerd"?last?.datum:null});
  }
  if(Object.keys(files).length!==selectie.length) throw Error("Selectie gewijzigd");
  return {rows,files,base};
}
