// Stimmige Szenen im Stellungsspiel (Max' Rückmeldung vom 22.12.2026):
// Verteidiger laufen nicht vom Ball weg, die Mannschaft am Ball läuft Richtung
// gegnerisches Tor, niemand steht zufällig weit weg vom Geschehen, und beim
// Abspielen bewegt sich der Ball.
import test from "node:test";
import assert from "node:assert/strict";
import { erzeugeSzene, bewerte, regeln, karte, deckungsschatten, startIdeal, beschreibung } from "../src/website/stellungsspiel-logik.js";

const LAUFEND = ["Aufbau", "Angriff", "Konter", "Flügel"];
const abst = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const SEEDS = Array.from({ length: 1600 }, (_, i) => 20000 + i * 7);
const szenen = SEEDS.map(erzeugeSzene);

test("jede Szene hat elf gegen elf, alle im Feld", () => {
  for (const s of szenen) {
    assert.equal(s.ang.length, 11, `${s.seed} ${s.art}`);
    assert.equal(s.abw.length, 11, `${s.seed} ${s.art}`);
    for (const b of [...s.ang, ...s.abw]) for (const [x, y] of b) {
      assert.ok(x >= 0 && x <= 105 && y >= 0 && y <= 68, `${s.seed} ${s.art}: Spieler außerhalb (${x}, ${y})`);
    }
  }
});

test("der Ball bewegt sich im laufenden Spiel und im Rudel, und jemand führt ihn", () => {
  for (const s of szenen.filter((s) => LAUFEND.includes(s.art) || s.art === "Rudel")) {
    assert.ok(abst(s.ball[0], s.ball[2]) >= 3, `${s.seed} ${s.art}: Ball steht`);
    if (s.art === "Rudel") continue;
    const naechster = Math.min(...s.ang.map((b) => abst(b[2], s.ball[2])));
    assert.ok(naechster < 2, `${s.seed} ${s.art}: kein Angreifer am Ball`);
  }
});

// Ein Verteidiger in Ballnähe, der sich bewegt, läuft zum Ball, geht mit dem
// Ball mit oder zieht sich torseitig vor dem Ball zum eigenen Tor zurück.
// Vom Ball weg läuft keiner.
function laeuftVomBallWeg(b, ball, ballBahn) {
  const v = [b[2][0] - b[1][0], b[2][1] - b[1][1]], lv = Math.hypot(...v);
  if (lv < .8 || abst(b[2], ball) > 20) return false;
  const w = [ball[0] - b[2][0], ball[1] - b[2][1]], lw = Math.hypot(...w) || 1;
  const zumBall = (v[0] * w[0] + v[1] * w[1]) / (lv * lw);
  const zurueckVorDemBall = v[0] > 0 && b[2][0] > ball[0];
  // Wer in dieselbe Richtung läuft wie der Ball, geht mit dem Spiel mit.
  const bv = [ballBahn[2][0] - ballBahn[1][0], ballBahn[2][1] - ballBahn[1][1]], lb = Math.hypot(...bv);
  const mitDemBall = lb > .5 && (v[0] * bv[0] + v[1] * bv[1]) / (lv * lb) > .8;
  return zumBall < -.2 && !zurueckVorDemBall && !mitDemBall;
}

test("Verteidiger in Ballnähe laufen nicht vom Ball weg", () => {
  for (const s of szenen.filter((s) => LAUFEND.includes(s.art) || s.art === "Rudel")) {
    // Ausgenommen der Foulspieler im Rudel: Er steht am Foulort, also am Ball.
    const weg = s.abw.filter((b) => !b.fest && laeuftVomBallWeg(b, s.ball[2], s.ball));
    assert.equal(weg.length, 0, `${s.seed} ${s.art}: ${weg.length} Verteidiger laufen vom Ball weg`);
  }
});

test("die Mannschaft am Ball läuft Richtung gegnerisches Tor", () => {
  for (const s of szenen.filter((s) => LAUFEND.includes(s.art))) {
    const laufen = s.ang.slice(1).map((b) => b[2][0] - b[1][0]).filter((dx, i) => Math.hypot(dx, s.ang[i + 1][2][1] - s.ang[i + 1][1][1]) > .8);
    const vor = laufen.filter((dx) => dx > -.3).length;
    assert.ok(vor >= laufen.length * .8, `${s.seed} ${s.art}: nur ${vor} von ${laufen.length} laufen nach vorn`);
  }
});

