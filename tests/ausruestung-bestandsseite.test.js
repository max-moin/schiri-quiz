import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// ============================================================
//  Die Bestandsseite als Kleiderschrank (08.09.2026)
// ============================================================
//  Max: "Man sieht ja eigentlich nur seinen Bestand ... so wie ein
//  Kleiderschrank ... Dass man da diesen Eintrag, den man da hinzufuegen
//  kann, erst mit einem Plus anlegen muss." Und zum Kontomenue: "Wenn man
//  auf diesen Konto-Button klickt, wird da nicht so viel aufgelistet."
//
//  Diese Zusagen haelt die Datei hier fest. Statische Quelltextpruefungen
//  wie im Rest des Projekts: es gibt keinen Browser im Test, aber genau
//  diese Kennungen und Woerter sind das, was die Umgestaltung ausmacht.
// ============================================================

const lies = (pfad) => readFileSync(new URL("../" + pfad, import.meta.url), "utf8");
const ohneJsKommentare = (text) =>
  text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const html = lies("ausruestung.html");
const seite = lies("src/website/ausruestung-seite.js");
const stil = lies("stil/ausruestung.css");
const katalog = lies("src/features/profile-requests.js");
const seiteJs = lies("seite.js");

test("beim Oeffnen steht nur der Bestand da - das Formular kommt auf Wunsch", () => {
  assert.match(html, /<form id="bestand-formular"[^>]*hidden/,
    "Das Formular muss im Ausgangszustand verborgen sein.");
  assert.match(html, /id="bestand-hinzufuegen"/,
    "Ohne Hinzufuegen-Knopf kaeme man nie an das verborgene Formular.");
  assert.ok(html.includes("Eintrag hinzufügen"),
    "Hausregel: Woerter statt blosser Symbole - das Plus braucht sein Wort.");
  assert.match(seite, /zeigeFormular\(/,
    "Das Formular wird beim Hinzufuegen und beim Antippen eines Stuecks eingeblendet.");
  // Inline, kein Pop-up: das Formular steht in der Seite und wird nicht
  // als Fenster darueber gelegt.
  assert.doesNotMatch(seite, /overlay/i,
    "Das Bestandsformular soll inline erscheinen, nicht als Pop-up.");
  const oeffnen = seite.slice(seite.indexOf("function oeffneNeuenEintrag"), seite.indexOf("function oeffneEintrag"));
  assert.doesNotMatch(oeffnen, /bestand-kategorie"\)\.focus/,
    "Das Kategorienfeld darf auf iOS nicht beim Öffnen automatisch aufklappen.");
});

test("Bestand und Anfrage teilen sich den nach Bereichen geordneten Katalog", () => {
  for (const schluessel of ["trikot", "hose", "stutzen", "schuhe", "spielnotizkarten", "spesenquittungen", "pfeife", "funkfahnen", "schiedsrichterfahnen", "sporttasche", "sonstiges"]) {
    assert.match(katalog, new RegExp('schluessel: "' + schluessel + '"'),
      "Kategorie fehlt im Schrank: " + schluessel);
  }
  assert.match(seite, /AUS\.KATEGORIEN/);
  assert.match(seite, /\["Bekleidung", "Equipment"\]/);
  assert.match(seite, /bestand-gruppe-symbol/,
    "Jede Gruppe traegt ein Symbol - aber immer neben dem Wort.");
  assert.match(seite, /bestand-gruppe-zahl/, "Die Stueckzahl der Gruppe fehlt.");
  // Der Zustand muss auf einen Blick lesbar sein.
  for (const zustand of ["einsatzbereit", "ersatz", "verschlissen", "fehlt"]) {
    assert.match(stil, new RegExp("zustand-" + zustand),
      "Der Zustand " + zustand + " hebt sich nicht ab.");
  }
});

test("ein leerer Schrank laedt zum Eintragen ein statt leer zu bleiben", () => {
  assert.match(seite, /function leerHtml\(/);
  assert.match(seite, /id="bestand-leer-hinzufuegen"/,
    "Im leeren Zustand fehlt der Plus-Knopf.");
  assert.match(stil, /\.bestand-leer\b/, "Der leere Zustand hat keine Gestaltung.");
});

test("die Ausruestungsanfragen stehen auf derselben Seite", () => {
  assert.ok(html.includes("Meine Ausrüstungsanfragen"));
  assert.match(html, /id="bestand-anfragen"/);
  assert.match(html, /id="bestand-anfrage-stellen"/);
  assert.ok(html.includes("Ausrüstung anfragen"),
    "Der Knopf zum Anfragen fehlt auf der Bestandsseite.");
  assert.match(seite, /schiri_anfragen_liste/,
    "Die Anfragen werden nicht wirklich geladen.");
});

test("die Anfrage-Maske wird benutzt und nicht nachgebaut", () => {
  assert.match(seite, /oeffneAusruestungsAnfrage\(\)/,
    "Die Bestandsseite muss die vorhandene Maske aufrufen.");
  assert.match(seite, /SchiriSeitenProfil/,
    "Der Weg zur vorhandenen Maske fuehrt ueber seite.js.");
  assert.match(ohneJsKommentare(seiteJs), /SchiriSeitenProfil = Object\.freeze/,
    "seite.js stellt das Profil-Modul nicht bereit.");
  assert.doesNotMatch(seite, /schiri_anfrage_erstellen|schiri_anfrage_rechnung_hochladen/,
    "Das Anfrage-Formular samt Rechnungs-Upload darf nicht nachgebaut werden.");
});

test("ein vorhandenes Stück kann direkt als Ersatz angefragt werden", () => {
  assert.match(seite, /data-bestand-nachbestellen=/);
  assert.match(seite, /oeffneAusruestungsAnfrage\(\{/);
  assert.match(seite, /Ersatz für/);
  assert.match(html, /So läuft eine Anfrage ab/);
  assert.match(html, /Originalbeleg/);
});

test("die Seite hat eine eigene Gestaltung und borgt sich nichts mehr", () => {
  assert.match(html, /href="stil\/ausruestung\.css"/);
  assert.doesNotMatch(html, /href="stil\/frage-vorschlagen\.css"/,
    "Die Bestandsseite leiht sich wieder die Klassen der Vorschlagsseite.");
  assert.doesNotMatch(html, /vorschlag-/,
    "Es stehen wieder Klassen der Vorschlagsseite im Markup.");
  assert.match(html, /href="stil\/profil\.css"/,
    "Ohne profil.css saehen die Anfrage-Fenster nackt aus.");
  // Farben nur aus den Tokens von stil/basis.css. Weiss auf dunklem Grund
  // ist die einzige Ausnahme - so haelt es auch stil/melden.css.
  const hexwerte = [...stil.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((t) => t[0]);
  assert.deepEqual([...new Set(hexwerte)].filter((h) => h !== "#fff"), [],
    "stil/ausruestung.css erfindet eigene Farben statt der Tokens aus basis.css");
  assert.match(stil, /min-height: 44px/,
    "Die Trefferflaechen von 44 px fehlen.");
});

test("der Loeschweg mit zweistufiger Rueckfrage bleibt erhalten", () => {
  assert.match(html, /id="bestand-loeschen"[^>]*hidden/);
  assert.doesNotMatch(seite, /\b(confirm|alert|prompt)\s*\(/,
    "Hausregel: keine Browserdialoge - der Knopf fragt selbst nach.");
  assert.match(seite, /dataset\.sicher !== "ja"/);
});

test("das Formular zeigt nur Angaben, die zum Gegenstand passen", () => {
  assert.match(katalog, /schluessel: "trikot"[^\n]+aermel: true/);
  assert.doesNotMatch(katalog, /schluessel: "hose"[^\n]+aermel: true/);
  assert.match(katalog, /schluessel: "spielnotizkarten"[^\n]+verbrauch: true/);
  assert.match(seite, /bestand-aermel-bereich/);
  assert.match(seite, /kategorie\.aermel/);
  assert.match(seite, /kategorie\.verbrauch/);
  assert.match(html, /Speichern &amp; weiteres hinzufügen/);
  assert.match(katalog, /schluessel: "hose"[^\n]+wort: "Hose"/);
  assert.doesNotMatch(html, /<option value="fehlt">/,
    "Fehlende Ausrüstung wird angefragt und nicht als Bestandsstück angelegt.");
  assert.match(html, /<option value="ersatz">Stark gebraucht<\/option>/);
});

test("neue Bestandsstücke erfassen ehrlich, wer sie bezahlt hat", () => {
  const migration = lies("supabase/migrations/20260921102209_bestandsfinanzierung.sql");
  assert.match(html, /id="bestand-finanzierung"/);
  assert.match(html, /Selbst gekauft/);
  assert.match(html, /Vom Verein bezahlt/);
  assert.match(html, /Weiß ich nicht mehr/);
  assert.match(seite, /schiri_ausruestungsbestand_speichern_v2/);
  assert.match(seite, /Bitte gib an, ob du das Stück selbst gekauft hast/);
  assert.match(seite, /finanzierung-/);
  assert.match(migration, /add column if not exists finanzierung/);
  assert.match(migration, /default 'unbekannt'/,
    "Altdaten dürfen nicht nachträglich als selbst oder verein-finanziert erfunden werden.");
  assert.match(migration, /create or replace function public\.schiri_ausruestungsbestand_speichern_v2/);
  assert.match(migration, /'finanzierung', x\.finanzierung/,
    "Toms Bestandsansicht bekommt die Finanzierungsangabe nicht.");
  assert.match(migration, /'finanzierung', b\.finanzierung/,
    "Die Personenansicht der Dashboard-App bekommt die Finanzierungsangabe nicht.");
});

test("Farbe ist eine sichtbare Auswahl und bleibt trotzdem zugänglich beschriftet", () => {
  assert.match(katalog, /const FARBEN/);
  for (const farbe of ["Schwarz", "Weiß", "Gelb", "Rot", "Grün", "Blau"]) {
    assert.ok(katalog.includes(`wert: "${farbe}"`));
  }
  assert.match(html, /id="bestand-farbwahl"/);
  assert.match(seite, /bestand-farbplakette/);
});

test("v134 erlaubt denselben Katalog fuer Bestand und Anfrage", () => {
  const migration = lies("supabase/migrations/20260910143000_v134_ausruestungskatalog.sql");
  for (const kategorie of ["spielnotizkarten", "spesenquittungen", "pfeife", "headset", "funkfahnen", "schiedsrichterfahnen", "sporttasche"]) {
    assert.ok(migration.includes(`'${kategorie}'`));
  }
  assert.match(migration, /p_kategorie <> 'trikot'/,
    "Auch der Server muss Aermellaengen bei Hosen und Equipment ablehnen.");
});

test("das Kontomenue bietet Einstellungen statt direktem Daten-Link", () => {
  const ohne = ohneJsKommentare(seiteJs);
  const punkte = [...ohne.matchAll(/\{ text: "([^"]+)"/g)].map((t) => t[1]);
  assert.deepEqual(punkte, ["Einstellungen", "Meine Quizstatistik", "Meine Sammlung", "Mein Ausrüstungsbestand", "Meine Anliegen"]);
  assert.match(ohne, /punkt: true/,
    "Der blaue Neuigkeiten-Punkt ist verschwunden.");
  assert.match(ohne, /window\.location\.href = "meine-anliegen\.html"/,
    '"Meine Anliegen" oeffnet die eigene Seite statt eines kleinen Pop-ups.');
});

test('"Zum Quiz" wird im Kontomenue nicht doppelt angeboten', () => {
  const konto = ohneJsKommentare(lies("src/ui/konto-bereich.js"));
  assert.doesNotMatch(konto, /href="training\.html"/,
    "Der Quiz-Knopf steht bereits direkt neben dem Kontoknopf.");
});
