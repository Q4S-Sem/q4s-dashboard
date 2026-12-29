import { werkperiode } from "./recruiter-uren";
import { round2 } from "./utils";

export const analyses={
  groei: {titel:"Kansen & lekken",bronnen:["/facturatie/verkoop", "/facturatie", "/plaatsingen", "/medewerkers", "/certificeringen", "/kandidaten/alle", "/crm", "/online/vacatures"],uitleg:"De stand van vandaag. De trechter telt de laatste 90 dagen."},
  facturatie: {titel:"Facturatie",bronnen:["/facturatie/verkoop", "/facturatie/inkoop"],uitleg:"Verzonden, vervallen en betaalde verkoop minus goedgekeurde en betaalde ontvangen facturen, op factuurdatum en exclusief btw. Dit saldo is geen nettowinst."},
  rapportage: {titel:"Omzet per klant",bronnen:["/facturatie/verkoop", "/klanten"],uitleg:"Verkoop per klant op factuurdatum. Omzet exclusief btw, openstaande bedragen inclusief btw op basis van de huidige status."},
  plaatsingen: {titel:"Plaatsingen & marges",bronnen:["/plaatsingen"],uitleg:"Nieuwe plaatsingen met status actief of beëindigd. Uurmarge op basis van actuele EUR-tarieven, zonder toeslagen. Geen gerealiseerde winst."},
  uren: {titel:"Uren & inzet",bronnen:["/facturatie", "/plaatsingen"],uitleg:"Uren per werkdag, uitgesplitst naar de huidige status van de urenstaat. Gefactureerde uren tellen ook als goedgekeurd."},
  recruitment: {titel:"Recruitment",bronnen:["/kandidaten/alle", "/kandidaten"],uitleg:"Instroom op aanmaakdatum. De status van sollicitaties is de stand van nu, geen historisch momentbeeld."},
  crm: {titel:"Sales & CRM",bronnen:["/crm"],uitleg:"Nieuwe kansen op aanmaakdatum, gewonnen en verloren op afsluitdatum. Waarde is geen gefactureerde omzet."},
  online: {titel:"Vacatures & online",bronnen:["/online/vacatures", "/website/linkedin"],uitleg:"Vacatures op aanmaakdatum. Weergaven zijn de cumulatieve stand voor deze vacatures. Berichten op publicatiedatum."},
  cv: {titel:"CV opmaak",bronnen:["/cv-opmaak"],uitleg:"Aangemaakte cv-profielen en hun huidige instellingen. Er worden geen cv-teksten getoond."},
  contracten: {titel:"Contracten",bronnen:["/contracten"],uitleg:"Overeenkomsten op aanmaakdatum met de huidige ondertekenstatus. De einddatum staat apart."},
  medewerkers: {titel:"Medewerkers",bronnen:["/medewerkers"],uitleg:"In- en uitstroom van interne medewerkers op contractdatum. Uren zijn de huidige contracturen per week van de instroom."},
  agenda: {titel:"Agenda & taken",bronnen:["/agenda"],uitleg:"Agenda-items op startdatum met de huidige status. Taken op aanmaakdatum en afrondingsdatum."},
  evaluaties: {titel:"Evaluaties",bronnen:["/evaluaties/vcu", "/evaluaties/inlener"],uitleg:"Formulieren op aanmaakdatum en huidige status, niet het percentage geëvalueerde plaatsingen."},
  data: {titel:"Dossiers & data",bronnen:["/data", "/certificeringen"],uitleg:"Toegevoegde documenten en certificaten op registratiedatum. Verval wordt op vervaldatum geteld."},
  audits: {titel:"Auditcontrole",bronnen:["/audits"],uitleg:"Lokale bewijsstatus per norm en auditjaar. Een aftekening is geen verklaring van naleving."},
  ai: {titel:"AI-verbruik",bronnen:["/gebruikers/tokenverbruik"],uitleg:"Geregistreerd verbruik per aanbieder. Lokale proeven en de assistent zonder verbruikslog ontbreken."},
};
export type Onderwerp=keyof typeof analyses;
/** Het menu van Analytics: vijf onderwerpen, elk met zijn analyses als tabs. */
export const groepen:{label:string;ids:Onderwerp[]}[]=[
  {label:"Kansen & lekken",ids:["groei"]},
  {label:"Geld",ids:["facturatie","rapportage"]},
  {label:"Plaatsingen & uren",ids:["plaatsingen","uren"]},
  {label:"Werving & verkoop",ids:["recruitment","crm","online"]},
  {label:"Organisatie",ids:["medewerkers","contracten","cv","agenda","evaluaties","data","audits","ai"]},
];
export const groepVan=(id:Onderwerp)=>groepen.find(g=>g.ids.includes(id))!;
export type Keuze={periode?:string;year?:string;q?:string};
export const onderwerpen=Object.keys(analyses) as Onderwerp[];
export function venster(sp:Keuze,nu:Date){
  const jaar=sp.year && /^20\d\d$/.test(sp.year)?Math.min(+sp.year,nu.getFullYear()):nu.getFullYear();
  const code=sp.periode || (sp.q && /^[1-4]$/.test(sp.q)?`Q${sp.q}`:"jaar");
  const p=werkperiode(String(jaar),code,nu);
  const lengte=p.code==="jaar"?12:p.code.startsWith("Q")?3:1;
  const vorige=new Date(jaar,p.gte.getMonth()-lengte,1);
  const dag=(d:Date)=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
  const morgen=new Date(nu.getFullYear(),nu.getMonth(),nu.getDate()+1);
  const tot=morgen<p.lt?morgen:p.lt;
  const vergelijk=new Date(vorige.getFullYear(),vorige.getMonth(),1+dag(tot)-dag(p.gte));
  const vorigeTot=tot>=p.lt || vergelijk>p.gte?p.gte:vergelijk;
  return {...p,jaar,lengte,vorige,tot,vorigeTot};
}
export function bereken(values:number[],gemiddeld=false){
  if(gemiddeld && !values.length) return null;
  return round2(values.reduce((a,b)=>a+b,0)/(gemiddeld?values.length:1));
}
export function csvVeld(text:string){
  return `"${/^\s*[=+@-]/.test(text)?"'":""}${text.replaceAll('"','""')}"`;
}