test("im Rudel laufen die Nahen zum Foulort, keiner davon weg", () => {
  for (const s of szenen.filter((s) => s.art === "Rudel")) {
    const zum = [...s.ang, ...s.abw].filter((b) => abst(b[2], s.ort) < 6 && abst(b[1], s.ort) > abst(b[2], s.ort) + 1);
    assert.ok(zum.length >= 3, `${s.seed}: nur ${zum.length} laufen zum Rudel`);
    for (const b of [...s.ang, ...s.abw].filter((b) => !b.fest)) {
      if (abst(b[2], s.ort) < 12) assert.ok(abst(b[2], s.ort) <= abst(b[1], s.ort) + .5, `${s.seed}: läuft vom Rudel weg`);
    }
  }
});

test("Aufstellungen sind geordnet, keiner steht zufällig weit weg", () => {
  for (const s of szenen.filter((s) => LAUFEND.includes(s.art))) {
    const ball = s.ball[2];
    for (const b of s.ang.slice(1)) assert.ok(b[2][0] >= ball[0] - 50, `${s.seed} ${s.art}: Angreifer ${Math.round(ball[0] - b[2][0])} m hinter dem Ball`);
    for (const b of s.abw.slice(1)) assert.ok(b[2][0] >= ball[0] - 40, `${s.seed} ${s.art}: Verteidiger weit vorn im Mittelfeld`);
    if (s.art !== "Konter") {
      // Abwehrkette steht tiefer (näher am eigenen Tor) als das Mittelfeld.
      const kette = s.abw.slice(1, 5).reduce((a, b) => a + b[2][0], 0) / 4;
      const mitte = [5, 6, 7, 10].reduce((a, i) => a + s.abw[i][2][0], 0) / 4;
      assert.ok(kette > mitte + 4, `${s.seed} ${s.art}: Kette nicht hinter dem Mittelfeld`);
    }
    // Der Torwart der verteidigenden Mannschaft steht am tiefsten.
    assert.ok(s.abw.slice(1).every((b) => b[2][0] < s.abw[0][2][0] + .5) || s.torwartRaus, `${s.seed}: Torwart vor seiner Abwehr`);
  }
});

test("Spieler stehen nicht aufeinander", () => {
  for (const s of szenen) {
    const alle = [...s.ang, ...s.abw].filter((b) => !b.fest);
    for (let i = 0; i < alle.length; i++) for (let j = i + 1; j < alle.length; j++) {
      assert.ok(abst(alle[i][2], alle[j][2]) > 1.6, `${s.seed} ${s.art}: zwei Spieler übereinander`);
    }
  }
});

test("Rudel bleibt selten", () => {
  const rudel = szenen.filter((s) => s.art === "Rudel").length;
  assert.ok(rudel / szenen.length < .1, `${rudel} Rudel-Szenen`);
});

// ---------- Deckungsschatten ----------

test("direkt hinter einem Spieler ist die Sicht auf den Ball verdeckt", () => {
  const s = szenen.find((s) => s.art === "Angriff" && !s.allein);
  const ball = s.ball[2];
  // Ein Spieler 8 bis 20 Meter vom Ball, nicht der Ballführer.
  const q = [...s.ang, ...s.abw].map((b) => b[2]).find((p) => abst(p, ball) > 8 && abst(p, ball) < 20);
  const u = [(q[0] - ball[0]) / abst(q, ball), (q[1] - ball[1]) / abst(q, ball)];
  const dahinter = [q[0] + u[0] * 4, q[1] + u[1] * 4];
  const sicht = regeln(s, dahinter).find((r) => r.id === "sicht");
  assert.ok(sicht.wert < 50, `Sicht hinter Spieler noch ${sicht.wert}`);
  const daneben = [q[0] + u[0] * 4 - u[1] * 4, q[1] + u[1] * 4 + u[0] * 4];
  assert.ok(regeln(s, daneben).find((r) => r.id === "sicht").wert > sicht.wert, "seitlich daneben ist die Sicht nicht besser");
  // Die Anzeige bekommt für diesen Spieler einen Schattenkeil.
  assert.ok(deckungsschatten(s).length > 0);
});

