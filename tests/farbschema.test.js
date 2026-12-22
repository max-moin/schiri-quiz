// ============================================================
//  Hell und dunkel - eigenes Dunkeldesign statt Zwangs-Abdunkeln
// ------------------------------------------------------------
//  22.12.2026: Auf Max' Android-Handy im Dunkelmodus hat der Browser die
//  Startseite selbst abgedunkelt (Chrome "Auto Dark"): schwarzer Knopf auf
//  dunklem Grund, Wappen auf grauem Kasten. Seitdem hat die Seite ein
//  eigenes dunkles Farbschema über die Tokens in stil/basis.css (und
//  style.css fürs Quiz) und sagt dem Browser "light dark". Dann färbt
//  Chrome nichts mehr selbst um.
//
//  Damit das hält: Anthrazit (--marke*) ist eine Fläche, als Schriftfarbe
//  gibt es --text-marke*; Weiß auf dunklen Flächen ist --weiss, nicht
//  --flaeche (die wird im Dunkeln dunkel).
// ============================================================
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const wurzel = new URL("../", import.meta.url);
const lies = (pfad) => readFileSync(new URL(pfad, wurzel), "utf8");
const ohneKommentare = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");
function stilDateien() {
  const ordner = new URL("stil/", wurzel);
  return [...readdirSync(ordner).filter((d) => d.endsWith(".css") && !d.startsWith("._")).map((d) => "stil/" + d), "style.css"];
}

test("jede HTML-Seite meldet hell und dunkel", () => {
  const seiten = readdirSync(wurzel).filter((d) => d.endsWith(".html") && !d.startsWith("._"));
  assert.ok(seiten.length >= 20, "unerwartet wenige HTML-Seiten");
  for (const seite of seiten) {
    assert.match(lies(seite), /<meta name="color-scheme" content="light dark"\s*\/?>/, `${seite}: color-scheme-Angabe fehlt`);
  }
});

test("die Grundstile haben ein dunkles Farbschema", () => {
  for (const datei of ["stil/basis.css", "style.css"]) {
    const css = lies(datei);
    assert.match(css, /:root\s*\{[^}]*color-scheme:\s*light dark;/, `${datei}: color-scheme fehlt`);
    assert.match(css, /@media screen and \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{/, `${datei}: Dunkelmodus-Tokens fehlen`);
    for (const token of ["--weiss", "--schwarz", "--text-marke", "--text-rot", "--text-gelb", "--text-gruen", "--rand-steuer"]) {
      assert.match(css, new RegExp(token + ":"), `${datei}: ${token} fehlt`);
    }
  }
});

test("Anthrazit ist keine Schriftfarbe und Weiß auf dunklen Flächen ist --weiss", () => {
  for (const datei of stilDateien()) {
    const css = ohneKommentare(lies(datei));
    assert.doesNotMatch(css, /(^|[;{\s])color:\s*var\(--marke(-dunkel|-hell)?\)/, `${datei}: color: var(--marke…) wird im Dunkeln unlesbar, --text-marke… nehmen`);
    assert.doesNotMatch(css, /(^|[;{\s])(color|fill|stroke):\s*var\(--(flaeche|card|card-bg)\)/, `${datei}: Schrift in Flächenfarbe wird im Dunkeln unsichtbar, --weiss nehmen`);
  }
});

test("Dunkelmodus nur auf dem Bildschirm, gedruckt wird hell", () => {
  for (const datei of stilDateien()) {
    const css = ohneKommentare(lies(datei));
    assert.doesNotMatch(css, /@media\s*\(prefers-color-scheme:\s*dark\)/, `${datei}: bitte "@media screen and (prefers-color-scheme: dark)"`);
  }
});
