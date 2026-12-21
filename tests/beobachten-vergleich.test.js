import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { erstelleFormat } from "../src/beobachten/kern/spielformat.js";
import { ankerPaare, versatz, vergleiche, gleichesSpiel, FENSTER_SEK } from "../src/beobachten/kern/vergleich.js";
import { entwurf } from "../src/beobachten/kern/nachbesprechung.js";

const H45 = erstelleFormat();
const spiel = (id, typ, abschnitt, sek) => ({ id, art: "spiel", typ, zeit: { abschnitt, sek } });
const notiz = (id, abschnitt, sek, extra = {}) => ({ id, art: "notiz", zeit: { abschnitt, sek }, rolle: "sr", szene: "vorteil", einschaetzung: "stark", wichtig: false, aspekte: [], details: [], text: "", ...extra });

// Person B hat die Uhr in der 1. HZ 40 s zu spät, in der 2. HZ 90 s zu früh gestartet.
const A = [spiel("a1", "tor_heim", "h1", 600), spiel("a2", "gelb", "h1", 1500), spiel("a3", "tor_gast", "h2", 300),
  notiz("na", "h1", 1000), notiz("nb", "h2", 1200, { einschaetzung: "lernpunkt" })];
const B = [spiel("b1", "tor_heim", "h1", 560), spiel("b2", "gelb", "h1", 1460), spiel("b3", "tor_gast", "h2", 390),
  notiz("nc", "h1", 965), notiz("nd", "h2", 1290, { einschaetzung: "stark" }), notiz("ne", "h1", 2000)];

test("Anker: gleiche Tore und Karten werden je Halbzeit gepaart, Versatz per Median", () => {
  assert.equal(ankerPaare(A, B).length, 3);
  const v = versatz(A, B);
  assert.equal(v.ausgerichtet, true);
  assert.deepEqual(v.je, { h1: 40, h2: -90 });
});

test("Ohne gemeinsame Tore und Karten: nicht ausgerichtet, Zeiten wie notiert", () => {
  const v = versatz(A, [notiz("x", "h1", 5)]);
  assert.equal(v.ausgerichtet, false);
  assert.deepEqual(ankerPaare(A, [spiel("weit", "tor_heim", "h1", 1200)]), [], "über 5 min auseinander ist kein Paar");
  // Nur in der 1. HZ ein Anker: die 2. HZ erbt den Versatz nicht.
  const { momente } = vergleiche([
    { id: "A", person: "Alex", format: H45, ereignisse: [spiel("t", "tor_heim", "h1", 600), notiz("x", "h2", 1200)] },
    { id: "B", person: "Kim", format: H45, ereignisse: [spiel("u", "tor_heim", "h1", 500), notiz("y", "h2", 1210)] },
  ]);
  assert.ok(momente.some((m) => m.mehrere), "2. HZ bleibt wie notiert und passt zusammen");
});

test("Vergleich: ausgerichtete Notizen landen im selben Moment, Uneinigkeit wird markiert", () => {
  const { personen, momente } = vergleiche([
    { id: "A", person: "Alex", format: H45, ereignisse: A },
    { id: "B", person: "Kim", format: H45, ereignisse: B },
  ]);
  assert.equal(personen[1].ausgerichtet, true);
  const gemeinsam = momente.filter((m) => m.mehrere);
  assert.equal(gemeinsam.length, 2, "na/nc und nb/nd gehören zusammen");
  assert.equal(gemeinsam[0].unterschiedlich, false);
  assert.equal(gemeinsam[1].unterschiedlich, true, "Lernpunkt gegen Stark");
  assert.equal(gemeinsam[1].minute, "66′");
  const tore = momente.flatMap((m) => m.spiel);
  assert.equal(tore.length, 3, "Spielereignisse nur einmal, vom Bezug");
  assert.ok(momente.some((m) => m.je.B?.some((e) => e.id === "ne") && !m.mehrere), "Einzelnotiz bleibt eigener Moment");
  assert.ok(FENSTER_SEK >= 20 && FENSTER_SEK <= 60);
});

test("Hinweis bei verschiedenen Spielen, Entwurf nennt bei mehreren Beobachtern die Herkunft", () => {
  assert.equal(gleichesSpiel([{ datum: "2026-12-20", heim: "A", gast: "B" }, { datum: "2026-12-20", heim: " a", gast: "b" }]), true);
  assert.equal(gleichesSpiel([{ datum: "2026-12-20", heim: "A", gast: "B" }, { datum: "2026-12-21", heim: "A", gast: "B" }]), false);
  const e = entwurf([{ format: H45, ereignisse: A, person: "Alex" }, { format: H45, ereignisse: B, person: "Kim" }]);
  assert.match(e.staerken, /\(Alex\)/);
  assert.match(e.staerken, /\(Kim\)/);
  assert.doesNotMatch(entwurf([{ format: H45, ereignisse: A, person: "Alex" }]).staerken, /\(Alex\)/);
});

test("Obmann: Empfänger nur bei Selbstbeobachtung vorgeschlagen, Vergleich eingebaut", () => {
  const js = readFileSync(new URL("../src/admin/beobachten-auswertung.js", import.meta.url), "utf8");
  assert.match(js, /every\(\(q\) => quelle\(q\.spiel\)\.id === "selbst"\)/);
  assert.match(js, /Nebeneinander vergleichen/);
  assert.match(js, /Unterschiedlich eingeschätzt/);
});
