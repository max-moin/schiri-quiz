import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { erstelleFormat, abschnitte, phasen, naechstePhase, phasenName } from "../src/beobachten/kern/spielformat.js";
import { starteAbschnitt, zeitpunkt, minute, uhrText, stelleUhr, leseZeiteingabe } from "../src/beobachten/kern/uhr.js";
import { PROFILE, ROLLEN, EINSCHAETZUNGEN, BEREICHE } from "../src/beobachten/kern/katalog.js";
import { leererZustand, wende, wendeAlle, pruefe, sichtbar, istFrisch, alterText, verschiebeAbschnitt } from "../src/beobachten/kern/notizen.js";
import { chronologisch, kurzzeile, nachBereich, arbeitsstand, alsText, alsJson, pruefeImport } from "../src/beobachten/kern/belegliste.js";

const H45 = erstelleFormat();
const MIN = 60_000;

// ---------- Spielformat ----------

test("Format: Jugend und Pokal sind einstellbar, Unsinn wird abgelehnt", () => {
  const c = erstelleFormat({ halbzeitMin: 35 });
  assert.deepEqual(abschnitte(c).map((a) => [a.id, a.basis, a.dauer]), [["h1", 0, 2100], ["h2", 2100, 2100]]);
  const pokal = erstelleFormat({ halbzeitMin: 45, verlaengerungMin: 15, elfmeter: true });
  assert.deepEqual(phasen(pokal), ["vor", "h1", "pause1", "h2", "pause2", "v1", "pause3", "v2", "es", "ende"]);
  assert.deepEqual(phasen(erstelleFormat({ halbzeitMin: 30, elfmeter: true })), ["vor", "h1", "pause1", "h2", "es", "ende"]);
  assert.equal(naechstePhase(H45, "h2"), "ende");
  assert.equal(naechstePhase(H45, "ende"), null);
  assert.equal(phasenName(pokal, "v1"), "1. Verlängerung");
  assert.throws(() => erstelleFormat({ halbzeitMin: 0 }));
  assert.throws(() => erstelleFormat({ halbzeitMin: 45.5 }));
  assert.throws(() => erstelleFormat({ verlaengerungMin: 45 }));
});

// ---------- Uhr ----------

test("Minute nach Fußball-Zählung, Nachspielzeit gehört zum Abschnitt", () => {
  assert.equal(minute(H45, { abschnitt: "h1", sek: 0 }).text, "1′");
  assert.equal(minute(H45, { abschnitt: "h1", sek: 27 * 60 + 18 }).text, "28′");
  assert.equal(minute(H45, { abschnitt: "h1", sek: 45 * 60 }).text, "45+1′");
  assert.equal(minute(H45, { abschnitt: "h1", sek: 47 * 60 + 30 }).text, "45+3′");
  // 2. Halbzeit beginnt bei 45:00, egal wie lange die 1. Halbzeit lief.
  assert.equal(minute(H45, { abschnitt: "h2", sek: 0 }).text, "46′");
  assert.equal(minute(H45, { abschnitt: "h2", sek: 46 * 60 }).text, "90+2′");
  const c = erstelleFormat({ halbzeitMin: 35 });
  assert.equal(minute(c, { abschnitt: "h2", sek: 35 * 60 }).text, "70+1′");
  const pokal = erstelleFormat({ verlaengerungMin: 15 });
  assert.equal(minute(pokal, { abschnitt: "v2", sek: 0 }).text, "106′");
  assert.equal(minute(H45, { abschnitt: "pause1", sek: null }).text, "Halbzeitpause");
  assert.equal(minute(H45, null).text, "Minute offen");
});

test("Uhr rechnet aus dem Anker, auch nach Sperren oder Neuladen", () => {
  const start = 1_000_000;
  const anker = starteAbschnitt("h1", start);
  // Ein Neuladen erzeugt keinen neuen Anker; die Zeit stimmt trotzdem.
  const zp = zeitpunkt(H45, "h1", JSON.parse(JSON.stringify(anker)), start + 27 * MIN + 18_000);
  assert.deepEqual(zp, { abschnitt: "h1", sek: 27 * 60 + 18 });
  assert.equal(uhrText(H45, zp), "27:18");
  assert.equal(uhrText(H45, { abschnitt: "h2", sek: 60 }), "46:00");
  // In der Pause gibt es keine Sekunde.
  assert.deepEqual(zeitpunkt(H45, "pause1", anker, start + 50 * MIN), { abschnitt: "pause1", sek: null });
});

test("Uhr einstellen bei spätem Einstieg ändert nur den künftigen Anker", () => {
  const jetzt = 5_000_000;
  const anker = stelleUhr(H45, "h1", leseZeiteingabe("5:00"), jetzt);
  assert.equal(zeitpunkt(H45, "h1", anker, jetzt + 30_000).sek, 330);
  assert.equal(minute(H45, zeitpunkt(H45, "h1", anker, jetzt)).text, "6′");
  const h2 = stelleUhr(H45, "h2", leseZeiteingabe("90+2"), jetzt);
  assert.equal(minute(H45, zeitpunkt(H45, "h2", h2, jetzt)).text, "90+2′");
  assert.throws(() => stelleUhr(H45, "h2", leseZeiteingabe("30"), jetzt), /zwischen 45:00/);
  assert.throws(() => stelleUhr(H45, "pause1", 0, jetzt));
  assert.equal(leseZeiteingabe("27"), 27 * 60);
  assert.equal(leseZeiteingabe("abc"), null);
});

