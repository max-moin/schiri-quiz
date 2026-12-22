import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const lies = (pfad) => readFileSync(new URL(`../${pfad}`, import.meta.url), "utf8");

test("das Wochenquiz zeigt eine Frage pro Bildschirm und ist verdrahtet", () => {
  // 22.12.2026, Max: eine Frage pro Bildschirm, Kacheln oben, feste
  // Aktionsleiste unten, schlanker Kopf mit Kontoknopf.
  const quiz = lies("quiz.html");
  assert.match(quiz, /src="src\/features\/quiz-einzelansicht\.js"/);
  assert.match(quiz, /src="src\/ui\/quiz-konto\.js"/);
  assert.match(quiz, /href="stil\/quiz-einzelansicht\.css"/);
  assert.match(quiz, /class="kopf kopf-schlank"/);
  assert.match(quiz, /id="quiz-konto-knopf"/);
  const app = lies("app.js");
  assert.match(app, /erstelleEinzelansicht\(\{ istBeantwortet/);
  assert.match(app, /montiereQuizKonto\(\)/);
  assert.match(lies("src/features/weekly-quiz.js"), /istBeantwortet \}\);/);
});

test("der Fortschrittsbalken waechst am Anfang schneller, die Zahl bleibt echt", () => {
  const quelle = lies("src/features/weekly-quiz.js");
  assert.match(quelle, /\(1 - \(1 - anteil\) \*\* 2\)/);
  assert.match(quelle, /aria-valuenow", String\(prozent\)/);
});

test("die Flamme oeffnet ein Fenster statt das Quiz zu verlassen", () => {
  const quelle = lies("src/website/quiz-serienzaehler.js");
  assert.match(quelle, /e\.preventDefault\(\)/);
  assert.match(quelle, /showModal\(\)/);
});

test("Kontoknopf zeigt Initialen", () => {
  const kontext = { globalThis: {} };
  vm.runInNewContext(lies("src/ui/quiz-konto.js"), kontext);
  const { initialen } = kontext.globalThis.SchiriQuizKonto;
  assert.equal(initialen("Max M."), "MM");
  assert.equal(initialen("peter"), "P");
  assert.equal(initialen(""), "?");
});
