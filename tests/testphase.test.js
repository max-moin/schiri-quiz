import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { erzeugeSzene, bewerte, karte, REGELSTAND } from "../src/website/stellungsspiel-logik.js";
import { nachAntwort, neueMessung, messwert, richtungAusTipp, neueAufgabe, ligaFuer, DURCHGAENGE } from "../src/website/blickfeld.js";

const lies = (pfad) => readFileSync(new URL("../" + pfad, import.meta.url), "utf8");

// ---------- Stellungsspiel ----------

test("Max' Prüfszenen behalten ihre gute Fläche (Rückmeldung vom 20.12.)", () => {
  // 400725 Eckstoß: eingerückt an der Strafraumecke, nicht an der Torlinie.
  const ecke = karte(erzeugeSzene(400725), 1).best;
  assert.ok(ecke.punkte >= 85);
  assert.ok(ecke.p[0] >= 80 && ecke.p[0] <= 93, "Eckstoß: bester Punkt zu weit weg vom Strafraum");
  // 400738: nie an der Seitenlinie (Zone 1 nur in kritischen Lagen).
  const s = erzeugeSzene(400738), best = karte(s, 1).best;
  assert.ok(best.p[1] > 9 && best.p[1] < 59, "Stellung klebt an der Seitenlinie");
  // Ein Punkt direkt an der Seitenlinie ist schlechter als der beste.
  assert.ok(bewerte(s, [best.p[0], 1]).punkte < best.punkte);
});

test("dieselbe Szenennummer ergibt immer dieselbe Szene", () => {
  assert.deepEqual(erzeugeSzene(123456), erzeugeSzene(123456));
});

test("fast jede Szene hat eine Stelle, die alle Regeln erfüllt", () => {
  let ohne = 0;
  for (let i = 0; i < 300; i++) if (karte(erzeugeSzene(500000 + i * 7), 2).best.punkte < 85) ohne += 1;
  // Am 21.12. waren es 1,7 % von 6000. Hier mit grobem Raster etwas Spielraum.
  assert.ok(ohne <= 15, `${ohne} von 300 Szenen ohne gute Stelle`);
});

test("Rückmeldungen tragen den Regelstand mit", () => {
  assert.match(REGELSTAND, /^\d{4}-\d{2}-\d{2}$/);
  const seite = lies("src/website/testphase-seite.js");
  assert.match(seite, /p_regelstand: REGELSTAND/);
  assert.match(seite, /schiri_stellung_rueckmelden/);
});

// ---------- Blickfeld ----------

test("Treppe: zwei richtig machen kürzer, ein Fehler länger", () => {
  let m = neueMessung();
  m = nachAntwort(m, true);
  assert.equal(m.ms, 250);
  m = nachAntwort(m, true);
  assert.equal(m.ms, 195);
  m = nachAntwort(m, false);
  assert.equal(m.ms, 254);
  assert.deepEqual(m.wenden, [195]);
});

test("eine simulierte Person mit 120 ms Schwelle landet in der Nähe", () => {
  let zufall = 7;
  const rnd = () => { zufall = (zufall * 16807) % 2147483647; return zufall / 2147483647; };
  const werte = [];
  for (let lauf = 0; lauf < 40; lauf++) {
    let m = neueMessung();
    while (m.nr < DURCHGAENGE) {
      const p = .5 + .5 / (1 + Math.exp(-(m.ms - 120) / 18));
      m = nachAntwort(m, rnd() < p);
    }
    werte.push(messwert(m));
  }
  const mitte = werte.sort((a, b) => a - b)[20];
  assert.ok(mitte > 90 && mitte < 170, `Median ${mitte} ms`);
});

test("Richtungstipp trifft die acht Stellen, die Mitte zählt nicht", () => {
  assert.equal(richtungAusTipp(0, -30), 0);
  assert.equal(richtungAusTipp(30, 0), 2);
  assert.equal(richtungAusTipp(0, 30), 4);
  assert.equal(richtungAusTipp(-30, 0), 6);
  assert.equal(richtungAusTipp(-20, -20), 7);
  assert.equal(richtungAusTipp(2, 2), null);
});

