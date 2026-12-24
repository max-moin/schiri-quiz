import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { erzeugeSzene, bewerte, karte, REGELSTAND } from "../src/website/stellungsspiel-logik.js";
import { nachAntwort, neueMessung, messwert, richtungAusTipp, ortAusTipp, ortNummer, neueAufgabe, ligaFuer, KARTEN, DURCHGAENGE, punkt } from "../src/website/blickfeld.js";

const lies = (pfad) => readFileSync(new URL("../" + pfad, import.meta.url), "utf8");

// ---------- Stellungsspiel ----------

test("Eckstoß und laufendes Spiel behalten ihre gute Fläche (Rückmeldung vom 20.12.)", () => {
  // Die Szenennummern von damals zeigen seit dem neuen Generator (22.12.) andere
  // Szenen; geprüft wird deshalb der Grundsatz an den nächsten passenden Szenen.
  const suche = (art, ab) => { for (let n = ab; ; n++) { const s = erzeugeSzene(n); if (s.art === art) return s; } };
  // Eckstoß: eingerückt an der Strafraumecke, nicht an der Torlinie.
  const ecke = karte(suche("Eckstoß", 400725), 1).best;
  assert.ok(ecke.punkte >= 85);
  assert.ok(ecke.p[0] >= 80 && ecke.p[0] <= 93, "Eckstoß: bester Punkt zu weit weg vom Strafraum");
  // Laufendes Spiel: nie an der Seitenlinie (Zone 1 nur in kritischen Lagen).
  const s = suche("Angriff", 400738), best = karte(s, 1).best;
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
  // Seit 23.12.2026 auf den 8 Antwortlinien (Winkel ein Vielfaches von 45°).
  for (const [x, y] of a.stoerer) {
    const grad = (Math.atan2(y - 50, x - 50) * 180 / Math.PI + 360) % 45;
    assert.ok(grad < 0.01 || grad > 44.99, "Störer neben den Linien");
  }
  assert.ok(!a.stoerer.some(([x, y]) => { const z = punkt(a.ort, a.ring); return Math.hypot(x - z[0], y - z[1]) < 1; }), "Störer auf dem Ball");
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
  for (const seite of ["index.html", "training.html", "seite.js"]) {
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

// ---------- Studienstand Blickfeld ----------

const lauf = (tag, teil, stunde = 18) => ({ teil, wert_ms: 150, erstellt_am: new Date(`${tag}T${String(stunde).padStart(2, "0")}:00:00`).toISOString() });
const volleTag = (tag) => [1, 2, 3].map((t) => lauf(tag, t));

test("Studie: Ausgangswert zählt nur Tage mit allen drei Teilen", async () => {
  const { studienstand, studienText } = await import("../src/website/blickfeld-studie.js");
  const heute = new Date("2027-01-05T19:00:00");
  const s = studienstand([...volleTag("2027-01-03"), lauf("2027-01-04", 1), lauf("2027-01-05", 2)], heute);
  assert.equal(s.phase, "ausgang");
  assert.equal(s.erledigt, 1);
  assert.deepEqual(s.heuteOffen, [1, 3]);
  assert.match(studienText(s).text, /Heute fehlt noch Teil 1 und Teil 3\./);
  assert.equal(studienstand([], heute).phase, "ausgang");
});

test("Studie: nach drei vollen Tagen vier Wochen Training, dann Abschluss", async () => {
  const { studienstand, studienText } = await import("../src/website/blickfeld-studie.js");
  const basis = [...volleTag("2027-01-04"), ...volleTag("2027-01-05"), ...volleTag("2027-01-07")];
  // Training beginnt am 08.01. (Freitag). Montag 11.01. beginnt eine neue Woche.
  const training = [lauf("2027-01-11", 3), lauf("2027-01-12", 3)];
  const s = studienstand([...basis, ...training], new Date("2027-01-13T10:00:00"));
  assert.equal(s.phase, "training");
  assert.equal(s.tag, 6);
  assert.equal(s.dieseWoche, 2);
  assert.equal(s.abschlussAb, "2027-02-05");
  assert.match(studienText(s).text, /Diese Woche 2 von 3\./);
  // Teil-3-Läufe der Ausgangsmessung zählen in der ersten Trainingswoche nicht mit.
  assert.equal(studienstand(basis, new Date("2027-01-08T10:00:00")).dieseWoche, 0);

  const abschluss = studienstand([...basis, ...volleTag("2027-02-05")], new Date("2027-02-06T10:00:00"));
  assert.equal(abschluss.phase, "abschluss");
  assert.equal(abschluss.erledigt, 1);
  const fertig = studienstand([...basis, ...volleTag("2027-02-05"), ...volleTag("2027-02-06"), ...volleTag("2027-02-08")], new Date("2027-02-09T10:00:00"));
  assert.equal(fertig.phase, "fertig");
});

// ---------- Herauslösbar ----------

test("die Spiele sind eigenständige Bausteine ohne Bindung an die Vereinsseite", () => {
  for (const datei of ["src/website/stellungsspiel-ansicht.js", "src/website/blickfeld.js", "src/website/stellungsspiel-logik.js"]) {
    const js = lies(datei);
    assert.doesNotMatch(js, /SchiriAnmeldung|SchiriRpc|verein\.config|getElementById|sessionStorage|localStorage/,
      `${datei} hängt an der Vereinsseite`);
  }
  assert.match(lies("src/website/stellungsspiel-ansicht.js"), /export function erstelleStellungsspiel\(\{ wurzel, beiRueckmeldung, rekord \}\)/);
  assert.match(lies("src/website/blickfeld.js"), /export function erstelleBlickfeld\(\{ wurzel, beiFertig \}\)/);
});

test("Rückmeldung geht mit großen Knöpfen, Schreiben bleibt freiwillig", async () => {
  const { GRUENDE } = await import("../src/website/stellungsspiel-ansicht.js");
  assert.ok(GRUENDE.length >= 5 && GRUENDE.length <= 8, "Gründe-Knöpfe: wenige, gut treffbare");
  const css = lies("stil/testphase.css");
  assert.match(css, /\.tp-wahl \{[^}]*min-height: 56px/);
  assert.match(css, /\.tp-chip \{[^}]*min-height: 44px/);
  assert.match(lies("src/website/stellungsspiel-ansicht.js"), /Noch ein Satz dazu \(freiwillig\)/);
});

// ---------- Blickfeld schwerer (22.12.2026) ----------

test("Blickfeld: drei Karten, jede kommt vor", () => {
  assert.deepEqual(KARTEN, ["gelb", "gelbrot", "rot"]);
  const gesehen = new Set(Array.from({ length: 300 }, () => neueAufgabe(1).karte));
  assert.equal(gesehen.size, 3);
});

test("Blickfeld: Teil 2 fragt nah oder weit, Teil 3 nur die Richtung", () => {
  assert.equal(ortAusTipp(0, -20, 2), 0);      // oben, innerer Ring
  assert.equal(ortAusTipp(0, -40, 2), 8);      // oben, äußerer Ring
  assert.equal(ortAusTipp(30, 0, 2), 2);
  assert.equal(ortAusTipp(0, -40, 3), 0);      // Teil 3: Abstand egal
  assert.equal(ortNummer({ ort: 5, ring: 41 }, 2), 13);
  assert.equal(ortNummer({ ort: 5, ring: 41 }, 3), 5);
});

test("Blickfeld: Studie zeigt Trainingswoche und Teil 3 von heute", async () => {
  const { studienstand } = await import("../src/website/blickfeld-studie.js");
  const basis = [...volleTag("2027-01-04"), ...volleTag("2027-01-05"), ...volleTag("2027-01-07")];
  const s = studienstand([...basis, lauf("2027-01-20", 3)], new Date("2027-01-20T19:00:00"));
  assert.equal(s.woche, 2);
  assert.equal(s.heuteTeil3, true);
});

test("Blickfeld: Pause mit Weiter, Später, Abbrechen; neu starten nur in den ersten zwei Durchgängen", () => {
  const js = lies("src/website/blickfeld.js");
  assert.match(js, /const NEU_BIS = 2;/);
  for (const knopf of ["weiter", "neu", "spaeter", "verwerfen-pause"]) assert.match(js, new RegExp(`data-bf="${knopf}"`));
  assert.match(js, /visibilitychange/, "beim App-Wechsel automatisch pausieren");
});
