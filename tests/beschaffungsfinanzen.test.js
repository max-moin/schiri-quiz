import assert from "node:assert/strict";
import test from "node:test";
import { kostenstelle, finanzAnsicht, summenProTopf, vereinsbedarfAnsicht } from "../src/website/freigabe-finanzen.js";

test("persönliche und gemeinsame Positionen haben unterschiedliche Kostenauswahl", () => {
  const person=kostenstelle("assistenz","1");
  assert.match(person, /value="assistenz" selected/);
  assert.match(person, /value="budget"/);
  const verein=kostenstelle("verein","2",{verein:true});
  assert.match(verein, /value="verein" selected/);
  assert.doesNotMatch(verein, /value="budget"/);
});

test("Topfsummen halten offene Mittel, Prüfung und Zahlungen getrennt", () => {
  assert.deepEqual(summenProTopf([
    {topf:"verein",pruefung_cent:350,offen_cent:1500,bezahlt_cent:900},
    {topf:"verein",pruefung_cent:100,offen_cent:0,bezahlt_cent:1200},
    {topf:"assistenz",pruefung_cent:0,offen_cent:1100,bezahlt_cent:0},
  ]), [
    {topf:"verein",pruefung_cent:450,offen_cent:1500,bezahlt_cent:2100},
    {topf:"assistenz",pruefung_cent:0,offen_cent:1100,bezahlt_cent:0},
  ]);
});

test("Aufschlüsselung, Lücken und befristeter Link sind ausdrücklich sichtbar", () => {
  const text=finanzAnsicht({jahr:2026,aktuell:2026,gesamt:false,ohne_betrag:1,
    pruefung_cent:0,offen_cent:1500,bezahlt_cent:2100,
    positionen:[{name:"<svg>",topf:"budget",pruefung_cent:0,offen_cent:1500,bezahlt_cent:2100}]},true);
  assert.match(text,/Nur Vorgänge dieses Freigabe-Links/);
  assert.match(text,/Freigegeben, offen/);
  assert.match(text,/Position\(en\) ohne Betrag/);
  assert.match(text,/21,00/);
  assert.match(text,/&lt;svg&gt;/);
  assert.doesNotMatch(text,/<svg>/);
});

test("nur offene Vereinsanfragen erscheinen in der Freigabeliste", () => {
  const text=vereinsbedarfAnsicht([
    {id:"1",stand:"beantragt",artikel:"Karten",menge:3,vorschlag:"verein",vorgeschlagen_cent:1200,notiz:"A & B"},
    {id:"2",stand:"freigegeben",artikel:"Hose",menge:1},
  ]);
  assert.match(text,/Karten · 3 Stück/);
  assert.match(text,/12,00/);
  assert.match(text,/A &amp; B/);
  assert.doesNotMatch(text,/Hose/);
});
