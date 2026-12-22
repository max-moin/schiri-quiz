// Die Terminseite der Vereinsseite (29.08.2026).
//
// Haelt die Entscheidungen fest, die beim Bauen getroffen wurden - und
// vor allem die Trennlinie, die man beim Weiterbauen leicht versehentlich
// verschiebt: was OHNE Anmeldung sichtbar ist und was nicht.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { leseRpcAntwort, terminAlsKalenderdatei } from "../src/website/termine.js";

const lies = (pfad) => readFileSync(new URL("../" + pfad, import.meta.url), "utf8");

/* Kommentare wegwerfen, bevor auf Verbotenes geprueft wird - sonst
   schlagen die Pruefungen auf die Erklaerungen an, warum es etwas hier
   gerade NICHT gibt. Dieselbe Falle wie in api-sicherheit.test.js. */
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

const SEITEN = [
  "index.html", "termine.html", "regeluebersicht.html", "informationen.html",
  "spesenrechner.html", "vorlagen.html", "schiri-werden.html", "mitreden.html",
];

test("die Terminseite und ihre Bausteine existieren", () => {
  for (const datei of ["termine.html", "src/website/termine.js", "src/website/termine-seite.js"]) {
    assert.equal(existsSync(new URL("../" + datei, import.meta.url)), true, datei + " fehlt");
  }
});

test("jede Vereinsseite verlinkt die Termine in der Navigation", () => {
  // Max' Entscheidung vom 29.08.2026: eigener Punkt oben UND weiterhin
  // der Abschnitt ganz unten auf der Startseite.
  for (const seite of SEITEN) {
    const html = lies(seite);
    const nav = html.slice(html.indexOf('id="haupt-nav"'), html.indexOf("</nav>"));
    assert.match(nav, /href="termine\.html"/, seite + " verlinkt die Termine nicht");
  }
});

test("die Startseite behält ihren Terminabschnitt und führt zur vollen Liste", () => {
  const html = lies("index.html");
  assert.match(html, /id="termineAbschnitt"/);
  assert.match(html, /class="termine-alle" href="termine\.html"/);
  // Die Zeilen sind seit dem 29.08.2026 anklickbar - dafuer braucht es die
  // ID, die v90 mitliefert.
  assert.match(html, /termine\.html\?termin=/);
});

test("die Terminseite lädt die Anmeldung vor ihrem eigenen Skript", () => {
  // Ohne diese Reihenfolge steht globalThis.SchiriSeitenAnmeldung noch
  // nicht bereit und die Seite faellt still in die oeffentliche Sicht
  // zurueck - ein Angemeldeter saehe dann keine Antwortknoepfe.
  const html = lies("termine.html");
  const anmeldung = html.indexOf('src="src/core/anmeldung.js"');
  const seiteJs = html.indexOf('src="seite.js"');
  const terminSkript = html.indexOf('src="src/website/termine-seite.js"');
  assert.ok(anmeldung > -1 && seiteJs > -1 && terminSkript > -1);
  assert.ok(anmeldung < seiteJs, "anmeldung.js steht hinter seite.js");
  assert.ok(seiteJs < terminSkript, "termine-seite.js steht vor seite.js");
});

test("die Einzelansicht benutzt den einen Zurueckweg zur Terminliste", () => {
  const js = ohneKommentare(lies("src/website/termine-seite.js"));
  assert.match(js, /link\.href = "termine\.html"/);
  assert.match(js, /ziel\.textContent = "Alle Termine"/);
  assert.doesNotMatch(js, /class="zurueck-link"/);
});

test("ohne Anmeldung wird nur die öffentliche Abfrage benutzt", () => {
  // Die Datenschutz-Auflage aus dem Backlog: auf der oeffentlichen Seite
  // stehen keine vereinsinternen Termine. Das haengt daran, dass der
  // nicht angemeldete Weg ausschliesslich ueber oeffentliche_termine_alle
  // laeuft - die filtert auf "oeffentlich".
  const js = ohneKommentare(lies("src/website/termine-seite.js"));
  assert.match(js, /alleOeffentlich\(VEREIN\.seitenschluessel\)/);
  assert.match(js, /ich \? zugriff\.alleFuerMitglied\(ich, VEREIN\.seitenschluessel\)/);

  // Und: die Mitgliederabfrage darf nur mit einer Person aufgerufen werden.
  const zugriff = ohneKommentare(lies("src/website/termine.js"));
  assert.match(zugriff, /p_schiedsrichter_id: person\.id, p_pin: person\.pin/);
});

