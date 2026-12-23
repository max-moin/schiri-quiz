import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const lies = (pfad) => readFileSync(new URL(`../${pfad}`, import.meta.url), "utf8");

test("das Wochenquiz zeigt eine Frage pro Bildschirm und ist verdrahtet", () => {
  // 22.12.2026, Max: eine Frage pro Bildschirm, Kacheln oben, feste
  // Aktionsleiste unten, schlanker Kopf mit Kontoknopf.
  const quiz = lies("quiz.html");
  assert.match(quiz, /src="src\/features\/quiz-einzelansicht\.js"/);
  assert.match(quiz, /src="src\/ui\/quiz-hilfemenue\.js"/);
  assert.match(quiz, /href="stil\/quiz-einzelansicht\.css"/);
  assert.match(quiz, /class="kopf kopf-schlank"/);
  assert.match(quiz, /id="quiz-hilfe-knopf"[^>]*aria-label="Hilfe und Problem melden">\?</);
  assert.match(quiz, /href="stil\/x-knopf\.css"/);
  const app = lies("app.js");
  assert.match(app, /erstelleEinzelansicht\(\{ istBeantwortet/);
  assert.match(app, /montiereHilfemenue\(\)/);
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

test("Schliessen ist ueberall auf der Quizseite derselbe runde X-Knopf", () => {
  // Max 22.12.2026: ein gemeinsames Design statt eckiger und runder,
  // kleiner und grosser Varianten - und nie mit Wort.
  const css = lies("stil/x-knopf.css");
  assert.match(css, /border-radius: 50%/);
  assert.match(css, /font-size: 0/);
  for (const datei of ["src/features/frage-melden.js", "src/features/quiz-joker.js", "src/ui/seitenhilfe.js",
    "src/ui/quiz-hilfemenue.js", "src/website/quiz-serienzaehler.js"]) {
    assert.match(lies(datei), /x-knopf/, `${datei} nutzt den X-Knopf nicht`);
  }
  assert.match(lies("quiz.html"), /erklaerung-schliessen-button x-knopf/);
});

test("eine offene Rueckfrage laesst sich ueber den grossen Knopf abschicken", () => {
  // Hotfix 23.12.2026: Der grosse Knopf hing am gesperrten Knopf der
  // Erstantwort bzw. hielt die Karte nach dem Neuladen fuer erledigt.
  const quelle = lies("src/features/quiz-einzelansicht.js");
  const teil = quelle.slice(quelle.indexOf("const ergaenzungsKnopf"), quelle.indexOf("function naechsteOffene"));
  const { absendeKnopf, brauchtAbgabe } = new Function(`${teil}; return { absendeKnopf, brauchtAbgabe };`)();
  const erst = { textContent: "Antwort abschicken", disabled: true, closest: () => null };
  const zweit = { textContent: "Antwort ergänzen", disabled: false, closest: () => null };
  const karte = ({ beantwortet, offen, knoepfe }) => ({
    classList: { contains: (k) => k === "beantwortet" && beantwortet },
    querySelector: (s) => {
      assert.equal(s, ".freitext-ergaenzung:not(.abgeschlossen) .absenden-button");
      return offen ? zweit : null;
    },
    querySelectorAll: () => knoepfe,
  });
  const frisch = karte({ beantwortet: false, offen: true, knoepfe: [erst, zweit] });
  const neuGeladen = karte({ beantwortet: true, offen: true, knoepfe: [zweit] });
  for (const k of [frisch, neuGeladen]) {
    assert.equal(absendeKnopf(k), zweit);
    assert.equal(brauchtAbgabe(k), true);
  }
  assert.equal(brauchtAbgabe(karte({ beantwortet: true, offen: false, knoepfe: [erst] })), false);
  // Die Klassennamen muessen zu dem passen, was das Freitextmodul baut.
  const freitext = lies("src/features/freetext-answers.js");
  assert.match(freitext, /wrap\.className = "freitext-ergaenzung"/);
  assert.match(freitext, /wrap\.classList\.add\("abgeschlossen"\)/);
  assert.match(quelle, /\/ergänz\/i\.test/);
});
