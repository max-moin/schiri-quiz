import test from "node:test";
import assert from "node:assert/strict";
import { wischWahl, fertigeAntwort, schrittGueltig } from "../src/website/szenencheck-ablauf.js";

test("Gesten wählen dieselben vier Karten wie die Tippflächen", () => {
  assert.equal(wischWahl(-70, 5, "karte"), "keine");
  assert.equal(wischWahl(2, -70, "karte"), "gelb");
  assert.equal(wischWahl(70, 4, "karte"), "gelb_rot");
  assert.equal(wischWahl(2, 70, "karte"), "rot");
  assert.equal(wischWahl(-70, 0, "pfiff"), "weiterspielen");
  assert.equal(wischWahl(70, 0, "pfiff"), "foul");
});

test("Abbrechen, diagonale Gesten und andere Antwortarten wählen nichts", () => {
  for (const [x, y, feld] of [[5, 6, "karte"], [60, 60, "karte"], [0, -80, "pfiff"], [80, 0, "wahl"], [80, 0, "text"], [NaN, 0, "karte"]]) {
    assert.equal(wischWahl(x, y, feld), null);
  }
});

test("Pfiff und Karte werden gemeinsam und erst vollständig gespeichert", () => {
  const szene = { art: "detail" };
  assert.equal(fertigeAntwort(szene, { pfiff: "foul" }), null);
  assert.equal(fertigeAntwort(szene, { pfiff: "foul", karte: "blau" }), null);
  assert.deepEqual(fertigeAntwort(szene, { pfiff: "foul", karte: "gelb", text: "fremdes Feld" }), { pfiff: "foul", karte: "gelb" });
  // Weiterspielen darf nicht automatisch die Entscheidung über die Strafe ersetzen.
  assert.deepEqual(fertigeAntwort(szene, { pfiff: "weiterspielen", karte: "rot" }), { pfiff: "weiterspielen", karte: "rot" });
  assert.deepEqual(fertigeAntwort(szene, { enthaltung: true, pfiff: "foul" }), { enthaltung: true });
});

test("Multiple Choice akzeptiert nur die angebotene Einzelantwort", () => {
  const s = { art: "multipleChoice", optionen: ["Antwort A", "Antwort B"] };
  assert.equal(fertigeAntwort(s, { wahl: "fremd" }), null);
  assert.deepEqual(fertigeAntwort(s, { wahl: "Antwort B" }), { wahl: "Antwort B" });
});

test("Freitext bleibt privat im vorhandenen Antwortformat und wird vor dem Senden getrimmt", () => {
  const s = { art: "freitext" };
  assert.equal(fertigeAntwort(s, { text: "  " }), null);
  assert.equal(schrittGueltig(s, { text: "x".repeat(1201) }, "text"), false);
  assert.deepEqual(fertigeAntwort(s, { text: "  Meine Einschätzung  " }), { text: "Meine Einschätzung" });
  assert.equal(schrittGueltig(s, { text: "x".repeat(1200) }, "text"), true);
});
