// Die seitenweite Anmeldung (29.08.2026).
//
// Diese Tests halten die Entscheidungen fest, die beim Rausloesen des
// Logins aus der Quizseite getroffen wurden. Sie pruefen bewusst Dinge,
// die man beim Weiterbauen leicht versehentlich kippt und die dann still
// kaputtgehen - nicht laut, sondern erst beim naechsten Nutzer.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const lies = (pfad) => readFileSync(new URL("../" + pfad, import.meta.url), "utf8");

/* Kommentare wegwerfen, bevor auf Verbotenes geprueft wird.
   Beim ersten Lauf am 29.08.2026 schlugen zwei Pruefungen an - und zwar
   auf die ERKLAERUNGEN, warum es type="password" und localStorage hier
   gerade NICHT gibt. Man haette den Code kaputtmachen und den Kommentar
   stehen lassen koennen, und die Tests waeren gruen geblieben. Genau der
   Fehler, der in diesem Projekt schon einmal in api-sicherheit.test.js
   steckte.
   Zeichenketten bleiben unangetastet: "https://..." darf nicht als
   Zeilenkommentar verschwinden. */
const ohneKommentare = (quelltext) =>
  quelltext
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .split("\n")
    .map((zeile) => {
      let inZeichenkette = null;
      for (let i = 0; i < zeile.length; i += 1) {
        const z = zeile[i];
        if (inZeichenkette) {
          if (z === "\\") i += 1;
          else if (z === inZeichenkette) inZeichenkette = null;
        } else if (z === '"' || z === "'" || z === "`") {
          inZeichenkette = z;
        } else if (z === "/" && zeile[i + 1] === "/") {
          return zeile.slice(0, i);
        }
      }
      return zeile;
    })
    .join("\n");

const VEREINSSEITEN = [
  "index.html",
  "regeluebersicht.html",
  "informationen.html",
  "spesenrechner.html",
  "vorlagen.html",
  "schiri-werden.html",
  "mitreden.html",
  "einstellungen.html",
  "mitteilungen.html",
];

const BAUSTEINE = ["src/core/anmeldung.js", "src/ui/masked-input.js", "src/ui/login-dialog.js"];

test("die Anmeldebausteine existieren", () => {
  for (const datei of BAUSTEINE) {
    assert.equal(existsSync(new URL("../" + datei, import.meta.url)), true, datei + " fehlt");
  }
});

test("jede Vereinsseite laedt die Anmeldung VOR seite.js", () => {
  // seite.js ist ein Modul und wird dadurch verzoegert ausgefuehrt, die
  // Bausteine sind klassische Skripte. Steht ein Baustein trotzdem
  // dahinter, faellt das nicht auf - die Anmeldung verschwindet dann
  // einfach lautlos aus dem Kopf.
  for (const seite of VEREINSSEITEN) {
    const html = lies(seite);
    const seiteJs = html.indexOf('src="seite.js"');
    assert.ok(seiteJs > -1, seite + " laedt seite.js nicht");
    for (const baustein of BAUSTEINE) {
      const stelle = html.indexOf(`src="${baustein}"`);
      assert.ok(stelle > -1, `${seite} laedt ${baustein} nicht`);
      assert.ok(stelle < seiteJs, `${seite}: ${baustein} steht hinter seite.js`);
    }
  }
});

test("die Anmeldung benutzt dieselben Sitzungsschluessel wie das Quiz", () => {
  // Der eigentliche Grund, warum eine Anmeldung auf der Vereinsseite auch
  // im Quiz gilt. Wird einer der beiden Namen geaendert, funktioniert
  // beides fuer sich weiter - nur die Uebernahme faellt still aus.
  const anmeldung = lies("src/core/anmeldung.js");
  const app = lies("app.js");

  for (const schluessel of ["schiriQuizSession", "schiriQuizVereinskennung"]) {
    assert.ok(anmeldung.includes(`"${schluessel}"`), `anmeldung.js kennt ${schluessel} nicht`);
    assert.ok(app.includes(`"${schluessel}"`), `app.js kennt ${schluessel} nicht`);
  }
});

test("Kennung und PIN sind keine echten Passwortfelder", () => {
  // Begruendung vom 10.08.2026 (siehe style.css): Safari und iOS blenden
  // bei jedem echten Passwortfeld ungefragt den "Starkes Passwort
  // verwenden"-Vorschlag ein und ignorieren autocomplete="off". Fuer eine
  // vierstellige PIN ist das nur verwirrend.
  const dialog = lies("src/ui/login-dialog.js");
  assert.doesNotMatch(ohneKommentare(dialog), /type="password"/);
  assert.match(dialog, /data-feld="kennung"[\s\S]{0,200}class="maskiert"/);
  assert.match(dialog, /data-feld="pin"[\s\S]{0,200}class="maskiert"/);
});

test("der Gastweg ist ein Knopf, kein Textlink", () => {
  // Max, 29.08.2026: "nicht so, dass es nur als Textklickfeld ist,
  // sondern wirklich als Button."
  const dialog = lies("src/ui/login-dialog.js");
  assert.match(dialog, /<button[^>]*data-gast>/);
  assert.doesNotMatch(dialog, /<a[^>]*data-gast/);
});