test("verdeckte Sicht auf den Ball kostet deutlich Punkte", () => {
  let schlechter = 0, faelle = 0;
  for (const s of szenen.filter((s) => s.art === "Angriff").slice(0, 40)) {
    const ball = s.ball[2];
    for (const q of [...s.ang, ...s.abw].map((b) => b[2]).filter((p) => abst(p, ball) > 9 && abst(p, ball) < 16)) {
      const u = [(q[0] - ball[0]) / abst(q, ball), (q[1] - ball[1]) / abst(q, ball)];
      const dahinter = [q[0] + u[0] * 3.5, q[1] + u[1] * 3.5];
      if (regeln(s, dahinter).find((r) => r.id === "sicht").wert >= 50) continue;
      faelle += 1;
      if (bewerte(s, dahinter).punkte < 70) schlechter += 1;
    }
  }
  assert.ok(faelle > 20 && schlechter === faelle, `${schlechter} von ${faelle} verdeckten Stellen unter 70 Punkten`);
});

test("niemand rennt unrealistisch schnell (höchstens 12 Meter je halbe Szene)", () => {
  // Eine Szene dauert etwa drei Sekunden; 12 Meter in anderthalb Sekunden sind Sprinttempo.
  for (const s of szenen) for (const b of [...s.ang, ...s.abw]) {
    assert.ok(abst(b[0], b[1]) <= 12 && abst(b[1], b[2]) <= 12, `${s.seed} ${s.art}: Spieler zu schnell`);
  }
});

test("im Rudel steht das Spiel nach dem Foul: nur Spieler in der Nähe laufen noch", () => {
  for (const s of szenen.filter((s) => s.art === "Rudel")) {
    assert.ok(abst(s.ball[1], s.ort) < .1, `${s.seed}: Foul nicht in der Mitte der Szene`);
    for (const b of [...s.ang, ...s.abw]) {
      if (abst(b[1], b[2]) > .5) assert.ok(abst(b[2], s.ort) < 6, `${s.seed}: Spieler weit weg läuft nach dem Foul weiter`);
    }
  }
});

// ---------- Rückmeldung vom 22.12. abends ----------

test("im Laufweg eines Spielers zu stehen kostet deutlich Punkte", () => {
  let faelle = 0;
  for (const s of szenen.filter((s) => s.art === "Angriff").slice(0, 30)) {
    for (const b of [...s.ang.slice(1), ...s.abw.slice(1)]) {
      const v = [b[2][0] - b[1][0], b[2][1] - b[1][1]];
      if (Math.hypot(...v) < 2.5 || abst(b[2], s.ball[2]) > 20) continue;
      const vorn = [b[2][0] + v[0] * .6, b[2][1] + v[1] * .6];
      if (vorn[0] < 1 || vorn[0] > 104 || vorn[1] < 1 || vorn[1] > 67) continue;
      const r = regeln(s, vorn).find((r) => r.id === "laufweg");
      assert.ok(r && r.wert < 50, `${s.seed}: Laufweg nicht erkannt`);
      assert.ok(bewerte(s, vorn).punkte < 75, `${s.seed}: im Laufweg noch ${bewerte(s, vorn).punkte} Punkte`);
      faelle += 1;
    }
  }
  assert.ok(faelle > 10);
});

test("der Blickwinkel zum Assistenten zählt nur auf seiner Seite", () => {
  for (const s of szenen.filter((s) => ["Aufbau", "Angriff"].includes(s.art) && !s.allein).slice(0, 60)) {
    const ball = s.ball[2], arY = ball[0] > 52.5 ? 70.6 : -2.6;
    const hat = regeln(s, [ball[0] - 8, 34]).some((r) => r.id === "blick");
    if (Math.abs(ball[1] - arY) >= 30) assert.ok(!hat, `${s.seed}: Blickregel auf der fernen Seite`);
  }
});

test("Flügel: der beste Platz klebt nie an der Seitenlinie", () => {
  for (const s of szenen.filter((s) => s.art === "Flügel").slice(0, 40)) {
    const best = karte(s, 2).best.p;
    assert.ok(Math.min(best[1], 68 - best[1]) >= 9, `${s.seed}: bester Platz an der Seitenlinie`);
  }
});

