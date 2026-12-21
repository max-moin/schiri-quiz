import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const lies = (pfad) => readFileSync(new URL("../" + pfad, import.meta.url), "utf8");

test("Live-Bausteine sind herauslösbar: kein Login, kein Speicher, keine Vereinsseite", () => {
  const ordner = new URL("../src/beobachten/ui/", import.meta.url);
  for (const datei of readdirSync(ordner)) {
    const js = readFileSync(new URL(datei, ordner), "utf8");
    assert.doesNotMatch(js, /SchiriAnmeldung|SchiriRpc|verein\.config|getElementById|localStorage|sessionStorage|indexedDB|fetch\(/,
      `${datei} hängt an Host-Funktionen`);
    for (const [, pfad] of js.matchAll(/from\s+"([^"]+)"/g)) {
      assert.match(pfad, /^\.\.\/kern\/[a-z-]+\.js$|^\.\/[a-z-]+\.js$/, `${datei} importiert außerhalb von src/beobachten: ${pfad}`);
    }
  }
});

test("Live-Ansicht: feste Bedienwege aus dem Konzept", () => {
  const js = lies("src/beobachten/ui/live.js");
  // Eine Bewertung trifft nie still eine alte Szene.
  assert.match(js, /Zum Bewerten erst die Zeile antippen/);
  // Phasenende liegt im Menü, nicht in der Leiste am Daumen.
  const leiste = js.match(/<nav class="bo-leiste"[\s\S]*?<\/nav>/)[0];
  assert.doesNotMatch(leiste, /"phase"|Halbzeit|beenden/);
  assert.match(leiste, /Rückgängig/);
  // Erfassen reagiert auf echte Aktivierung (click), nicht auf Berührung beim Scrollen.
  assert.doesNotMatch(js, /pointerdown|touchstart/);
});

test("Bewertungsfarben sind keine Kartenfarben, Knöpfe groß genug", () => {
  const css = lies("stil/beobachten.css");
  const urteile = css.split("\n").filter((z) => z.includes(".bo-urteil")).join("\n");
  assert.doesNotMatch(urteile, /--red|--karte-gelb/);
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, "feste Farbe statt Token");
  for (const klasse of ["bo-szene", "bo-moment", "bo-urteil", "bo-leistenknopf"]) {
    const regel = css.match(new RegExp(`\\.${klasse} \\{[\\s\\S]*?\\}`))[0];
    const hoehe = Number(regel.match(/min-height:\s*(\d+)px/)[1]);
    assert.ok(hoehe >= 48, `${klasse} nur ${hoehe}px hoch`);
  }
});

test("Seite Beobachten ist versteckt und nicht verlinkt", () => {
  const html = lies("beobachten.html");
  assert.match(html, /<meta name="robots" content="noindex" \/>/);
  assert.match(html, /src\/website\/beobachten-seite\.js/);
  for (const seite of ["index.html", "training.html", "seite.js"]) {
    assert.doesNotMatch(lies(seite), /beobachten\.html/, `${seite} verlinkt die versteckte Seite`);
  }
});
