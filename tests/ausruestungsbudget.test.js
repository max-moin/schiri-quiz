import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { budgetErklaerung, budgetSaldo, richteBudgetkarteEin } from "../src/website/ausruestungsbudget.js";
import { ladeVereinsSaison, saisonJahr } from "../src/features/vereins-saison.js";

const vereinsnamen = ["FV Löbtauer Kickers", "Löbtauer Kickers"];
const stand = { id: "test", pin: "test", kennung: "test" };

function aufbau(pruefeKennung) {
  let wechsel;
  const karte = { hidden: true };
  const anmeldung = { pruefeKennung, abonniere(fn) { wechsel = fn; } };
  richteBudgetkarteEin({ anmeldung, karte, vereinsnamen });
  return { karte, wechsel };
}

test("nur die eigene Vereinsregel anzeigen, nicht für Gäste oder andere Vereine", async () => {
  const kennungen = [];
  const { karte, wechsel } = aufbau(async (kennung) => {
    kennungen.push(kennung);
    return { vereinName: kennung === "test" ? vereinsnamen[1] : "Anderer Verein" };
  });
  await wechsel(null);
  assert.deepEqual(kennungen, []);
  assert.equal(karte.hidden, true);
  await wechsel(stand);
  assert.equal(karte.hidden, false);
  await wechsel({ ...stand, kennung: "andere" });
  assert.equal(karte.hidden, true);
});

test("Abmelden und Serverfehler lassen die Karte verborgen", async () => {
  let freigeben;
  const { karte, wechsel } = aufbau((kennung) => {
    if (kennung === "kaputt") return Promise.reject(new Error("offline"));
    return new Promise((resolve) => { freigeben = resolve; });
  });
  const offen = wechsel(stand);
  await wechsel(null);
  freigeben({ vereinName: vereinsnamen[0] });
  await offen;
  assert.equal(karte.hidden, true);
  await wechsel({ ...stand, kennung: "kaputt" });
  assert.equal(karte.hidden, true);
});

test("Budgetregeln und fehlender Restbetrag stehen im Anfragenbereich", () => {
  const html = readFileSync(new URL("../ausruestung.html", import.meta.url), "utf8");
  assert.match(html, /Meine Ausrüstungsanfragen[\s\S]*id="bestand-budget"[^>]*hidden[\s\S]*id="bestand-anfragen"/);
  const karte = html.slice(html.indexOf('id="bestand-budget"'), html.indexOf('<details class="b-karte b-aufklapper bestand-ablauf">'));
  assert.match(karte, /100&nbsp;€/);
  assert.match(karte, /vier weitere Saisons/);
  assert.match(karte, /Versand zählt mit/);
  assert.match(karte, /Funkfahnen/);
  assert.match(karte, /Persönlicher Restbetrag noch nicht abrufbar/);
});

test("bestätigte 0 € und Anwärter sind nicht dasselbe wie fehlende Daten", () => {
  assert.match(budgetSaldo({ aktiviert: true, berechtigt: true, jahr: 2026, rest_cent: 0 }), /0,00\s€ verfügbar.*2026\/27/);
  assert.match(budgetSaldo({ aktiviert: true, berechtigt: false, jahr: 2026, nutzbar_ab: 2027 }), /Erstausstattung.*2027\/28/);
  assert.match(budgetSaldo({ aktiviert: false }), /noch nicht abrufbar/);
});

test("Saisonstandard Berlin, Vereinsdatum beim persönlichen Abruf bevorzugen", async () => {
  const jetzt = new Date("2027-07-01T10:00:00Z"), person = { id: "test", pin: "demo" };
  assert.equal(saisonJahr(jetzt), 2027);
  const datenbank = { adresse: "https://example.test", oeffentlicherSchluessel: "public" };
  const fetchFn = async (url, opts) => {
    assert.match(url, /meine_aktive_saison$/);
    assert.deepEqual(JSON.parse(opts.body), { p_schiedsrichter_id: "test", p_pin: "demo" });
    return { ok: true, json: async () => 2026 };
  };
  assert.equal(await ladeVereinsSaison({ jetzt, datenbank, person, fetchFn }), 2026);
  assert.equal(await ladeVereinsSaison({ jetzt, datenbank, person, fetchFn: async () => { throw Error("offline"); } }), 2027);
});

test("Erklärung: Schiri sieht, warum der Rest stimmt; Anwärter sieht die Zwei-Trikot-Regel", () => {
  const schiri = budgetErklaerung({ aktiviert: true, berechtigt: true, jahr: 2026, rest_cent: 3250,
    buchungen: [{ status: "gebucht", betrag: 3600 }, { status: "pruefen", betrag: 3600 }] });
  assert.match(schiri, /2026\/27.*schon abgezogen/);
  assert.match(schiri, /Kauf über 36,00\s€ passt nicht/);
  const anwaerter = budgetErklaerung({ aktiviert: true, berechtigt: false, jahr: 2026, nutzbar_ab: 2027 });
  assert.match(anwaerter, /zwei Trikots/);
  assert.match(anwaerter, /Ab Saison 2027\/28.*100 €/);
  assert.equal(budgetErklaerung({ aktiviert: false }), "");
});