test("dauerhafte Anmeldung gibt es nur nach ausdrücklicher Gerätewahl", () => {
  const anmeldung = ohneKommentare(lies("src/core/anmeldung.js"));
  const dialog = lies("src/ui/login-dialog.js");
  const quiz = lies("quiz.html");
  assert.match(anmeldung, /sessionStorage/);
  assert.match(anmeldung, /localStorage/);
  assert.match(anmeldung, /30 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(anmeldung, /if \(geraetMerken\) merkeGeraet\(stand\)/);
  assert.match(anmeldung, /vergissGeraet\(\)/);
  assert.match(dialog, /data-feld="merken"/);
  assert.match(dialog, /nur auf deinem eigenen Gerät verwenden/);
  assert.match(quiz, /id="geraet-merken"/);
});

test("der Gast-Direkteinstieg bleibt ohne Anmeldefenster erreichbar", () => {
  // Geteilte "quiz.html#gast"-Links bleiben möglich, aber seit 18.10.
  // nicht mehr als verwechselbarer Quiz-Einstieg auf der Startseite.
  //
  // Seit dem 29.08.2026 fuehrt "Zum Quiz" auf training.html (die Auswahl
  // zwischen Wochenfragen und Entscheidungs-Modus); abgefangen wird
  // seither dieser Verweis. Am Gastweg aendert das nichts, und genau
  // das prueft dieser Test: er darf NICHT auf training.html umgebogen
  // werden, sonst faellt der Gasteinstieg still weg.
  const seiteJs = lies("seite.js");
  assert.doesNotMatch(ohneKommentare(seiteJs), /querySelectorAll\('a\[href="training\.html"\]'\)/);
  assert.ok(
    !seiteJs.includes('a[href^="quiz.html"]') && !seiteJs.includes('a[href^="training.html"]'),
    "seite.js faengt auch quiz.html#gast ab - der Gastweg waere damit zu"
  );
  assert.doesNotMatch(lies("index.html"), /href="quiz\.html#gast"/);
  // Vom allgemeinen "Zum Quiz"-Weg bekommt ein Gast die Wahl zwischen
  // Gastquiz und Duell. Der direkte Wochenquiz-Knopf auf der Startseite
  // dagegen führt zur Anmeldung, nicht in dieses Schnupperangebot.
  assert.doesNotMatch(seiteJs, /location\.href = "training\.html#ohne-anmeldung"/);
  const modus = lies("src/website/modus-seite.js");
  assert.match(modus, /Gästequiz ausprobieren/);
  assert.match(modus, /wochenKachel\(woche,angemeldet\)/);
  assert.match(modus, /dialog\.oeffne\([\s\S]*Wochenfragen/);
});

test("andere Bausteine koennen dasselbe Anmeldefenster benutzen", () => {
  // Die Termin-Anmeldung soll kein zweites Fenster bauen muessen.
  const seiteJs = lies("seite.js");
  assert.match(seiteJs, /globalThis\.SchiriSeitenAnmeldung\s*=/);
  assert.match(seiteJs, /loginDialog/);
});

// 16.12.2026: PIN-Sperre nach 10 Fehlversuchen (Migration
// 20261216205600). Falsche PIN = normale Dialogmeldung statt
// "Server antwortet mit 400"; Sperre = Text des Servers.
test("Anmeldung trennt falsche PIN von Sperre nach Fehlversuchen", () => {
  const anmeldung = lies("src/core/anmeldung.js");
  assert.match(anmeldung, /daten\.code === "P0001"/);
  assert.match(anmeldung, /fehler\.fachlich\) return null/);
  assert.match(anmeldung, /zu viele\/i\.test\(fehler\.fachlich\)/);
  assert.match(lies("src/ui/login-dialog.js"), /zu viele\/i\.test\(fehler\.message\)/);
  const migration = lies("supabase/migrations/20261216205600_pin_sperre_nach_fehlversuchen.sql");
  assert.match(migration, /count\(\*\) >= 10/);
  assert.match(migration, /interval '15 minutes'/);
  assert.doesNotMatch(migration, /password=[0-9a-f]{16,}/, "kein echtes Passwort im Repo");
});

test("falsche PIN liefert null, Sperre liefert die Servermeldung", async () => {
  const { default: vm } = await import("node:vm");
  const speicher = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
  const baue = (meldung) => {
    const context = {
      AbortController, setTimeout, clearTimeout,
      sessionStorage: speicher(), localStorage: speicher(), navigator: {},
      fetch: async () => ({ ok: false, status: 400,
        json: async () => ({ code: "P0001", message: meldung }) }),
    };
    context.window = context; context.globalThis = context;
    vm.runInNewContext(lies("src/core/anmeldung.js"), context);
    return context.SchiriAnmeldung.erstelleAnmeldung({ adresse: "https://db.example", oeffentlicherSchluessel: "pub" });
  };
  assert.equal(await baue("Name oder PIN stimmt nicht").meldeAn({ kennung: "k", name: "n", pin: "0000" }), null);
  await assert.rejects(baue("Zu viele falsche PINs. Bitte später erneut versuchen oder den Obmann fragen.")
    .meldeAn({ kennung: "k", name: "n", pin: "0000" }), /Zu viele falsche PINs/);
});
