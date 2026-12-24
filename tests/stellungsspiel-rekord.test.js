import test from "node:test";
import assert from "node:assert/strict";
import { leseRekord, merkeRunde, rekordText } from "../src/website/stellungsspiel-rekord.js";

const neuerSpeicher = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test("Rekord steigt, sinkt nie und gehört zum Konto", () => {
  const s = neuerSpeicher();
  assert.deepEqual(merkeRunde(s, "a", "r1", 300), { vorher: null, rekord: 300, neu: false });
  assert.deepEqual(merkeRunde(s, "a", "r1", 250), { vorher: 300, rekord: 300, neu: false });
  assert.deepEqual(merkeRunde(s, "a", "r1", 410), { vorher: 300, rekord: 410, neu: true });
  assert.equal(leseRekord(s, "a", "r1"), 410);
  assert.equal(leseRekord(s, "b", "r1"), null);
});

test("Neue Bewertungsregeln, defekter oder gesperrter Speicher: kein Rekord, kein Absturz", () => {
  const s = neuerSpeicher();
  merkeRunde(s, "a", "r1", 300);
  assert.equal(leseRekord(s, "a", "r2"), null);
  s.setItem("schiriStellungRekord.v1:a", "{kaputt");
  assert.equal(leseRekord(s, "a", "r1"), null);
  assert.equal(merkeRunde(null, "a", "r1", 200).rekord, 200);
  assert.equal(leseRekord(null, "a", "r1"), null);
});

test("Der Satz nach der Runde passt zum Ergebnis", () => {
  assert.match(rekordText(300, { vorher: null, rekord: 300, neu: false }), /erster Rekord/);
  assert.match(rekordText(410, { vorher: 300, rekord: 410, neu: true }), /Neuer Rekord! Vorher waren es 300/);
  assert.match(rekordText(409, { vorher: 410, rekord: 410, neu: false }), /fehlte 1 Punkt\./);
  assert.match(rekordText(410, { vorher: 410, rekord: 410, neu: false }), /eingestellt/);
});