test("Namen der Zusagen erscheinen nur für den eigenen Verein", () => {
  // Max' Entscheidung: Zusagen mit Namen fuer die anderen Schiedsrichter,
  // Absagegruende nur fuer ihn. Fuer Besucher der oeffentlichen Seite sind
  // die Namen der Vereinsmitglieder nichts.
  const js = ohneKommentare(lies("src/website/termine-seite.js"));
  assert.match(js, /const teilnehmer = darfInterneDatenSehen && zusagen\.length/);
  assert.match(js, /if \(ich && termin\.mitgliedSicht && termin\.eigenerVerein/);
});

test("reine Informationstermine zeigen weder Antwortstatus noch Antwortbedienung", () => {
  const seite = ohneKommentare(lies("src/website/termine-seite.js"));
  const karten = ohneKommentare(lies("src/website/termine.js"));
  assert.match(seite, /const brauchtAntwort = !gestrichen && termin\.rueckmeldung_erforderlich === true/);
  assert.match(seite, /Dieser Termin dient nur zur Information/);
  assert.match(seite, /brauchtAntwort && termin\.rueckmeldung_bis/);
  assert.match(karten, /if \(!gestrichen && termin\.rueckmeldung_erforderlich === true\)[\s\S]*Noch keine Rückmeldung/);
  assert.doesNotMatch(seite, /rueckmeldung_erforderlich !== false/);
  assert.doesNotMatch(karten, /rueckmeldung_erforderlich !== false/);
});

test("die Oberfläche fängt eine Absage ohne Grund selbst ab", () => {
  // Die Datenbank lehnt sie ohnehin ab (v90). Die Oberflaeche soll aber
  // vorher fragen, statt einen Serverfehler anzuzeigen.
  const js = ohneKommentare(lies("src/website/termine-seite.js"));
  assert.match(js, /if \(!gewaehlterGrund\)/);
  assert.match(js, /Bitte wähle noch einen Grund aus/);
});

test("Terminantworten werden bestätigt und während des Sendens gesperrt", () => {
  const js = ohneKommentare(lies("src/website/termine-seite.js"));
  assert.match(js, /function bestaetigeTerminantwort/);
  assert.match(js, /verbindlich zu/);
  assert.match(js, /titel: "Absage bestätigen"/);
  assert.match(js, /if \(sendet\) return false/);
  assert.match(js, /knoepfe\.forEach\(\(k\) => \{ k\.disabled = true; \}\)/);
});

test("der Terminvorschlag lässt sich auf dem Handy sicher schließen und nur vertikal bewegen", () => {
  const js = ohneKommentare(lies("src/website/termine-seite.js"));
  const css = lies("stil/termine.css").replace(/\/\*[\s\S]*?\*\//g, " ");
  assert.match(js, /type="button" class="dialog-schliessen x-knopf"/,
    "das X ist wieder ein impliziter Formular-Submitter");
  assert.match(js, /dialog\.close\("abbrechen"\)/,
    "das X besitzt keinen ausdrücklichen Schließweg");
  assert.match(css, /\.termin-dialog\{[^}]*overflow-x:hidden[^}]*overflow-y:auto[^}]*touch-action:pan-y/s,
    "der Terminvorschlag kann wieder horizontal verschoben werden");
});

test("eine erfolgreiche Terminrückmeldung darf einen leeren RPC-Körper liefern", async () => {
  const antwort = { text: async () => "" };
  assert.deepEqual(await leseRpcAntwort(antwort), []);
});

test("lesende Termin-RPCs werden weiterhin als Liste ausgewertet", async () => {
  const antwort = { text: async () => '[{"id":"termin-1"}]' };
  assert.deepEqual(await leseRpcAntwort(antwort), [{ id: "termin-1" }]);
});

