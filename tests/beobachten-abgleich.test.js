import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { erstelleTextSpeicher } from "../src/beobachten/adapter/speicher.js";
import { erstelleAbgleich, fuerServer, vomServer, zusammenfuehren, PAKET_GROESSE } from "../src/beobachten/adapter/abgleich.js";
import { leererZustand, wende } from "../src/beobachten/kern/notizen.js";
import { erstelleFormat } from "../src/beobachten/kern/spielformat.js";

const lies = (pfad) => readFileSync(new URL("../" + pfad, import.meta.url), "utf8");

function textSpeicher() {
  let inhalt = null;
  return erstelleTextSpeicher({ lies: () => inhalt, schreibe: (t) => { inhalt = t; } });
}

let nr = 0;
const op = (id = `e${++nr}`) => ({ op: "markieren", opId: `o${++nr}`, id, rolle: "sr", zeit: { abschnitt: "h1", sek: nr }, jetztMs: 0 });
function beobachtung(id = "b1", geaendertMs = 1) {
  return { id, spiel: { heim: "H", gast: "G" }, format: erstelleFormat(), rollen: ["sr"], phase: "h1", anker: null, zustand: leererZustand(), geaendertMs };
}

test("Speicher: Beobachtung und Warteschlange werden zusammen abgelegt", async () => {
  const s = textSpeicher();
  const o = op();
  await s.schreiben({ ...beobachtung(), zustand: wende(leererZustand(), o) }, o);
  await s.schreiben(beobachtung("b2"), null);
  assert.equal((await s.alle()).length, 2);
  const offen = await s.ausstehend();
  assert.deepEqual(offen.map((e) => [e.beobachtungId, e.op?.opId ?? null]), [["b1", o.opId], ["b2", null]]);
  await s.erledigt([offen[0].nr]);
  assert.equal((await s.ausstehend()).length, 1);
  await s.loeschen("b2");
  assert.equal((await s.ausstehend()).length, 0);
  assert.equal(await s.lesen("b2"), null);
  // Vom Server übernommen: nichts zum Senden vorgemerkt.
  await s.uebernehmen(beobachtung("b3"));
  assert.equal((await s.ausstehend()).length, 0);
});

test("Abgleich: erst nach Bestätigung aus der Warteschlange, bei Funkloch bleibt alles", async () => {
  const s = textSpeicher();
  for (let i = 0; i < 3; i++) await s.schreiben(beobachtung(), op());
  let netz = false;
  const gesendet = [];
  const status = [];
  const abgleich = erstelleAbgleich({
    speicher: s,
    senden: async (fassung, vorgaenge) => {
      if (!netz) throw new Error("offline");
      gesendet.push(...vorgaenge.map((v) => v.opId));
      return { ok: true };
    },
    beiStatus: (x) => status.push(x.art),
  });
  assert.equal(await abgleich.abgleichen(), false);
  assert.equal((await s.ausstehend()).length, 3);
  assert.equal(status.at(-1), "fehler");
  netz = true;
  assert.equal(await abgleich.abgleichen(), true);
  assert.equal(gesendet.length, 3);
  assert.equal((await s.ausstehend()).length, 0);
  assert.equal(status.at(-1), "ok");
});

test("Abgleich: große Mengen in Paketen, gleichzeitige Aufrufe senden nichts doppelt", async () => {
  const s = textSpeicher();
  for (let i = 0; i < PAKET_GROESSE + 5; i++) await s.schreiben(beobachtung(), op());
  const pakete = [];
  const abgleich = erstelleAbgleich({ speicher: s, senden: async (f, v) => { pakete.push(v.length); return { ok: true }; } });
  await Promise.all([abgleich.abgleichen(), abgleich.abgleichen()]);
  assert.deepEqual(pakete, [PAKET_GROESSE, 5]);
});

test("Server bekommt keinen lokalen Rückgängig-Verlauf, Rundlauf erhält die Notizen", () => {
  const o = op();
  const b = { ...beobachtung(), zustand: wende(leererZustand(), o), besitzer: "x" };
  const f = fuerServer(b);
  assert.equal(f.ereignisse.length, 1);
  assert.equal("zustand" in f || "besitzer" in f, false);
  const zurueck = vomServer({ ...f, geaendert_ms: "5" }, leererZustand);
  assert.deepEqual(zurueck.zustand.ereignisse, b.zustand.ereignisse);
  assert.equal(zurueck.geaendertMs, 5);
});

test("Zusammenführen: jüngere Fassung gewinnt, nie über ungesendete Änderungen", () => {
  const lokal = [beobachtung("a", 10), beobachtung("b", 10)];
  const server = [beobachtung("a", 20), beobachtung("b", 30), beobachtung("c", 1)];
  const { uebernehmen } = zusammenfuehren(lokal, server, new Set(["b"]));
  assert.deepEqual(uebernehmen.map((x) => x.id), ["a", "c"]);
});

test("Adapter bleiben herauslösbar", () => {
  const ordner = new URL("../src/beobachten/adapter/", import.meta.url);
  for (const datei of readdirSync(ordner)) {
    const js = readFileSync(new URL(datei, ordner), "utf8");
    assert.doesNotMatch(js, /SchiriAnmeldung|SchiriRpc|verein\.config|getElementById|localStorage/, `${datei} hängt an der Vereinsseite`);
  }
});

test("Migration: eigene Tabellen in private, nur eigene Daten per PIN, Rechte geschlossen", () => {
  const datei = readdirSync(new URL("../supabase/migrations/", import.meta.url)).find((d) => d.endsWith("_beobachten_notizen.sql"));
  assert.ok(datei, "Migration fehlt");
  const sql = lies(`supabase/migrations/${datei}`);
  assert.match(sql, /create table private\.beobachtung \(/);
  assert.match(sql, /primary key \(beobachtung_id, op_id\)/, "Vorgänge nicht einmalig je opId");
  assert.match(sql, /on delete cascade/);
  assert.equal((sql.match(/schiri_pin_pruefen/g) || []).length, 3);
  assert.match(sql, /Diese Beobachtung gehört zu einer anderen Person/);
  assert.match(sql, /b\.geaendert_ms <= excluded\.geaendert_ms/, "älterer Stand könnte neueren überschreiben");
  assert.match(sql, /from public, anon, authenticated;/);
  assert.doesNotMatch(sql, /obmann_/, "Obmann-Sicht ist in dieser Stufe nicht vorgesehen");
  assert.match(lies("docs/datenbank-migrationen.md"), /beobachten_notizen/);
});

test("Seite: Datenschutz 12d verlinkt, Sync über RPC, Erfassen ohne Anmeldung möglich", () => {
  const ds = lies("datenschutz.html");
  assert.match(ds, /id="beobachten">12d\./);
  assert.match(ds, /Namen der beobachteten Personen oder von Spielern werden nicht abgefragt/);
  assert.match(lies("beobachten.html"), /datenschutz\.html#beobachten/);
  const seite = lies("src/website/beobachten-seite.js");
  assert.match(seite, /schiri_beobachtung_abgleichen/);
  assert.match(seite, /schiri_beobachtung_loeschen/);
  assert.match(seite, /andere Anmeldung/);
});
