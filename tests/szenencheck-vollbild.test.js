import test from "node:test";
import assert from "node:assert/strict";
import { erstelleVollbildSteuerung, istWebApp } from "../src/website/szenencheck-vollbild.js";

function umgebung() {
  const events = new Map(), zustaende = [], aufrufe = [];
  const fenster = { navigator: {}, matchMedia: () => ({ matches: false }) };
  const dokument = {
    fullscreenEnabled: true, documentElement: {},
    addEventListener: (key, fn) => events.set(key, fn),
    removeEventListener: key => events.delete(key),
  };
  dokument.documentElement.requestFullscreen = function (options) {
    aufrufe.push(options);
    dokument.fullscreenElement = this;
    events.get("fullscreenchange")?.();
    return Promise.resolve();
  };
  dokument.exitFullscreen = async () => { aufrufe.push("exit"); dokument.fullscreenElement = null; events.get("fullscreenchange")?.(); };
  const controller = erstelleVollbildSteuerung({ dokument, fenster, beiAenderung: s => zustaende.push(s) });
  return { dokument, fenster, events, zustaende, aufrufe, controller };
}

test("fordert Vollbild im Klick synchron für die gesamte Ansicht an", async () => {
  const u = umgebung();
  const p = u.controller.anfordern();
  assert.deepEqual(u.aufrufe, [{ navigationUI: "hide" }]);
  assert.equal(await p, true);
  assert.equal(u.dokument.fullscreenElement, u.dokument.documentElement);
  assert.equal(u.controller.zustand().vollbild, true);
  u.controller.aufraeumen();
  assert.equal(u.dokument.fullscreenElement, null);
  assert.equal(u.events.size, 0);
});

test("Browserablehnung bleibt bedienbar und lässt sich durch neuen Klick erneut versuchen", async () => {
  const u = umgebung(), request = u.dokument.documentElement.requestFullscreen;
  u.dokument.documentElement.requestFullscreen = () => Promise.reject(new Error("NotAllowedError"));
  assert.equal(await u.controller.anfordern(), false);
  assert.equal(u.controller.zustand().wartet, false);
  assert.equal(u.controller.zustand().fehlgeschlagen, true);
  u.dokument.documentElement.requestFullscreen = request;
  await u.controller.wechseln();
  assert.equal(u.controller.zustand().vollbild, true);
  assert.equal(u.controller.zustand().fehlgeschlagen, false);
  await u.controller.wechseln();
  assert.equal(u.controller.zustand().vollbild, false);
});

test("unterstützt ältere WebKit-Element-APIs mit Rückgabewert void", async () => {
  const u = umgebung();
  delete u.dokument.documentElement.requestFullscreen;
  delete u.dokument.exitFullscreen;
  u.dokument.documentElement.webkitRequestFullscreen = function () { u.dokument.webkitFullscreenElement = this; };
  u.dokument.webkitExitFullscreen = () => { u.dokument.webkitFullscreenElement = null; };
  assert.equal(u.controller.zustand().verfuegbar, true);
  assert.equal(await u.controller.anfordern(), true);
  assert.equal(u.controller.zustand().vollbild, true);
  await u.controller.wechseln();
  assert.equal(u.controller.zustand().vollbild, false);
});

test("zeigt ohne unterstützte Element-API kein irreführendes Vollbildangebot", async () => {
  const u = umgebung();
  delete u.dokument.documentElement.requestFullscreen;
  // Natives Video-Vollbild kann unsere Antwortflächen nicht mitnehmen.
  u.dokument.documentElement.webkitEnterFullscreen = () => { throw new Error("nicht verwenden"); };
  assert.equal(u.controller.zustand().verfuegbar, false);
  assert.equal(await u.controller.anfordern(), false);
  assert.equal(u.controller.zustand().fehlgeschlagen, false);
});

test("respektiert deaktiviertes Vollbild und bereits bestehendes fremdes Vollbild", async () => {
  const u = umgebung();
  u.dokument.fullscreenEnabled = false;
  assert.equal(u.controller.zustand().verfuegbar, false);
  u.dokument.fullscreenEnabled = true;
  u.dokument.fullscreenElement = u.dokument.documentElement;
  await u.controller.anfordern();
  u.controller.aufraeumen();
  assert.equal(u.dokument.fullscreenElement, u.dokument.documentElement);
  assert.equal(u.aufrufe.length, 0);
});

test("ein verspätet erfolgreicher Start lässt nach dem Schließen kein Vollbild zurück", async () => {
  const u = umgebung(); let fertig;
  u.dokument.documentElement.requestFullscreen = () => new Promise(resolve => { fertig = () => { u.dokument.fullscreenElement = u.dokument.documentElement; resolve(); }; });
  const p = u.controller.anfordern();
  u.controller.aufraeumen();
  const gemeldet = u.zustaende.length;
  fertig();
  assert.equal(await p, false);
  assert.equal(u.dokument.fullscreenElement, null);
  assert.equal(u.zustaende.length, gemeldet);
});

test("Browserseitiges Verlassen aktualisiert die Anzeige ohne erneuten Vollbildzwang", async () => {
  const u = umgebung();
  await u.controller.anfordern();
  u.dokument.fullscreenElement = null;
  u.events.get("fullscreenchange")();
  assert.equal(u.zustaende.at(-1).vollbild, false);
  assert.equal(u.aufrufe.length, 1);
});

test("erkennt installierte Web-Apps über Standardmodus oder iOS-Standalone", () => {
  assert.equal(istWebApp({ navigator: { standalone: true } }), true);
  assert.equal(istWebApp({ matchMedia: () => ({ matches: true }) }), true);
  assert.equal(istWebApp({ navigator: {} }), false);
});
