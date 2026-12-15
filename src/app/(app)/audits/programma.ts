import type { Norm, Punt } from "@/lib/auditjaar";

export const programma:Record<Norm,Punt[]> = {
  "NEN": [
    [
      "01-uitvraag",
      "Auditopdracht en populatie",
      "Opvraagbrief, entiteiten, vestigingen, periode, toepasselijke SNA-modules en wijzigingen. Bewaar de volledige populatie intern: personeels- en plaatsingsnummers, klant, contractsoort, begin/einde, loonperiode, factuurnummer. Leg de steekproef en eerdere herstelpunten vast.",
      "Per inspectie"
    ],
    [
      "02-registratie",
      "Onderneming en Waadi",
      "Actueel KvK-uittreksel, tekenbevoegdheid, structuur, loonheffing- en btw-registratie, Waadi-registratie en gedateerde checks van uitleners. Leg de feitelijke leiding en het toezicht vast, ook bij detachering.",
      "Bij start en wijziging"
    ],
    [
      "03-wtta",
      "Wtta en overgangsregeling",
      "Toets de werkingssfeer per rechtspersoon. Bewaar NAU-aanmeldbewijs, aanvraag, VOG, bewijs financiële zekerheid of uitzondering, rapport of toegestane SNA-route en besluit. Aanmelding is geen toelating. Leg de geldigheid en volgende actie vast.",
      "Voor elke NAU-termijn"
    ],
    [
      "04-identiteit",
      "Identiteit en recht op arbeid",
      "Controleer vóór start origineel ID, geldigheid en arbeidsrecht. Noteer controleur, datum en zo nodig verblijfsdocument, TWV of GVVA en einddatum. Bewaar verplichte kopieën in het brondossier; geen standaardexport van BSN of ID.",
      "Vóór start en bij afloop"
    ],
    [
      "05-contract",
      "Contracten en plaatsingen",
      "Ondertekende arbeidsovereenkomst, fase en arbeidsverleden, opdrachtbevestiging, feitelijke functie, werkplek, looptijd, arbeidsduur en mutaties. Koppel elk dossier aan inlener en periode.",
      "Per plaatsing"
    ],
    [
      "06-beloning",
      "Waadi, cao en gelijkwaardige arbeidsvoorwaarden",
      "Bepaal cao, binding en uitzonderingen per tijdvak. Vraag de inlener schriftelijk om vergelijkbare functie, schaal, trede, periodiek, toeslagen, ADV, verlof, bonus en vergoedingen. Onderbouw vergelijking en compensatie per component volgens toepasselijke regels, inclusief gelijkwaardigheid onder de uitzend-cao vanaf 2026. Bewaar kennisgeving en correcties.",
      "Bij start, loonsverhoging en wijziging"
    ],
    [
      "07-uren",
      "Van uren naar loon en factuur",
      "Per steekproef: uren per dag, pauzes, overwerk en rust, accordering, loonstrook, loonjournaal, reserveringen en verlof, wettelijk minimumuurloon, vakantiebijslag, giraal betaalbewijs, klantfactuur en correcties. Verklaar verschillen.",
      "Per loonperiode"
    ],
    [
      "08-fiscaal",
      "Loonheffingen, btw en financiële aansluiting",
      "Aangiften en ontvangstbevestigingen, betaalbewijzen, grootboek, saldibalans, verkoop- en inkoopregister, bank, correcties, verklaring betalingsgedrag en g-rekening indien gebruikt. Sluit loonsom en omzet aan en verklaar verschillen.",
      "Per aangiftetijdvak"
    ],
    [
      "09-pensioen",
      "Pensioen en fondsen",
      "Werkingssfeeronderzoek StiPP of ander fonds, vrijstelling indien geldig, deelnemerslijst, grondslagen, aangiften, facturen en betaling. Sluit aan op loonstaat en correcties.",
      "Per loonperiode"
    ],
    [
      "10-keten",
      "Inhuur, doorlenen en zzp",
      "Leverancierslijst, Waadi- en registerchecks waar van toepassing, contractketen, uren, inkoopfactuur, betaling en eventuele vrijwaring. Bij zzp: leg feitelijke aansturing, zelfstandigheid, risico en herbeoordeling vast. Een overeenkomst alleen is onvoldoende.",
      "Per opdracht en bij wijziging"
    ],
    [
      "11-grens",
      "Buitenlandse arbeidskrachten",
      "Land, werkgever, werkplek, periode, arbeidsrecht, sociale verzekering en zo nodig A1. Bij meldplichtige inkomende detachering: melding vóór start en controle door de ontvanger uiterlijk vijf werkdagen na aanvang. Leg afwijkingen en eventuele uitzonderingen vast.",
      "Vóór en direct na start"
    ],
    [
      "12-wonen",
      "Huisvesting en inhoudingen",
      "Bij verhuur aan arbeidsmigranten: afzonderlijke huurovereenkomst en begrijpelijke informatie. Toets vergunning, huurprijs, kwaliteitsnorm, certificering en lokale eisen. Bij inhouding: toets per tijdvak wettelijke ruimte, schriftelijke machtiging, plafond, werkelijke kosten en loonstrook. Controleer ook toepasselijke cao-eisen.",
      "Per locatie en loonperiode"
    ],
    [
      "13-vervoer",
      "Vervoer en reiskosten",
      "Leg vervoerafspraak, vrijwilligheid, ritten, kosten, cao-vergoeding en loonverwerking vast. Controleer voertuig, verzekering en bestuurder waar Q4S vervoer verzorgt. Geen automatische inhouding op het minimumloon.",
      "Per regeling en loonperiode"
    ],
    [
      "14-privacy",
      "Selectie, privacy en bewaartermijnen",
      "Leg verzoek, doel, grondslag, minimale selectie, ontvanger, beveiligde overdracht en verwijderdatum vast. Fiscale basisadministratie doorgaans zeven jaar; toets afwijkende termijnen per document. Verwijder tijdelijke auditkopieën zodra ze niet meer nodig zijn.",
      "Per verstrekking"
    ]
  ],
  "ISO": [
    [
      "01-scope",
      "Scope, normeditie en procesbeheer",
      "Certificaat, locaties, toepasselijke editie en transitieafspraak. Leg context, belanghebbenden, relevante klimaataspecten, proceskaart, eigenaren en actuele werkinstructies met versiebeheer vast.",
      "Bij wijziging en jaarreview"
    ],
    [
      "02-doelen",
      "Beleid, risico’s en doelen",
      "Kwaliteitsbeleid, meetbare doelen, risico’s en kansen, genomen maatregelen, KPI-bron, berekening, uitkomst en afwijkingen.",
      "Per kwartaal"
    ],
    [
      "03-competentie",
      "Competentie en leveranciers",
      "Functie-eisen, opleiding, bekwaamheidsbeoordeling en leveranciersselectie, prestatiebeoordeling en opvolging van tekorten.",
      "Bij start en herbeoordeling"
    ],
    [
      "04-plaatsing",
      "Steekproef van aanvraag tot evaluatie",
      "Klantvraag, eisen, matching, bevoegdheden, goedkeuring, contract, wijzigingen, uitvoering, oplevering en terugkoppeling met datum en dossierreferentie.",
      "Per steekproef"
    ],
    [
      "05-feedback",
      "Klanttevredenheid en klachten",
      "Inlenerevaluaties, respons en trends, klachtenregister, verbeterbesluiten en terugkoppeling. Onderbouw ook bij nul meldingen hoe is gemeten.",
      "Per kwartaal"
    ],
    [
      "06-audit",
      "Interne audits en verbeteracties",
      "Risicogestuurd programma, scope en criteria, onafhankelijke auditor, rapport, bevindingen, oorzaken, eigenaar, deadline, correctie en effectcontrole.",
      "Volgens auditplan"
    ],
    [
      "07-directie",
      "Directiebeoordeling",
      "Agenda en verslag met vorige acties, prestaties, klantfeedback, audits, middelen, risico’s en besluiten. Leg per actie verantwoordelijke, einddatum en opvolging vast.",
      "Geplande intervallen"
    ]
  ],
  "VCU": [
    [
      "01-beleid",
      "VG-beleid en toepasselijke VCU-editie",
      "Certificaat, scope, vestigingen, verantwoordelijken, beleidsverklaring, VG-doelen, acties en overgangsplan met certificerende instelling. Controleer alle toepasselijke vragen tegen het officiële schema.",
      "Jaarreview en wijziging"
    ],
    [
      "02-opleiding",
      "Deskundigheid en diploma’s",
      "Functiematrix, VIL-VCU of passend equivalent waar vereist, VCA-diploma’s, vakcertificaten, registercheck, vervaldata en herhaling. Koppel de eisen aan de opdracht.",
      "Vóór inzet en bij afloop"
    ],
    [
      "03-risico",
      "Aanvraag en werkplekrisico’s",
      "Taak, werkplek, contactpersoon, relevante RI&E van inlener, risico’s, beheersmaatregelen, beschermingsmiddelen en verantwoordelijkheden. Beoordeel wijzigingen opnieuw.",
      "Vóór plaatsing"
    ],
    [
      "04-instructie",
      "Selectie, instructie en start",
      "Onderbouw match, bevoegdheid en ervaring. Bewaar datum, taal en bevestiging van begrepen risico-informatie, introductie, toezicht, PBM-afspraken en meldprocedure. Geen medische details.",
      "Vóór eerste werkdag"
    ],
    [
      "05-contact",
      "Contact met medewerker en inlener",
      "Leg werkplekcontacten, VG-evaluaties, terugkoppeling van beide partijen, afwijkingen, maatregelen en toets op effect vast. Controleer de frequentie tegen de geldende checklist; één jaarevaluatie is geen automatisch bewijs.",
      "Tijdens en na inzet"
    ],
    [
      "06-incident",
      "Incidenten en bijna-ongevallen",
      "Registratie, gewerkte uren, melding aan inlener, beoordeling van meldplicht en verantwoordelijke partij, onderzoek, oorzaken en verbeteracties. Geanonimiseerde trendrapportage, ook bij nul incidenten.",
      "Direct bij incident"
    ],
    [
      "07-review",
      "Interne controle en directie",
      "Toets alle relevante vragen en vestigingen, leg interne audit, directiebeoordeling, vorige afwijkingen, eigenaar, termijnen, herstel en effectiviteit vast. Bewaar externe auditrapporten en certificaatcyclus.",
      "Volgens schema en auditplan"
    ]
  ]
};

