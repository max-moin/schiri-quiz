import test from "node:test";
import assert from "node:assert/strict";
import { verdrahteAntwortWischen } from "../src/website/szenencheck-wischen.js";

function aufbau(feld = "karte") {
  const listener = new Map(), auswahl = [], vorschau = [];
  let abbrueche = 0, bewegungen = 0, gesperrt = false;
  const flaeche = {
    addEventListener(n, f) { listener.set(n, f); },
    removeEventListener(n, f) { if (listener.get(n) === f) listener.delete(n); },
  };
  const captures = new Set();
  const antwort = {
    setPointerCapture(id) { captures.add(id); },
    hasPointerCapture(id) { return captures.has(id); },
    releasePointerCapture(id) { captures.delete(id); sende("lostpointercapture", { pointerId: id }); },
  };
  function sende(name, args = {}) {
    const e = { pointerId: 1, button: 0, isPrimary: true, clientX: 450, clientY: 100, target: antwort, preventDefault() { this.verhindert = true; }, ...args };
    listener.get(name)?.(e);
    return e;
  }
  const entfernen = verdrahteAntwortWischen({ flaeche, feld, istGesperrt: () => gesperrt,
    beiWahl: (...a) => auswahl.push(a), beiVorschau: (...a) => vorschau.push(a),
    beiAbbruch: () => abbrueche++, beiBewegung: () => bewegungen++,
  });
  return { flaeche, antwort, sende, auswahl, vorschau, captures, entfernen, sperren: () => { gesperrt = true; },
    get abbrueche() { return abbrueche; }, get bewegungen() { return bewegungen; } };
}

test("Wischen beginnt auf einer beliebigen Antwort und behält deren Pointer Capture", () => {
  const s = aufbau();
  s.sende("pointerdown", { clientX: 80, clientY: 210 });
  assert.ok(s.captures.has(1));
  s.sende("pointermove", { clientX: 150, clientY: 215 });
  assert.deepEqual(s.vorschau, [["gelb_rot", 70, 5]]);
  assert.deepEqual(s.auswahl, []); // Erst das Loslassen entscheidet.
  s.sende("pointerup", { clientX: 170, clientY: 215 });
  assert.deepEqual(s.auswahl, [["gelb_rot", 90, 5]]);
  assert.equal(s.captures.size, 0);
  assert.equal(s.abbrueche, 0); // lostpointercapture beim Loslassen verwirft nicht die Wahl.
});

test("Ein Tap mit leichtem Zittern bleibt der normalen Button-Bedienung überlassen", () => {
  const s = aufbau(); s.sende("pointerdown");
  s.sende("pointermove", { clientX: 453, clientY: 101 });
  s.sende("pointerup", { clientX: 454, clientY: 102 });
  assert.deepEqual(s.auswahl, []);
  assert.deepEqual(s.vorschau, []);
  assert.equal(s.bewegungen, 0);
});

test("Auch ohne Pointermove wird die Richtung aus Start und Ende bestimmt", () => {
  const s = aufbau(); s.sende("pointerdown");
  s.sende("pointerup", { clientX: 450, clientY: 20 });
  assert.deepEqual(s.auswahl, [["gelb", 0, -80]]);
  assert.equal(s.bewegungen, 1);
});

for (const [name, dx, dy] of [["kurz", 20, 0], ["diagonal", 70, 70]]) test(`Eine ${name}e Geste löst keine Auswahl aus`, () => {
  const s = aufbau(); s.sende("pointerdown");
  s.sende("pointermove", { clientX: 450 + dx, clientY: 100 + dy });
  s.sende("pointerup", { clientX: 450 + dx, clientY: 100 + dy });
  assert.deepEqual(s.auswahl, []); assert.equal(s.abbrueche, 1); assert.ok(s.bewegungen > 0);
});

for (const ereignis of ["pointercancel", "lostpointercapture"]) test(`${ereignis} verwirft die Geste`, () => {
  const s = aufbau(); s.sende("pointerdown");
  s.sende("pointermove", { clientX: 530 }); s.sende(ereignis);
  s.sende("pointerup", { clientX: 530 });
  assert.deepEqual(s.auswahl, []); assert.equal(s.abbrueche, 1);
});

test("Ein zweiter Finger bricht ab; fremde Pointer wählen nichts", () => {
  const s = aufbau(); s.sende("pointerdown");
  s.sende("pointermove", { pointerId: 2, clientX: 530 });
  assert.deepEqual(s.vorschau, []);
  s.sende("pointerdown", { pointerId: 2, isPrimary: false });
  s.sende("pointerup", { clientX: 530 });
  assert.deepEqual(s.auswahl, []); assert.equal(s.abbrueche, 1);
});

test("Pfeiltasten am Gruppenfokus wählen, Tasten auf Buttons bleiben unverändert", () => {
  const s = aufbau("pfiff");
  assert.ok(s.sende("keydown", { target: s.flaeche, key: "ArrowRight" }).verhindert);
  assert.deepEqual(s.auswahl, [["foul", 0, 0]]);
  assert.equal(s.sende("keydown", { key: "ArrowLeft" }).verhindert, undefined);
  assert.equal(s.sende("keydown", { target: s.flaeche, key: "ArrowUp" }).verhindert, undefined);
  assert.equal(s.auswahl.length, 1);
});

test("Gesperrte und entfernte Steuerungen nehmen keine Eingabe an", () => {
  const s = aufbau(); s.sperren(); s.sende("pointerdown");
  s.sende("pointerup", { clientX: 530 });
  s.sende("keydown", { target: s.flaeche, key: "ArrowRight" });
  assert.deepEqual(s.auswahl, []);
  const t = aufbau(); t.sende("pointerdown"); t.entfernen();
  assert.equal(t.captures.size, 0);
  t.sende("pointerup", { clientX: 530 });
  t.sende("keydown", { target: t.flaeche, key: "ArrowRight" });
  assert.deepEqual(t.auswahl, []);
});
