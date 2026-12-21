import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { erstelleFormat } from "../src/beobachten/kern/spielformat.js";
import { leererZustand, wendeAlle } from "../src/beobachten/kern/notizen.js";
import {
  vorauswahl, teilFassung, teilenVeraltet, entwurf, pruefeInhalt, pruefeRueckmeldung, nutzungZusammenfassen,
  INHALT_FELDER, LERNPUNKTE_MAX,
} from "../src/beobachten/kern/nachbesprechung.js";
import { fuerServer, vomServer } from "../src/beobachten/adapter/abgleich.js";
import { zaehleGeteilt, personVorschlag } from "../src/admin/beobachten-auswertung.js";

const lies = (pfad) => readFileSync(new URL("../" + pfad, import.meta.url), "utf8");
const H45 = erstelleFormat();
let n = 0;
const op = (o) => ({ opId: `x${++n}`, ...o });
const mark = (id, sek, extra = {}) => op({ op: "markieren", id, rolle: "sr", zeit: { abschnitt: "h1", sek }, jetztMs: sek * 1000, ...extra });
const bew = (id, wert) => op({ op: "bewerten", id, wert });

function spiel() {
  return wendeAlle(leererZustand(), [
    mark("a", 100, { szene: "vorteil" }), bew("a", "stark"),
    mark("b", 200, { szene: "zweikampf" }), bew("b", "lernpunkt"),
    mark("c", 300), // offen
    mark("d", 400, { szene: "karte" }), bew("d", "unklar"),
    op({ op: "text", id: "b", text: "zu weit weg" }),
    op({ op: "spielereignis", id: "t", typ: "tor_heim", zeit: { abschnitt: "h1", sek: 500 }, jetztMs: 500_000 }),
    mark("weg", 600), op({ op: "loeschen", id: "weg" }),
  ]);
}

test("Teilen: Vorauswahl nur Eingeordnetes, Momentaufnahme ohne Bedienspuren", () => {
  const z = spiel();
  assert.deepEqual(vorauswahl(z).sort(), ["a", "b", "d"]);
  const fassung = teilFassung(z, ["a", "b", "c", "t", "weg"]);
  assert.deepEqual(fassung.map((e) => e.id), ["a", "b", "c", "t"], "Gelöschtes nie, Spielereignisse als Zeitanker");
  assert.deepEqual(Object.keys(fassung.at(-1)).sort(), ["art", "id", "typ", "zeit"]);
  assert.deepEqual(teilFassung(z, []), [], "ohne Notizen auch keine Zeitanker");
  for (const e of fassung) {
    assert.equal("erfasstMs" in e || "ursprungZeit" in e || "rev" in e, false);
  }
  assert.equal(fassung[1].text, "zu weit weg");
});

test("Teilen veraltet erst, wenn nach dem Teilen geändert wurde", () => {
  const am = "2026-12-21T20:00:00.000Z";
  assert.equal(teilenVeraltet({ geteilt: { ids: ["a"], am }, geaendertMs: Date.parse(am) }), false);
  assert.equal(teilenVeraltet({ geteilt: { ids: ["a"], am }, geaendertMs: Date.parse(am) + 60_000 }), true);
  assert.equal(teilenVeraltet({ geteilt: null, geaendertMs: 5 }), false);
});

test("Entwurf: Stärken, höchstens drei Lernpunkte (wichtige zuerst), offene Fragen", () => {
  const ereignisse = [
    ...teilFassung(spiel(), ["a", "b", "d"]),
    { id: "l2", art: "notiz", zeit: { abschnitt: "h1", sek: 700 }, rolle: "sr", szene: "fortsetzung", einschaetzung: "lernpunkt", wichtig: false, aspekte: [], details: [], text: "" },
    { id: "l3", art: "notiz", zeit: { abschnitt: "h1", sek: 800 }, rolle: "sr", szene: "konflikt", einschaetzung: "lernpunkt", wichtig: false, aspekte: [], details: [], text: "" },
    { id: "l4", art: "notiz", zeit: { abschnitt: "h1", sek: 900 }, rolle: "sr", szene: "tor", einschaetzung: "lernpunkt", wichtig: true, aspekte: [], details: [], text: "" },
  ];
  const e = entwurf([{ format: H45, ereignisse }]);
  assert.match(e.staerken, /Vorteil · Stark/);
  const lern = e.lernpunkte.split("\n");
  assert.equal(lern.length, LERNPUNKTE_MAX);
  assert.match(lern[0], /Tor \/ Strafstoß/, "wichtiger Lernpunkt steht vorn");
  assert.match(e.lernpunkte, /zu weit weg/);
  assert.equal(e.weitere.split("\n").length, 1);
  assert.match(e.fragen, /Karte \/ Ansprache · Unklar/);
  assert.equal(e.lernziel, "");
});

test("Inhalt und Rückmeldung werden geprüft und begrenzt", () => {
  assert.match(pruefeInhalt({}).fehler, /leer/);
  assert.equal(pruefeInhalt({ lernziel: "  Stellung bei Ecken  " }).inhalt.lernziel, "Stellung bei Ecken");
  assert.deepEqual(Object.keys(pruefeInhalt({ staerken: "x" }).inhalt), INHALT_FELDER.map((f) => f.id));
  assert.equal(pruefeRueckmeldung({ bedienung: "super", text: "" }), null);
  assert.deepEqual(pruefeRueckmeldung({ bedienung: "leicht", text: " ok " }), { bedienung: "leicht", text: "ok" });
  assert.equal(pruefeRueckmeldung({ text: "x".repeat(900) }).text.length, 500);
});