export const bronnen:Record<Norm,[string,string][]> = {
  "ISO": [
    [
      "ISO 9001 en transitie",
      "https://www.iso.org/standard/62085.html"
    ],
    [
      "ISO 9001:2026",
      "https://iso.org/standard/9001"
    ]
  ],
  "VCU": [
    [
      "SSVV · VCU en transitie",
      "https://www.vca.nl/diplomas-certificaten/vcu"
    ],
    [
      "SSVV · documenten",
      "https://www.vca.nl/downloaden-bestellen"
    ],
    [
      "Arboportaal",
      "https://arboportaal.nl/onderwerpen/rechten-plichten-werkenden/uitzendkracht"
    ]
  ],
  "NEN": [
    [
      "SNA · reglementen",
      "https://normeringarbeid.nl/reglementen-en-documenten"
    ],
    [
      "SNA · wijzigingen",
      "https://www.normeringarbeid.nl/nieuws/artikel-1-wijzigingen-sna-schema"
    ],
    [
      "Waadi",
      "https://www.kvk.nl/inschrijven/voorwaarden-om-personeel-uit-te-lenen-volgens-de-waadi/"
    ],
    [
      "Wtta",
      "https://www.rijksoverheid.nl/themas/werk/hervormingen-arbeidsmarkt/aanpak-missstanden-bij-uitzendbureaus-en-andere-uitleners"
    ],
    [
      "SNCU · onderzoek",
      "https://www.sncu.nl/het-onderzoek/ik-heb-een-brief-ontvangen/"
    ],
    [
      "Beloning",
      "https://www.sncu.nl/alle-themas/beloning/hoe-wordt-een-gelijkwaardige-beloning-toegepast/"
    ],
    [
      "StiPP",
      "https://www.stippensioen.nl/werkgever/pensioen-bij-stipp/wel-of-niet-verplicht-aansluiten-bij-stipp/"
    ],
    [
      "Identiteit",
      "https://www.nlarbeidsinspectie.nl/onderwerpen/identiteitscontrole"
    ],
    [
      "Meldplicht",
      "https://www.postedworkers.nl/documenten/2023/03/20/uitzendbureau"
    ],
    [
      "Verhuur",
      "https://volkshuisvestingnederland.nl/actueel/nieuws/2023/07/3/betere-bescherming-voor-huurders-met-de-wet-goed-verhuurderschap"
    ],
    [
      "Inhoudingen",
      "https://www.rijksoverheid.nl/documenten/vraag-en-antwoord/minimumloon/kosten-voor-huur-en-zorgverzekering-inhouden-op-minimumloon-werknemer"
    ],
    [
      "Bewaartermijn",
      "https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/ondernemen/administratie/hoelang-moet-u-gegevens-bewaren"
    ]
  ]
};