test("der beste Platz ist vom guten Startplatz aus in der Zeit erreichbar", () => {
  for (const s of szenen.filter((s) => ["Aufbau", "Angriff", "Konter", "Flügel"].includes(s.art)).slice(0, 40)) {
    const best = karte(s, 2).best;
    if (best.punkte < 85) continue;
    // Die Regel läuft nach der Grenze weich aus; ein, zwei Meter drüber sind noch gut.
    const reicht = Math.max(10, .6 * abst(s.ball[0], s.ball[2]) + 4);
    assert.ok(abst(best.p, startIdeal(s, best.p)) <= reicht + 3, `${s.seed} ${s.art}: bester Platz zu weit vom Start`);
  }
});

test("jede Szene hat eine Beschreibung über dem Feld", () => {
  for (const s of szenen.slice(0, 40)) assert.match(beschreibung(s), /^\S.{8,}/);
});

// ---------- Strafstoß und Tumult ----------

test("Strafstoß: Assistent an der Strafraumlinie gibt volle Punkte, an der Seitenlinie nicht", async () => {
  const { bewerteAssistent } = await import("../src/website/stellungsspiel-logik.js");
  const s = szenen.find((s) => s.art === "Strafstoß");
  assert.equal(s.ar2Innen, true);
  assert.equal(bewerteAssistent(105, s.ar2, true, true), 100);
  assert.ok(bewerteAssistent(105, s.ar2, false, true) <= 40);
  // Beim Eckstoß gehört er an die Eckfahne: innen ist falsch.
  const e = szenen.find((s) => s.art === "Eckstoß");
  assert.ok(bewerteAssistent(105, e.ar2, true, !!e.ar2Innen) <= 40);
});

test("Rudel: der nähere Assistent darf aufs Feld", async () => {
  const { naeherAssistent } = await import("../src/website/stellungsspiel-logik.js");
  for (const s of szenen.filter((s) => s.art === "Rudel").slice(0, 20)) {
    const k = naeherAssistent(s), y = { ar1: -2.6, ar2: 70.6 };
    const anderer = k === "ar1" ? "ar2" : "ar1";
    assert.ok(abst(s.ort, [s[k], y[k]]) <= abst(s.ort, [s[anderer], y[anderer]]));
  }
});

// ---------- Rückmeldung vom 22.12., 21 Uhr ----------

test("ohne Assistenten: 12 Meter neben der Abseitshöhe ist kein Fehler", () => {
  for (const s of szenen.filter((s) => s.allein && ["Angriff", "Flügel"].includes(s.art) && s.ball[2][0] > 72 && s.ball[2][0] < 90).slice(0, 20)) {
    const p = [s.abseitslinie - 12, s.ball[2][1] < 34 ? 40 : 28];
    const r = regeln(s, p).find((r) => r.id === "abseits");
    assert.ok(r.wert >= 90 && r.weich, `${s.seed}: Abseitsregel zu streng (${r.wert})`);
  }
});

test("der beste Platz verlangt keinen Weg quer durchs Spiel", () => {
  for (const s of szenen.filter((s) => ["Aufbau", "Angriff", "Konter", "Flügel"].includes(s.art)).slice(0, 40)) {
    const best = karte(s, 2).best;
    if (best.punkte < 85) continue;
    const r = regeln(s, best.p).find((r) => r.id === "erreichbar");
    assert.ok(r.wert > 50, `${s.seed} ${s.art}: Weg zum besten Platz quer durchs Spiel oder zu weit`);
  }
});

test("Spiel am Strafraum: nah dran vor dem Strafraum ist erlaubt, nur nicht zwischen Ball und Tor", () => {
  let geprueft = 0;
  for (const s of szenen.filter((s) => ["Angriff", "Flügel"].includes(s.art) && s.ball[2][0] > 76 && s.ball[2][0] < 88).slice(0, 20)) {
    const ball = s.ball[2], seitlich = [ball[0] - 4, ball[1] + (ball[1] < 34 ? 9 : -9)];
    if (Math.abs(seitlich[1] - 34) >= 13) continue;
    assert.equal(regeln(s, seitlich).find((r) => r.id === "zone").wert, 100, `${s.seed}: seitlich vom Ball vor dem Strafraum bestraft`);
    const davor = [ball[0] + (105 - ball[0]) * .3, ball[1] + (34 - ball[1]) * .3];
    if (davor[0] <= 88.5 && Math.abs(davor[1] - 34) < 13) assert.equal(regeln(s, davor).find((r) => r.id === "zone").wert, 0, `${s.seed}: Schussbahn nicht erkannt`);
    geprueft += 1;
  }
  assert.ok(geprueft > 3);
});