test("Rückmeldung und Teilstand laufen durch den Abgleich", () => {
  const b = { id: "b", spiel: {}, format: H45, rollen: ["sr"], phase: "ende", zustand: leererZustand(), geaendertMs: 3, rueckmeldung: { bedienung: "ging", text: "" } };
  assert.deepEqual(fuerServer(b).rueckmeldung, { bedienung: "ging", text: "" });
  const zurueck = vomServer({ ...fuerServer(b), geaendert_ms: 3, geteilt_ids: ["a"], geteilt_am: "2026-12-21T20:00:00Z" }, leererZustand);
  assert.deepEqual(zurueck.geteilt, { ids: ["a"], am: "2026-12-21T20:00:00Z" });
  assert.equal(vomServer({ ...fuerServer(b), geaendert_ms: 3 }, leererZustand).geteilt, null);
});

test("Werkzeug-Auswertung: Anteile aus Zählwerten, nie Personenbewertung", () => {
  const s = nutzungZusammenfassen([
    { person: "A", phase: "ende", notizen: 10, bewertet: 8, mit_szene: 5, geteilt: true, vorgaenge: { markieren: 10, bewerten: 8, rueckgaengig: 2 }, rueckmeldung: { bedienung: "leicht", text: "gut" } },
    { person: "B", phase: "h2", notizen: 0, bewertet: 0, mit_szene: 0, geteilt: false, vorgaenge: {}, rueckmeldung: null },
  ]);
  assert.equal(s.beobachtungen, 2);
  assert.equal(s.beendet, 1);
  assert.equal(s.eingeordnet, 80);
  assert.equal(s.rueckgaengig, 10);
  assert.equal(s.bedienung.leicht, 1);
  assert.deepEqual(s.stimmen, [{ person: "A", text: "gut", bedienung: "leicht" }]);
  assert.equal(nutzungZusammenfassen([]).eingeordnet, null);
});

test("Obmann: Zählung geteilter Notizen und Personenvorschlag nur bei eindeutigem Namen", () => {
  assert.deepEqual(zaehleGeteilt([{ einschaetzung: "stark" }, { einschaetzung: "lernpunkt" }, { einschaetzung: null }]), { gesamt: 3, stark: 1, lernpunkt: 1, unklar: 0 });
  const personen = [{ id: "1", name: "Alex" }, { id: "2", name: "Kim" }, { id: "3", name: "Kim" }];
  assert.equal(personVorschlag(personen, ["Alex", "Alex"]), "1");
  assert.equal(personVorschlag(personen, ["Kim"]), null, "doppelter Name: lieber offen lassen");
  assert.equal(personVorschlag(personen, ["Alex", "Kim"]), null);
});

test("Migration Nachbesprechung: Momentaufnahme, Freigabe je Person, Obmann ohne private Inhalte", () => {
  const datei = readdirSync(new URL("../supabase/migrations/", import.meta.url)).find((d) => d.endsWith("_beobachten_nachbesprechung.sql"));
  assert.ok(datei, "Migration fehlt");
  const sql = lies(`supabase/migrations/${datei}`);
  assert.match(sql, /create table private\.beobachtung_geteilt/);
  assert.match(sql, /create table private\.nachbesprechung/);
  assert.match(sql, /n\.ziel_schiedsrichter_id = p_schiedsrichter_id and n\.freigegeben_am is not null/, "Schiris sehen nur Freigegebenes für sich");
  assert.match(sql, /Erst festlegen, für wen die Nachbesprechung ist/);
  assert.match(sql, /Nur geteilte Beobachtungen des Vereins verwenden/);
  // Die Nutzungsauswertung liefert Zählwerte, keine Ereignisse.
  const nutzung = sql.slice(sql.indexOf("create function public.obmann_beobachten_nutzung"), sql.indexOf("create function public.obmann_beobachten_personen"));
  assert.doesNotMatch(nutzung.split("returns table")[1].split("language")[0], /\bereignisse\b/);
  assert.match(sql, /from public, anon, authenticated;/);
  assert.match(lies("docs/datenbank-migrationen.md"), /beobachten_nachbesprechung/);
});

test("Seiten: Nachbereitung, Obmann-Bereich und Datenschutz passen zusammen", () => {
  const seite = lies("src/website/beobachten-seite.js");
  assert.match(seite, /schiri_beobachtung_teilen/);
  assert.match(seite, /schiri_nachbesprechungen/);
  const obmann = lies("obmann.html");
  assert.match(obmann, /data-bereich-knopf="beobachten"/);
  assert.match(obmann, /data-admin-bereich="beobachten"/);
  const ui = lies("src/beobachten/ui/nachbereitung.js");
  assert.doesNotMatch(ui, /SchiriRpc|getElementById|localStorage|indexedDB|fetch\(/);
  const ds = lies("datenschutz.html");
  assert.match(ds, /Mit dem Obmann teilen/);
  assert.match(ds, /Nachbesprechung/);
});
