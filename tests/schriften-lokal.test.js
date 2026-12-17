import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";

// Seit 17.12.2026 liefern wir Inter und Poppins selbst aus (schriften/).
// Vorher ging bei jedem Seitenaufruf die IP-Adresse an Google Fonts, und
// Abschnitt 8a der Datenschutzerklärung musste das erklären. Kommt ein
// Google-Link zurück, stimmt die Datenschutzerklärung nicht mehr.
const wurzel = new URL("../", import.meta.url);
const lies = (pfad) => readFileSync(new URL(pfad, wurzel), "utf8");

test("keine Seite lädt Schriften von Google", () => {
  for (const seite of readdirSync(wurzel).filter((d) => d.endsWith(".html"))) {
    assert.doesNotMatch(lies(seite), /fonts\.(googleapis|gstatic)\.com/, seite + " lädt wieder Google-Schriften");
  }
  for (const datei of ["style.css", ...readdirSync(new URL("stil/", wurzel)).map((d) => "stil/" + d)]) {
    if (datei.endsWith(".css")) assert.doesNotMatch(lies(datei), /fonts\.(googleapis|gstatic)\.com/, datei);
  }
});

test("jede eingebundene Schriftdatei liegt im Projekt, mit Lizenz", () => {
  for (const [datei, praefix] of [["stil/basis.css", "stil/"], ["style.css", ""]]) {
    const pfade = [...lies(datei).matchAll(/url\("([^"]+\.woff2)"\)/g)].map((t) => t[1]);
    assert.ok(pfade.length >= 8, datei + " bindet die Schriften nicht ein");
    for (const pfad of pfade) {
      assert.ok(existsSync(new URL(praefix + pfad, wurzel)), `${datei}: ${pfad} fehlt`);
    }
  }
  assert.ok(existsSync(new URL("schriften/OFL-Inter.txt", wurzel)));
  assert.ok(existsSync(new URL("schriften/OFL-Poppins.txt", wurzel)));
});

test("die Datenschutzerklärung nennt keinen Schriftabruf bei Google mehr", () => {
  const abschnitt = lies("datenschutz.html").match(/<h2>8a\.[\s\S]*?<h2>8b\./)[0];
  assert.match(abschnitt, /eigenen Server/);
  assert.doesNotMatch(abschnitt, /Google-Font|fonts\.g/);
});