test("Teil 3 hat Störer, aber keiner liegt auf dem Ball", () => {
  const a = neueAufgabe(3);
  assert.ok(a.stoerer.length > 30);
  assert.ok(neueAufgabe(1).ort === undefined);
  assert.equal(ligaFuer(20, 2), "WM-Finale");
  assert.equal(ligaFuer(900, 3), "Kreisklasse");
});

// ---------- Seite ----------

test("Testseite ist versteckt und nur mit Anmeldung nutzbar", () => {
  const html = lies("testphase.html");
  assert.match(html, /<meta name="robots" content="noindex"/);
  assert.match(html, /id="tp-zugang"[^>]*hidden/);
  assert.match(html, /id="tp-inhalt" hidden/);
  for (const seite of ["index.html", "modus.html", "seite.js"]) {
    assert.doesNotMatch(lies(seite), /testphase\.html/, `${seite} verlinkt die Testseite`);
  }
});

test("die Datenbank speichert nur über Funktionen mit PIN-Prüfung", () => {
  const sql = lies("supabase/migrations/20261221151332_testphase_trainingsspiele.sql");
  assert.match(sql, /create table private\.stellung_rueckmeldung/);
  assert.match(sql, /create table private\.blickfeld_ergebnis/);
  assert.equal(sql.match(/enable row level security/g).length, 2);
  assert.equal(sql.match(/schiri_pin_pruefen\(p_schiedsrichter_id, p_pin\)/g).length, 3);
  assert.equal(sql.match(/obmann_verein\(p_passwort\)/g).length, 2);
  assert.equal(sql.match(/set search_path = ''/g).length, 5);
});

// ---------- Obmann-Auswertung ----------

test("Obmann-Auswertung fasst Rückmeldungen und Blickfeld-Werte richtig zusammen", async () => {
  const { fasseStellungZusammen, fasseBlickfeldZusammen, alsCsv } = await import("../src/admin/testphase-auswertung.js");
  const s = fasseStellungZusammen([
    { art: "Eckstoß", urteil: "passt", kommentar: "", person: "A" },
    { art: "Eckstoß", urteil: "passt_nicht", kommentar: "zu weit drin", person: "B" },
    { art: "Konter", urteil: "passt", kommentar: "gut", person: "A" },
  ]);
  assert.equal(s.gesamt, 3);
  assert.equal(s.passtNicht, 1);
  assert.equal(s.personen, 2);
  assert.deepEqual(s.arten[0], { art: "Eckstoß", gesamt: 2, passtNicht: 1 });
  assert.equal(s.widerspruch.length, 2, "Widerspruch und Kommentare werden gezeigt");

  const werte = [300, 280, 260, 200, 180, 160].map((w) => ({ person: "A", teil: 3, wert_ms: w }));
  const [g] = fasseBlickfeldZusammen([...werte, { person: "B", teil: 1, wert_ms: 90 }]);
  assert.deepEqual(g, { person: "A", teil: 3, anzahl: 6, anfang: 280, jetzt: 180 });
  assert.equal(fasseBlickfeldZusammen([{ person: "B", teil: 1, wert_ms: 90 }])[0].jetzt, null);

  const csv = alsCsv([{ a: 'Satz; mit "Zitat"', b: 1 }], ["a", "b"]);
  assert.equal(csv, '\ufeffa;b\n"Satz; mit ""Zitat""";1');
});

test("die Auswertung hängt im Obmann-Bereich und fragt das Passwort ab", () => {
  const html = lies("obmann.html");
  assert.match(html, /data-bereich-knopf="testphase"/);
  assert.match(html, /data-admin-bereich="testphase"/);
  const js = lies("src/admin/testphase-auswertung.js");
  assert.match(js, /erstellePasswortSchloss/);
  assert.match(js, /esc\(z\.kommentar\)/, "Kommentare der Schiris werden nicht maskiert");
});
