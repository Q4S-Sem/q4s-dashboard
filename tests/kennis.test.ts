import { test } from "node:test";
import assert from "node:assert/strict";
import { kennisPlek, knip, schoonTekst } from "../src/lib/kennis";

const map = (pad: string) => kennisPlek(pad)?.map.id ?? null;

test("alleen aangewezen mappen komen in het brein, met een vast pad", () => {
  const vol = "Q4S/Paul Boomsma - #Q4S/Q4S – Klantgegevens/1. Klantdossiers/Alfa/afspraak.docx";
  assert.equal(map(vol), "klanten");
  assert.equal(kennisPlek(vol)!.pad, "Q4S - Klantgegevens/1. Klantdossiers/Alfa/afspraak.docx");
  assert.equal(kennisPlek("Q4S – Klantgegevens/1. Klantdossiers/Alfa/afspraak.docx")!.pad, kennisPlek(vol)!.pad);
  assert.equal(map("Paul Boomsma - #Finance/Q4S_Rates_2027.xlsx"), "tarieven");
  assert.equal(map("Q4S – Contracten & Overeenkomsten/Bedrijfsdocumenten/Alfa/contract.pdf"), "contracten");
});

test("persoonsgegevens, wachtwoorden, oude en onleesbare bestanden blijven eruit", () => {
  for (const pad of [
    "Paul Boomsma - #Finance/Wachtwoorden (internet)/lijst.xlsx",
    "Paul Boomsma - #Finance/Mijnloon dossiers/a.pdf",
    "Q4S – Persoonsgegevens/1. Naam/a.pdf",
    "Q4S – Contracten & Overeenkomsten/Personeelsdocumenten/a.pdf",
    "Q4S – Kandidatenprofielen/Kandidaten 2026/a.pdf",
    "Q4S – Klantgegevens/Alfa/kopie paspoort.pdf",
    "Q4S – Klantgegevens/Alfa/CV Jansen.pdf",
    "Q4S – Managementsysteem/VCU/3 VG-dossier uitzendkracht/a.pdf",
    "Bedrijf Documenten Q4S/ING Bank/a.pdf",
    "Bedrijf Documenten Q4S/UBO_Verklaring.pdf",
    "Q4S – Managementsysteem/VCU/Audit DNV/CV_jan 2021.pdf",
    "Q4S – Managementsysteem/NEN/Aangifte loonheffingen mei.pdf",
    "Q4S – Projecten/Dana/Team for offshore/a.pdf",
    "Q4S – Projecten/Ørsted/copie paspoord.pdf",
    "Q4S – Contracten & Overeenkomsten/Bedrijfsdocumenten/Alfa/Kandidaten Jan/a.pdf",
    "Q4S – Contracten & Overeenkomsten/Bedrijfsdocumenten/Alfa/Overeenkomst van opdracht - Jan.pdf",
    "Q4S – Contracten & Overeenkomsten/Bedrijfsdocumenten/#Archief/a.pdf",
    "Q4S – Offertes & Voorstellen/Verzonden Aanbiedingen/Oud/a.pdf",
    "Q4S – Projecten/1. Normen & Technische Specificaties/a.pdf",
    "Q4S – Klantgegevens/../Q4S – Persoonsgegevens/a.pdf",
    "Q4S – Klantgegevens/foto.jpg",
    "Q4S – Klantgegevens/~$open.docx",
    "willekeurig/a.pdf",
  ]) assert.equal(map(pad), null, pad);
});

test("bsn, iban en wachtwoorden worden weggehaald, andere nummers blijven", () => {
  assert.equal(schoonTekst("BSN 111222333 en 1112.22.333"), "BSN [bsn] en [bsn]");
  assert.equal(schoonTekst("Order 123456789, btw NL123456782B01, KvK 12345678"), "Order 123456789, btw NL123456782B01, KvK 12345678");
  assert.equal(schoonTekst("NL91 ABNA 0417 1643 00 / NL91ABNA0417164300"), "[rekeningnummer] / [rekeningnummer]");
  assert.equal(schoonTekst("Geboortedatum en -plaats\n12-03-1970, Breda. Datum 01-02-2026"), "Geboortedatum en -plaats\n[geboortedatum], Breda. Datum 01-02-2026");
  assert.equal(schoonTekst("Date of birth: 3 March 1981"), "Date of birth: [geboortedatum]");
  assert.equal(schoonTekst("Wachtwoord: geheim1"), "Wachtwoord: [verborgen]");
});

test("knippen verliest geen woorden en houdt zich aan de maat", () => {
  const tekst = Array.from({ length: 900 }, (_, i) => `woord${i}`).join(" ");
  const stukken = knip(tekst);
  assert.ok(stukken.every((s) => s.length <= 1500));
  assert.equal(stukken.join(" "), tekst);
  assert.deepEqual(knip(""), []);
});
