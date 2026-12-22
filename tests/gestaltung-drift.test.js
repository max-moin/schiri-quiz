// ============================================================
//  Gestaltungs-Drift: es darf nur besser werden, nicht schlechter
// ------------------------------------------------------------
//  Stand 16.12.2026: In den Stildateien standen 1.383 feste Hex-Farben,
//  zwölf verschiedene Schriftstärken und 42 verschiedene Eckenradien.
//  Allein sechs fast gleiche Dunkelgrüns. Das ist kein Fehler, den man
//  an einem Abend behebt - aber es darf nicht weiter wachsen.
//
//  Darum ein "Sperrklinken"-Test: Die Obergrenzen unten sind der
//  gemessene Ist-Stand. Wer Werte durch Tokens aus stil/basis.css
//  ersetzt, darf die Grenze im selben Commit senken. Wer neue feste
//  Werte einbaut, bekommt hier einen roten Test und nimmt stattdessen
//  ein Token (--abstand-*, --radius-*, --gewicht-*, Farbrollen).
//  Regeln und Begründung: docs/gestaltung.md
// ============================================================
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const OBERGRENZE = {
  hexFarben: 498, // 22.12.2026: 636 -> 498 durch die Farbrollen fuer den Dunkelmodus
  grossbuchstabenLabels: 6,
  eckenradien: 34,
};
// Erlaubte Schriftstärken. Neue Zwischenwerte (450, 550, 680 …) nicht
// hinzufügen; Ziel ist 400/500/600/700 plus 800 für den Aufmacher.
const ERLAUBTE_STAERKEN = new Set(["400", "450", "500", "550", "600", "650", "680", "700", "750", "760", "800", "850"]);

