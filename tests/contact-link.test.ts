import { test } from "node:test";
import assert from "node:assert/strict";
import {
  kapAf,
  mailtoHref,
  telHref,
  MAILTO_AFGEKAPT,
  MAX_MAILTO_BODY,
} from "../src/lib/contact-link";

test("mailtoHref: zonder adres geen link (de knop blijft dan uit)", () => {
  assert.equal(mailtoHref({ to: null }), null);
  assert.equal(mailtoHref({ to: undefined }), null);
  assert.equal(mailtoHref({ to: "   " }), null);
  assert.equal(mailtoHref({ to: "", subject: "Herinnering" }), null);
});

test("mailtoHref: alleen een adres → kale mailto, zonder losse ?", () => {
  assert.equal(mailtoHref({ to: "jordy@example.nl" }), "mailto:jordy@example.nl");
  // Spaties eromheen horen niet in de link.
  assert.equal(mailtoHref({ to: "  jordy@example.nl  " }), "mailto:jordy@example.nl");
});

test("mailtoHref: onderwerp en tekst worden ge-encodeerd, @ blijft leesbaar", () => {
  const href = mailtoHref({
    to: "jordy@example.nl",
    subject: "Herinnering: timesheet week 49",
    body: "Hoi Jordy,\n\nKun je je timesheet sturen?",
  });
  assert.ok(href);
  assert.ok(href.startsWith("mailto:jordy@example.nl?"));
  assert.ok(href.includes("subject=Herinnering%3A%20timesheet%20week%2049"));
  // Regelovergangen worden CRLF, anders plakt de mailclient de alinea's aaneen.
  assert.ok(href.includes("body=Hoi%20Jordy%2C%0D%0A%0D%0AKun"));
  assert.ok(!href.includes("\n"));
});

test("mailtoHref: een & of ? in de tekst breekt de link niet", () => {
  const href = mailtoHref({ to: "a@b.nl", subject: "Uren & km?", body: "a=1&b=2" });
  assert.ok(href);
  // Precies één echte scheiding tussen adres en velden.
  assert.equal(href.split("?").length, 2);
  assert.ok(href.includes("subject=Uren%20%26%20km%3F"));
  assert.ok(href.includes("body=a%3D1%26b%3D2"));
});

test("mailtoHref: lege velden vallen weg in plaats van leeg mee te gaan", () => {
  assert.equal(mailtoHref({ to: "a@b.nl", subject: "   ", body: "" }), "mailto:a@b.nl");
});

test("mailtoHref: cc alleen met echte adressen", () => {
  assert.equal(mailtoHref({ to: "a@b.nl", cc: [null, "  "] }), "mailto:a@b.nl");
  const href = mailtoHref({ to: "a@b.nl", cc: ["admin@q4s.nl", null, "boekhouding@q4s.nl"] });
  assert.equal(href, "mailto:a@b.nl?cc=admin%40q4s.nl%2Cboekhouding%40q4s.nl");
});

test("mailtoHref: een adres met spatie of accent wordt wél ge-encodeerd", () => {
  assert.equal(mailtoHref({ to: "jörg@example.nl" }), "mailto:j%C3%B6rg@example.nl");
});

test("kapAf: wat past blijft onaangeroerd", () => {
  assert.equal(kapAf("kort"), "kort");
  const precies = "x".repeat(MAX_MAILTO_BODY);
  assert.equal(kapAf(precies), precies);
});

test("kapAf: te lang → afgekapt op een regelgrens, met uitleg erachter", () => {
  const tekst = ["regel een", "regel twee", "y".repeat(200)].join("\n");
  const uit = kapAf(tekst, 80);
  assert.ok(uit.length <= 80, `lengte ${uit.length} past niet in 80`);
  assert.ok(uit.endsWith(MAILTO_AFGEKAPT));
  // Niet midden in een zin: de laatste bewaarde regel is compleet.
  assert.ok(uit.startsWith("regel een"));
  assert.ok(!uit.includes("yy"));
});

test("kapAf: zonder regelgrens kapt hij alsnog, nooit over de max heen", () => {
  const uit = kapAf("z".repeat(500), 60);
  assert.ok(uit.length <= 60);
  assert.ok(uit.endsWith(MAILTO_AFGEKAPT));
});

test("mailtoHref: een lange tekst wordt ingekort vóór hij de link in gaat", () => {
  const lang = Array.from({ length: 200 }, (_, i) => `regel ${i}`).join("\n");
  const href = mailtoHref({ to: "a@b.nl", body: lang });
  assert.ok(href);
  assert.ok(href.includes(encodeURIComponent(MAILTO_AFGEKAPT)));
});

test("telHref: cijfers eruit, opmaak weg", () => {
  assert.equal(telHref("06 12 34 56 78"), "tel:0612345678");
  assert.equal(telHref("010 - 123 45 67"), "tel:0101234567");
  assert.equal(telHref("+31 6 12345678"), "tel:+31612345678");
});

test("telHref: de nationale (0) achter een landcode hoort er niet in", () => {
  assert.equal(telHref("+31 (0)10 123 45 67"), "tel:+31101234567");
});

test("telHref: zonder nummer geen link", () => {
  assert.equal(telHref(null), null);
  assert.equal(telHref(""), null);
  assert.equal(telHref("   "), null);
  assert.equal(telHref("geen nummer bekend"), null);
});
