import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { erstelleFormat } from "../src/beobachten/kern/spielformat.js";
import { starteAbschnitt, zeitpunkt, halteAn, laufWeiter, istAngehalten, verstrichen } from "../src/beobachten/kern/uhr.js";
import { leererZustand, wende, pruefe } from "../src/beobachten/kern/notizen.js";
import { QUELLEN, quelle, amVideo, pruefeLink, leseVideozeit, videozeitText, videoSekunde, sprungLink } from "../src/beobachten/kern/video.js";
import { nutzungZusammenfassen } from "../src/beobachten/kern/nachbesprechung.js";

const lies = (pfad) => readFileSync(new URL("../" + pfad, import.meta.url), "utf8");
const H45 = erstelleFormat();

test("Uhr hält mit dem Video an und läuft ohne Sprung weiter", () => {
  let a = starteAbschnitt("h1", 0);
  a = halteAn(a, 600_000); // 10:00
  assert.ok(istAngehalten(a));
  assert.equal(verstrichen(a, 9_999_999), 600, "angehalten zählt nicht weiter");
  assert.equal(zeitpunkt(H45, "h1", a, 9_999_999).sek, 600, "Notizen bekommen die angehaltene Zeit");
  assert.equal(halteAn(a, 1), a, "doppeltes Anhalten ändert nichts");
  a = laufWeiter(a, 1_000_000);
  assert.equal(verstrichen(a, 1_030_000), 630);
  assert.equal(laufWeiter(a, 5), a);
});

test("Video: Quelle, Link nur https, Zeiteingabe und Sprungmarken", () => {
  assert.deepEqual(QUELLEN.map((q) => q.id), ["platz", "video", "selbst"]);
  assert.equal(quelle({}).id, "platz", "alte Beobachtungen gelten als am Platz");
  assert.equal(amVideo({ quelle: "selbst" }), true);
  assert.equal(pruefeLink("").link, "");
  assert.match(pruefeLink("http://x.de").fehler, /https/);
  assert.match(pruefeLink("javascript:alert(1)").fehler, /https|gültig/);
  assert.equal(pruefeLink(" https://staige.tv/v/1 ").link, "https://staige.tv/v/1");
  assert.equal(leseVideozeit("12:30"), 750);
  assert.equal(leseVideozeit("1:02:03"), 3723);
  assert.equal(leseVideozeit("95"), 5700);
  assert.equal(leseVideozeit("x"), null);
  assert.equal(videozeitText(3723), "1:02:03");
  assert.equal(videozeitText(750), "12:30");
  const spiel = { anpfiff: { h1: 750, h2: 4200 }, videoLink: "https://www.youtube.com/watch?v=abc" };
  assert.equal(videoSekunde(spiel, { abschnitt: "h2", sek: 60 }), 4260);
  assert.equal(videoSekunde(spiel, { abschnitt: "pause1", sek: null }), null);
  assert.equal(videoSekunde({}, { abschnitt: "h1", sek: 5 }), null);
  assert.match(sprungLink(spiel.videoLink, 4260), /t=4260s/);
  assert.equal(sprungLink("https://staige.tv/v/1", 30), "https://staige.tv/v/1", "unbekannter Dienst: kein geratener Parameter");
});

test("Ort aus der Minikarte wird geprüft und ist rückgängig machbar", () => {
  let z = wende(leererZustand(), { op: "markieren", opId: "m", id: "a", rolle: "sr", zeit: { abschnitt: "h1", sek: 5 }, jetztMs: 0 });
  assert.equal(pruefe(z, { op: "ort", opId: "o0", id: "a", ort: { szene: [500, 3], schiri: null } }), "Ort ungültig");
  z = wende(z, { op: "ort", opId: "o1", id: "a", ort: { szene: [80, 20], schiri: [70, 30] } });
  assert.deepEqual(z.ereignisse[0].ort.schiri, [70, 30]);
  z = wende(z, { op: "rueckgaengig", opId: "u1" });
  assert.equal(z.ereignisse[0].ort, null);
});

test("Werkzeug-Auswertung zählt Beobachtungen nach Ort", () => {
  const s = nutzungZusammenfassen([{ spiel: { quelle: "selbst" }, notizen: 1 }, { spiel: {}, notizen: 1 }]);
  assert.equal(s.quellen["Live am Platz"], 1);
  assert.equal(s.quellen["Eigenes Spiel am Video (Selbstbeobachtung)"], 1);
});

test("Diktat startet nur auf Tipp, speichert keine Aufnahme; Bausteine bleiben herauslösbar", () => {
  const diktat = lies("src/beobachten/ui/diktat.js");
  assert.match(diktat, /SpeechRecognition/);
  assert.doesNotMatch(diktat, /MediaRecorder|getUserMedia|Blob/, "keine eigene Aufnahme");
  const live = lies("src/beobachten/ui/live.js");
  assert.match(live, /diktatMoeglich\(\) \? knopf\("diktat"/, "Knopf nur, wenn der Browser es kann");
  for (const datei of ["minikarte.js", "diktat.js"]) {
    assert.doesNotMatch(lies(`src/beobachten/ui/${datei}`), /SchiriRpc|getElementById|localStorage|indexedDB|fetch\(/);
  }
  const ds = lies("datenschutz.html");
  assert.match(ds, /keine Aufnahme/);
  assert.match(ds, /Videozeit beim Anpfiff/);
});