function stilQuellen() {
  const ordner = new URL("../stil/", import.meta.url);
  const dateien = readdirSync(ordner).filter((d) => d.endsWith(".css") && !d.startsWith("._"))
    .map((d) => ["stil/" + d, readFileSync(new URL(d, ordner), "utf8")]);
  dateien.push(["style.css", readFileSync(new URL("../style.css", import.meta.url), "utf8")]);
  return dateien.map(([name, text]) => {
    let ohneKommentar = text.replace(/\/\*[\s\S]*?\*\//g, "");
    // Die Token-Definitionen selbst sind gewollt.
    if (name === "stil/basis.css") ohneKommentar = ohneKommentar.replace(/:root\s*\{[\s\S]*?\}/, "");
    return [name, ohneKommentar];
  });
}

function messen() {
  let hexFarben = 0, grossbuchstabenLabels = 0, transitionAll = 0, verlaufstext = 0;
  const staerken = new Set(), radien = new Set();
  for (const [, css] of stilQuellen()) {
    hexFarben += (css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length;
    grossbuchstabenLabels += (css.match(/text-transform:\s*uppercase/g) || []).length;
    transitionAll += (css.match(/transition:\s*all\b/g) || []).length;
    verlaufstext += (css.match(/background-clip:\s*text/g) || []).length;
    for (const m of css.matchAll(/font-weight:\s*(\d+)/g)) staerken.add(m[1]);
    for (const m of css.matchAll(/border-radius:\s*([0-9.]+(?:px|rem))\s*[;}]/g)) radien.add(m[1]);
  }
  return { hexFarben, grossbuchstabenLabels, transitionAll, verlaufstext, staerken, eckenradien: radien.size };
}

test("keine neuen festen Farben, Großbuchstaben-Labels oder Eckenradien", () => {
  const ist = messen();
  for (const [schluessel, grenze] of Object.entries(OBERGRENZE)) {
    assert.ok(ist[schluessel] <= grenze,
      `${schluessel}: ${ist[schluessel]} statt höchstens ${grenze}. Bitte Tokens aus stil/basis.css nehmen (docs/gestaltung.md).`);
  }
});

test("keine neuen Schriftstärken-Zwischenwerte", () => {
  const fremd = [...messen().staerken].filter((s) => !ERLAUBTE_STAERKEN.has(s));
  assert.deepEqual(fremd, [], `Neue Schriftstärke(n) ${fremd.join(", ")} - bitte --gewicht-* verwenden.`);
});

test("keine Animation auf alles und kein Verlaufstext", () => {
  const ist = messen();
  assert.equal(ist.transitionAll, 0, "transition: all animiert auch Layout - Eigenschaften einzeln nennen.");
  assert.equal(ist.verlaufstext, 0, "Verlaufstext (background-clip: text) wirkt generisch und ist schlecht lesbar.");
});

test("das Gestaltungsraster steht in stil/basis.css bereit", () => {
  const basis = readFileSync(new URL("../stil/basis.css", import.meta.url), "utf8");
  for (const token of ["--abstand-4", "--radius-steuer", "--radius-karte", "--gewicht-stark", "--bewegung"]) {
    assert.match(basis, new RegExp(token + ":"), token);
  }
});

test("die einheitlichen b-Bausteine werden nur in stil/einheit.css gestaltet", () => {
  // Sonst färbt jede Seite die Bausteine wieder ein bisschen anders ein,
  // und nach einem Jahr gibt es erneut 100 Knopf-Varianten.
  const fremd = stilQuellen()
    .filter(([name, css]) => name !== "stil/einheit.css" && /\.b-[a-z]/.test(css))
    .map(([name]) => name);
  assert.deepEqual(fremd, [], "b-Klassen nur in stil/einheit.css gestalten: " + fremd.join(", "));
});

test("stil/einheit.css nimmt nur Tokens", () => {
  const css = readFileSync(new URL("../stil/einheit.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, "feste Farbe in einheit.css");
  assert.doesNotMatch(css, /font-weight:\s*\d/, "feste Schriftstärke in einheit.css");
  assert.doesNotMatch(css, /border-radius:\s*[0-9]/, "fester Eckenradius in einheit.css");
});

test("das Quiz-Bündel style.css führt dieselben Rasterwerte wie stil/basis.css", () => {
  // quiz.html lädt basis.css nicht; die Tokens stehen dort ein zweites Mal
  // (17.12.2026). Weichen sie ab, sieht das Quiz anders aus als der Rest.
  const lese = (datei) => {
    const text = readFileSync(new URL("../" + datei, import.meta.url), "utf8");
    const root = text.match(/:root\s*\{[\s\S]*?\n\}/)[0];
    return Object.fromEntries([...root.matchAll(/--((?:abstand|radius|gewicht|dauer)-[a-z0-9]+):\s*([^;]+);/g)]
      .map((t) => [t[1], t[2].trim()]));
  };
  const basis = lese("stil/basis.css");
  const quiz = lese("style.css");
  assert.ok(Object.keys(basis).length >= 20, "Rasterwerte in basis.css nicht gefunden");
  assert.deepEqual(quiz, basis);
});

test("keine Farbvariable verweist im Kreis auf sich selbst", () => {
  // 17.12.2026: style.css setzte --blau: var(--blue), video-player.css
  // --blue: var(--blau). Der Kreis machte den Fokusrahmen im Quiz ungültig,
  // ohne dass irgendwo ein Fehler erschien.
  const dateien = ["style.css", ...readdirSync(new URL("../stil/", import.meta.url))
    .filter((d) => d.endsWith(".css") && !d.startsWith("._")).map((d) => "stil/" + d)];
  const verweise = new Map();
  for (const datei of dateien) {
    const text = readFileSync(new URL("../" + datei, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const block of text.matchAll(/:root\s*\{([^}]*)\}/g)) {
      for (const [, name, wert] of block[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
        const ziele = [...wert.matchAll(/var\(\s*(--[a-z0-9-]+)/g)].map((t) => t[1]);
        verweise.set(name, [...(verweise.get(name) || []), ...ziele]);
      }
    }
  }
  const pruefe = (name, weg) => {
    if (weg.includes(name)) assert.fail("Kreis: " + [...weg, name].join(" → "));
    for (const ziel of verweise.get(name) || []) pruefe(ziel, [...weg, name]);
  };
  for (const name of verweise.keys()) pruefe(name, []);
});