// ---------- Katalog ----------

test("Katalog: feste sechs Plätze je Profil, Wörter statt bloßer Zeichen", () => {
  for (const profil of Object.values(PROFILE)) {
    assert.equal(profil.szenen.length, 6);
    assert.equal(new Set(profil.szenen.map((s) => s.id)).size, 6);
    const bereiche = new Set(BEREICHE.map((b) => b.id));
    for (const s of [...profil.szenen, ...profil.aspekte]) {
      assert.ok(bereiche.has(s.bereich), `${s.id} ohne gültigen Bereich`);
      assert.ok(s.wort.length >= 4);
    }
  }
  assert.deepEqual(EINSCHAETZUNGEN.map((e) => e.wort), ["Stark", "Lernpunkt", "Unklar"]);
  assert.deepEqual(ROLLEN.map((r) => r.profil), ["sr", "sra", "sra"]);
});

// ---------- Notizen ----------

let zaehler = 0;
const op = (o) => ({ opId: `op${++zaehler}`, ...o });
const markiere = (id, extra = {}) => op({ op: "markieren", id, rolle: "sr", zeit: { abschnitt: "h1", sek: 1638 }, jetztMs: 0, ...extra });

test("Ein Tipp sichert den Moment, der zweite ergänzt dieselbe Notiz", () => {
  let z = wende(leererZustand(), markiere("a", { szene: "vorteil" }));
  z = wende(z, op({ op: "bewerten", id: "a", wert: "stark" }));
  assert.equal(sichtbar(z).length, 1);
  assert.equal(kurzzeile(H45, sichtbar(z)[0]), "28′ · SR · Vorteil · Stark");
  // Moment ohne Szene und ohne Urteil ist gültig.
  z = wende(z, markiere("b"));
  assert.equal(kurzzeile(H45, sichtbar(z)[1]), "28′ · SR · Moment");
});

test("Derselbe Vorgang zweimal (Sync-Wiederholung) erzeugt keine Dopplung", () => {
  const m = markiere("a");
  const z = wendeAlle(leererZustand(), [m, m, { ...m }]);
  assert.equal(z.ereignisse.length, 1);
  // Zwei echte Szenen gleicher Art und Minute bleiben zwei.
  const z2 = wendeAlle(z, [markiere("b"), markiere("c")]);
  assert.equal(z2.ereignisse.length, 3);
});

test("Rückgängig nimmt genau den letzten eigenen Vorgang zurück", () => {
  let z = wendeAlle(leererZustand(), [markiere("a", { szene: "zweikampf" }), op({ op: "bewerten", id: "a", wert: "lernpunkt" })]);
  z = wende(z, op({ op: "rueckgaengig" }));
  assert.equal(z.ereignisse[0].einschaetzung, null);
  z = wende(z, op({ op: "rueckgaengig" }));
  assert.equal(z.ereignisse.length, 0);
  // Ohne Verlauf passiert nichts.
  assert.equal(wende(z, op({ op: "rueckgaengig" })).ereignisse.length, 0);
});

test("Ungültiges wird abgewiesen statt still gespeichert", () => {
  const z = wende(leererZustand(), markiere("a", { szene: "vorteil" }));
  assert.match(pruefe(z, markiere("x", { rolle: "trainer" })), /Rolle/);
  assert.match(pruefe(z, markiere("x", { rolle: "sra1", szene: "vorteil" })), /Szene passt nicht/);
  assert.match(pruefe(z, op({ op: "bewerten", id: "a", wert: "super" })), /Einschätzung/);
  assert.match(pruefe(z, op({ op: "detail", id: "a", detail: "Gelb", an: true })), /Detail/);
  assert.match(pruefe(z, op({ op: "detail", id: "a", detail: "Pfiff" })), /An oder aus/);
  assert.match(pruefe(z, op({ op: "text", id: "a", text: "x".repeat(1001) })), /zu lang/);
  assert.match(pruefe(z, op({ op: "ort", id: "a", ort: { szene: [500, 1], schiri: null } })), /Ort/);
  assert.equal(pruefe(z, op({ op: "ort", id: "a", ort: { szene: [80, 30], schiri: [70, 40] } })), null);
  assert.equal(wende(z, markiere("x", { rolle: "trainer" })), z);
});

test("Rollenwechsel behält die Zeit und verwirft nur unpassende Szene", () => {
  let z = wendeAlle(leererZustand(), [markiere("a", { szene: "zweikampf" }), op({ op: "aspekt", id: "a", aspekt: "auftreten", an: true }), op({ op: "aspekt", id: "a", aspekt: "position", an: true })]);
  z = wende(z, op({ op: "rolle", id: "a", rolle: "sra1" }));
  const e = z.ereignisse[0];
  assert.equal(e.szene, null);
  assert.deepEqual(e.aspekte, ["auftreten"]);
  assert.deepEqual(e.zeit, { abschnitt: "h1", sek: 1638 });
});

