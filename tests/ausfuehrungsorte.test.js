import assert from "node:assert/strict";
import test from "node:test";
import {
  ausfuehrungsortLabel, ortsauswahlFuerRegel, pruefeAuswahlOrt
} from "../src/shared/ausfuehrungsorte.js";
import { vergleicheOrtLokal, pruefeFreieEntscheidung, pruefeVollstaendig } from "../api/entscheidung-bewerten.js";

test("Ortsvorschläge sind kurz und folgen nur der Regelnummer", () => {
  const abseits = ortsauswahlFuerRegel(11);
  assert.ok(abseits.length <= 6);
  assert.notDeepEqual(abseits, ortsauswahlFuerRegel(17));
  assert.ok(abseits.some(x => x.id === "ort:v1:abseits_eingriff"));
  assert.ok(abseits.some(x => x.id === "ort:v1:abseits_abspiel"));
  assert.ok(ortsauswahlFuerRegel(17).some(x => x.id === "ort:v1:eckbereich"));
  assert.equal(ortsauswahlFuerRegel(null).length, new Set(ortsauswahlFuerRegel(null).map(x => x.id)).size);
});

test("Eckstoß verlangt die Ortswahl nur bei explizit versionierter Aufgabe", async () => {
  const neu = { fortsetzung_ort: "ort:v1:eckbereich", kern_richtig: true,
    fordert_fortsetzung_fuer: false, fordert_strafe: false };
  const alt = { ...neu, fortsetzung_ort: "Eckbereich" };
  const antwort = { spielfortsetzung: "eckstoss" };
  assert.equal(pruefeVollstaendig(antwort, alt), null);
  assert.equal(pruefeVollstaendig(antwort, neu), "Ort der Spielfortsetzung fehlt.");
  assert.equal(pruefeVollstaendig({ spielfortsetzung: "weiterspielen" }, neu), null);
  assert.equal((await pruefeFreieEntscheidung({ ...antwort, fortsetzung_ort: "ort:v1:eckbereich" }, neu)).gleichwertig, true);
  assert.equal((await pruefeFreieEntscheidung({ ...antwort, fortsetzung_ort: "ort:v1:torraum" }, neu)).gleichwertig, false);
});

test("Begriffe werden genau gleichgesetzt, nicht räumlich oder nach Schlüsselwort", () => {
  assert.equal(pruefeAuswahlOrt("Ort des Foulspiels", "ort:v1:vergehen"), true);
  assert.equal(pruefeAuswahlOrt("dort, wo das Foul passiert ist", "ort:v1:vergehen"), true);
  assert.equal(pruefeAuswahlOrt("nicht dort, wo das Foul passiert ist", "ort:v1:vergehen"), false);
  assert.equal(pruefeAuswahlOrt("Ort des Fouls, aber fünf Meter weiter", "ort:v1:vergehen"), false);
  assert.equal(pruefeAuswahlOrt("Ort der letzten Ballberührung", "ort:v1:ball_unterbrechung"), false);
  assert.equal(pruefeAuswahlOrt("Position bei Abspiel", "ort:v1:abseits_eingriff"), false);
  assert.equal(pruefeAuswahlOrt("ort:v1:fehlt", "ort:v1:fehlt"), false);
  assert.equal(ausfuehrungsortLabel("ort:v1:eckbereich"), "Nächstgelegener Eckbereich");
});

test("der Bewertungsweg braucht für versionierte Orte keine KI, auch bei Sonderformulierungen", async () => {
  const kontext = { fortsetzung_ort: "ort:v1:vergehen", kern_richtig: true };
  for (const [fortsetzung_ort, erwartung] of [["Ort des Foulspiels", true], ["zwischen 16er und Eckfahne", false]]) {
    const antwort = { spielfortsetzung: "direkter_freistoss", fortsetzung_ort };
    const ergebnis = await pruefeFreieEntscheidung(antwort, kontext);
    assert.equal(ergebnis.gleichwertig, erwartung);
  }
  assert.equal(pruefeAuswahlOrt("ein alter Sonderort", "ein alter Sonderort"), null);
  assert.equal(vergleicheOrtLokal("Ort des Foulspiels", "Ort des Vergehens"), true);
  assert.equal(vergleicheOrtLokal("auf Höhe des zweiten Pfostens", "Ort des Vergehens"), null);
});
