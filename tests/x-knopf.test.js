// Max 22.12.2026: Schliessen ist auf der ganzen Website derselbe runde
// X-Knopf aus stil/x-knopf.css - nie mit Wort, nie eine eigene Variante.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const lies = (datei) => readFileSync(new URL("../" + datei, import.meta.url), "utf8");

test("jede Seite laedt den X-Knopf", () => {
  const seiten = readdirSync(new URL("../", import.meta.url)).filter((d) => d.endsWith(".html") && !d.startsWith("._"));
  for (const seite of seiten) {
    assert.match(lies(seite), /href="stil\/x-knopf\.css"/, `${seite} laedt stil/x-knopf.css nicht`);
  }
});

test("die Fenster der Website schliessen mit dem X-Knopf", () => {
  const erwartet = {
    "src/ui/login-dialog.js": /class="anmelde-schliessen x-knopf"/,
    "src/ui/profil-fenster.js": /erklaerung-schliessen-button x-knopf/,
    "src/website/termine-seite.js": /class="dialog-schliessen x-knopf"/,
    "src/website/szenencheck-spiel.js": /class="sc-schliessen x-knopf"/,
    "src/website/abzeichen-sammlung.js": /'abzeichen-schliessen x-knopf'/,
    "src/website/joker-vorrat.js": /'abzeichen-schliessen x-knopf'/,
    "src/website/spesen-route-dialog.js": /'spesen-route-schliessen x-knopf'/,
    "src/website/duell-seite.js": /class="x-knopf" aria-label="Schließen" data-abbrechen/,
    "freigabe.html": /class="fg-dialog-schliessen x-knopf"/,
  };
  for (const [datei, muster] of Object.entries(erwartet)) {
    assert.match(lies(datei), muster, `${datei} nutzt den X-Knopf nicht`);
  }
  assert.doesNotMatch(lies("src/website/spesen-route-dialog.js"), /knopf\('Schließen'/,
    "die Routenhilfe schliesst wieder mit dem Wort statt mit dem X");
});

test("der grosse Video-Schliessen-Knopf ist der helle X-Knopf auf dunklem Grund", () => {
  assert.match(lies("stil/x-knopf.css"), /button\.x-knopf\.x-knopf--auf-dunkel\s*\{/);
  for (const seite of ["quiz.html", "duell.html", "szenencheck.html"]) {
    const html = lies(seite);
    assert.match(html, /class="video-gross-schliessen-button x-knopf x-knopf--auf-dunkel"[^>]*aria-label="Video schließen"/,
      `${seite}: Video-Schliessen-Knopf ist nicht der X-Knopf`);
    const knopf = html.match(/<button id="video-gross-schliessen-button"[\s\S]*?<\/button>/)[0];
    assert.doesNotMatch(knopf, /Schließen</, `${seite}: Video-Schliessen-Knopf traegt wieder ein Wort`);
  }
});
