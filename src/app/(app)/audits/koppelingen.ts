export const koppelingen:Record<string,string[]> = {
  "01-uitvraag": ["/plaatsingen", "/dashboard/rapportage", "/data"],
  "02-registratie": ["/gebruikers/bedrijf", "/klanten"],
  "03-wtta": ["/gebruikers/bedrijf", "/agenda", "/data"],
  "04-identiteit": ["/medewerkers", "/data"],
  "05-contract": ["/contracten", "/plaatsingen", "/recruitment/geplaatst"],
  "06-beloning": ["/contracten", "/facturatie/afspraken", "/medewerkers"],
  "07-uren": ["/facturatie/verkoop", "/facturatie/inkoop", "/plaatsingen"],
  "08-fiscaal": ["/facturatie/cijfers", "/facturatie/verkoop", "/facturatie/inkoop"],
  "09-pensioen": ["/medewerkers", "/contracten"],
  "10-keten": ["/klanten", "/facturatie/inkoop", "/contracten"],
  "11-grens": ["/plaatsingen", "/medewerkers", "/data"],
  "12-wonen": ["/contracten", "/medewerkers", "/facturatie/afspraken"],
  "13-vervoer": ["/facturatie/bonnetjes", "/facturatie/afspraken", "/medewerkers"],
  "14-privacy": ["/gebruikers/rechten", "/data"],
  "01-scope": ["/gebruikers/bedrijf", "/data"],
  "02-doelen": ["/dashboard/rapportage", "/dashboard/recruitment"],
  "03-competentie": ["/certificeringen", "/medewerkers", "/klanten"],
  "04-plaatsing": ["/online/vacatures", "/kandidaten/alle", "/cv-opmaak", "/recruitment/geplaatst", "/contracten", "/plaatsingen"],
  "05-feedback": ["/evaluaties/inlener", "/klanten"],
  "06-audit": ["/agenda", "/data"],
  "07-directie": ["/dashboard/rapportage", "/agenda"],
  "01-beleid": ["/gebruikers/bedrijf", "/agenda"],
  "02-opleiding": ["/certificeringen", "/medewerkers"],
  "03-risico": ["/plaatsingen", "/klanten"],
  "04-instructie": ["/certificeringen", "/plaatsingen", "/contracten"],
  "05-contact": ["/evaluaties/vcu", "/plaatsingen"],
  "06-incident": ["/agenda", "/data", "/facturatie"],
  "07-review": ["/evaluaties/vcu", "/agenda", "/dashboard/rapportage"],
};

export function bronlink(href:string,jaar:number) {
  if(href.startsWith("/evaluaties/")) return `${href}?year=${jaar}`;
  if(href==="/recruitment/geplaatst") return `${href}?jaar=${jaar}&periode=jaar`;
  if(href==="/agenda") return "/agenda?paneel=taken";
  return href;
}