test("Zeitkorrektur behält die ursprüngliche Zeit als Herkunft", () => {
  let z = wendeAlle(leererZustand(), [markiere("a"), markiere("b", { zeit: { abschnitt: "h2", sek: 10 } })]);
  z = wendeAlle(z, verschiebeAbschnitt(z, "h1", 300, () => `v${++zaehler}`));
  const a = z.ereignisse.find((e) => e.id === "a");
  assert.equal(a.zeit.sek, 1938);
  assert.equal(a.ursprungZeit.sek, 1638);
  assert.equal(z.ereignisse.find((e) => e.id === "b").zeit.sek, 10);
});

test("Aktive Zeile: nach gut einer Minute nicht mehr stillschweigend bewertbar", () => {
  const e = { erfasstMs: 0 };
  assert.ok(istFrisch(e, 60_000));
  assert.ok(!istFrisch(e, 7 * MIN));
  assert.equal(alterText(e, 3_000), "gerade eben");
  assert.equal(alterText(e, 7 * MIN), "vor 7 min");
});

// ---------- Belegliste ----------

function beispiel() {
  const z = wendeAlle(leererZustand(), [
    markiere("spaet", { zeit: { abschnitt: "h2", sek: 600 }, szene: "karte" }),
    op({ op: "detail", id: "spaet", detail: "Gelb", an: true }),
    op({ op: "bewerten", id: "spaet", wert: "lernpunkt" }),
    op({ op: "text", id: "spaet", text: "  Aus meiner Sicht Rot  " }),
    markiere("frueh", { zeit: { abschnitt: "h1", sek: 120 }, szene: "vorteil" }),
    op({ op: "bewerten", id: "frueh", wert: "stark" }),
    op({ op: "wichtig", id: "frueh", wert: true }),
    op({ op: "spielereignis", id: "tor", typ: "tor_heim", zeit: { abschnitt: "h1", sek: 300 } }),
    markiere("weg"),
    op({ op: "loeschen", id: "weg" }),
    markiere("ohne", { zeit: { abschnitt: "pause1", sek: null } }),
  ]);
  return { id: "b1", format: H45, rollen: ["sr"], spiel: { heim: "Löbtau U15", gast: "Gast U15", altersklasse: "C-Jugend", datum: "2027-03-07" }, zustand: z };
}

test("Belegliste: chronologisch, gelöschte fehlen, nichts erfunden", () => {
  const b = beispiel();
  const reihe = chronologisch(H45, sichtbar(b.zustand)).map((e) => e.id);
  assert.deepEqual(reihe, ["frueh", "tor", "ohne", "spaet"]);
  const text = alsText(b);
  assert.match(text, /keine Bewertung/);
  assert.match(text, /3′ · SR · Vorteil · Stark · ★ wichtig/);
  assert.match(text, /56′ · SR · Karte \/ Ansprache · Lernpunkt\n {2}Gelb\n {2}„Aus meiner Sicht Rot“/);
  assert.doesNotMatch(text, /weg/);
  assert.deepEqual(arbeitsstand(b.zustand), { notizen: 3, stark: 1, lernpunkt: 1, unklar: 0, offen: 1, wichtig: 1 });
  assert.deepEqual(nachBereich(H45, b.zustand).map((g) => g.id), ["spielleitung", "disziplin", "ohne"]);
});

test("Austauschformat: Rundlauf und Importprüfung", () => {
  const b = beispiel();
  const { daten } = pruefeImport(alsJson(b));
  assert.deepEqual(daten.ereignisse, b.zustand.ereignisse);
  assert.equal(daten.katalogVersion.length, 10);
  assert.match(pruefeImport("{kaputt").fehler, /Keine gültige/);
  assert.match(pruefeImport(JSON.stringify({ schemaVersion: 99 })).fehler, /Version/);
  const fremd = JSON.parse(alsJson(b));
  fremd.ereignisse[0].zeit.abschnitt = "h9";
  assert.match(pruefeImport(JSON.stringify(fremd)).fehler, /Phase/);
});

// ---------- Herauslösbarkeit ----------

test("Kern ist eigenständig: kein DOM, kein Speicher, kein Netz, keine Vereinsseite", () => {
  const ordner = new URL("../src/beobachten/kern/", import.meta.url);
  for (const datei of readdirSync(ordner)) {
    const js = readFileSync(new URL(datei, ordner), "utf8");
    assert.doesNotMatch(js, /\b(window|document|localStorage|sessionStorage|indexedDB|fetch|navigator)\b/, `${datei} greift auf Browser zu`);
    assert.doesNotMatch(js, /SchiriAnmeldung|SchiriRpc|verein\.config|supabase/i, `${datei} hängt an der Vereinsseite`);
    for (const [, pfad] of js.matchAll(/from\s+"([^"]+)"/g)) {
      assert.match(pfad, /^\.\/[a-z-]+\.js$/, `${datei} importiert außerhalb des Kerns: ${pfad}`);
    }
  }
});