test("die sechs Absagegründe stimmen mit der Datenbank überein", () => {
  // Ein Grund, den die Oberflaeche anbietet und die Datenbank nicht
  // kennt, scheitert erst beim Abschicken - beim Nutzer, nicht beim Bauen.
  const js = lies("src/website/termine.js");
  const sql = lies("supabase/migrations/20260829150000_v90_termine_mit_rueckmeldungen.sql");

  // Nur die GRUENDE-Liste lesen, nicht irgendein Paar-Array in der Datei.
  // Beim Ergaenzen der Terminfindung am 29.08.2026 hat dieser Test sonst
  // die neue STIMMEN-Liste mitgezaehlt und ist zu Recht rot geworden.
  const gruendeBlock = js.match(/export const GRUENDE = \[([\s\S]*?)\];/);
  assert.ok(gruendeBlock, "GRUENDE-Liste nicht gefunden");
  const ausJs = [...gruendeBlock[1].matchAll(/\["([a-z_]+)",/g)].map((t) => t[1]);

  const zeile = sql.match(/grund in\s*\n?\s*\('([^)]+)\)/);
  assert.ok(zeile, "Gruendeliste in der Migration nicht gefunden");
  const ausSql = zeile[1].split(",").map((t) => t.trim().replace(/'/g, ""));

  assert.deepEqual(ausJs.sort(), ausSql.sort());
});

test("kein Kalenderraster, aber ein einzelner Termin kann übernommen werden", () => {
  // Max am 29.08.2026: "Kalender finde ich sehr unnuetzig dafuer. Wir
  // haben zu wenig Termine, die da drinstehen." Steht hier, damit es
  // nicht in einem halben Jahr jemand gut gemeint nachruestet.
  const js = ohneKommentare(lies("src/website/termine-seite.js"));
  assert.doesNotMatch(js, /kalenderraster/i);
  assert.match(js, /nachMonatenGruppiert/);
  assert.match(js, /data-kalender/);
});

test("Kalenderdatei enthält Zeit, Ort und eine sichere Textkodierung", () => {
  const ics = terminAlsKalenderdatei({
    id: "termin-1", titel: "Treff, intern", datum: "2026-09-14",
    beginn_zeit: "18:00:00", ende_zeit: "19:30:00",
    ort: "Vereinsheim; Dresden", beschreibung: "Punkt 1\nPunkt 2",
  }, { jetzt: new Date("2026-09-13T12:00:00.000Z"), seitenAdresse: "https://example.test/termine.html?termin=1" });
  assert.match(ics, /DTSTART;TZID=Europe\/Berlin:20260914T180000/);
  assert.match(ics, /DTEND;TZID=Europe\/Berlin:20260914T193000/);
  assert.match(ics, /SUMMARY:Treff\\, intern/);
  assert.match(ics, /LOCATION:Vereinsheim\\; Dresden/);
  assert.match(ics, /DESCRIPTION:Punkt 1\\nPunkt 2/);
});

/* ---------- Terminfindung (v91) ---------- */

test("Terminsuchen sind immer intern", () => {
  // Es gibt bewusst keine Fassung ohne PIN: Vorschlaege gehoeren nie auf
  // die oeffentliche Seite. Wer nicht angemeldet ist, sieht sie gar nicht.
  const sql = lies("supabase/migrations/20260829173000_v91_terminfindung.sql");
  assert.doesNotMatch(sql, /oeffentliche?_terminfindung/);
  for (const tabelle of ["terminfindungen", "terminfindung_vorschlaege", "terminfindung_stimmen"]) {
    assert.match(sql, new RegExp(`alter table public\\.${tabelle}\\s+enable row level security`),
      tabelle + " hat kein RLS");
  }

  const js = ohneKommentare(lies("src/website/termine-seite.js"));
  assert.match(js, /if \(person\(\) && !gewaehlteId\)/,
    "Terminsuchen werden auch ohne Anmeldung geladen");
});

test("eine Abstimmung braucht mindestens zwei Vorschläge", () => {
  // Mit einem Vorschlag ist es keine Abstimmung, sondern ein Termin -
  // dafuer gibt es v90.
  const sql = lies("supabase/migrations/20260829173000_v91_terminfindung.sql");
  assert.match(sql, /if v_anzahl < 2 then/);
  assert.match(sql, /Mindestens zwei Vorschlaege noetig/);
});

test("die drei Antworten stimmen zwischen Oberfläche und Datenbank überein", () => {
  const js = lies("src/website/termine.js");
  const sql = lies("supabase/migrations/20260829173000_v91_terminfindung.sql");

  const treffer = js.match(/export const STIMMEN = \[([\s\S]*?)\];/);
  assert.ok(treffer, "STIMMEN-Liste nicht gefunden");
  const ausJs = [...treffer[1].matchAll(/\["([a-z]+)",/g)].map((t) => t[1]);

  const zeile = sql.match(/check \(antwort in \(([^)]+)\)\)/);
  assert.ok(zeile, "Antwortpruefung in der Migration nicht gefunden");
  const ausSql = zeile[1].split(",").map((t) => t.trim().replace(/'/g, ""));

  assert.deepEqual(ausJs.sort(), ausSql.sort());
});

test("aus der Entscheidung entsteht ein echter Termin", () => {
  // Kein zweiter Ablauf neben den Terminen: das Ergebnis landet in
  // "termine" und durchlaeuft danach Freigabe, Zu-/Absage und alles
  // Weitere wie jeder andere Termin auch.
  const sql = lies("supabase/migrations/20260829173000_v91_terminfindung.sql");
  const anfang = sql.indexOf("function public.obmann_terminfindung_entscheiden");
  const block = sql.slice(anfang, sql.indexOf("$function$;", anfang));

  assert.match(block, /insert into termine/);
  assert.match(block, /status = 'entschieden'/);
  // Ja-Stimmen werden zu Zusagen, "vielleicht" ausdruecklich nicht -
  // das waere eine Behauptung, die niemand aufgestellt hat.
  assert.match(block, /insert into termin_rueckmeldungen/);
  assert.match(block, /st\.antwort = 'ja'/);
  assert.doesNotMatch(block, /st\.antwort = 'vielleicht'/);
});
