// ============================================================
//  Stellungsspiel: Szenen erzeugen und Positionen bewerten
// ------------------------------------------------------------
//  Prototyp vom 20./21.12.2026, für die Testphase auf testphase.html.
//  Szenen entstehen aus Regeln (keine Handarbeit), jede Bewertungsregel
//  nennt ihre Quelle und sagt, ob die genaue Zahl von uns stammt.
//  Max' Rückmeldungen (Szenen 400699, 400712, 400725, 400738) sind in
//  docs/konzept-tagesspiel-vereinfachung-uhr.md festgehalten.
//  Ändert sich eine Regel, REGELSTAND hochzählen: Rückmeldungen werden
//  mit diesem Stand gespeichert.
// ============================================================

export const REGELSTAND = "2026-12-21";

// Stellungsspiel: Szenen erzeugen und Positionen nach DFB-Grundsätzen bewerten.
// Gerechnet wird immer so, als greife das Team nach rechts an (Tor bei x = 105).
// Die Anzeige dreht die Szene bei Bedarf um 180 Grad.

const mix = (a, b, t) => a + (b - a) * t;
const klemme = (v, a, b) => Math.min(b, Math.max(a, v));
const abst = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function zufall(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ---------- Quellen ----------
const Q = {
  lb116: "Lehrbrief 116, vorgestellt in der Schiri-Zeitung 4/2024, S. 16",
  lb61: "Lehrbrief 61, Schiri-Zeitung 4/2015, S. 24–26",
  lb69: "Lehrbrief 69, Schiri-Zeitung 6/2016, S. 24–26",
  kreis: "Lehrbrief „Der Schiedsrichter im Kreis und Bezirk“, Schiri-Zeitung 1/2019, S. 17",
  lb109: "Lehrbrief 109, Schiri-Zeitung 3/2023, S. 24–25",
  kvf: "Lehrmaterial KVF Meißen (Stellungsspiel bei Standards)",
  regel11: "Regel 11 und Lehrbrief 61: Höhe des vorletzten Verteidigers oder des Balls",
  ifab: "IFAB-Spielregeln, Praktische Hinweise für Schiedsrichter",
  zonen: "DFB-Hilfestellung mit drei Längszonen (Fundstelle wird noch ergänzt)",
  praxis: "Rückmeldung aus der Schiri-Praxis zum Prototyp",
};

// Die Diagonale des Schiris: von Strafraumecke zu Strafraumecke, gegenüber den
// Assistenten (ar1 oben links, ar2 unten rechts).
const DIAGONALE = [[16.5, 54], [88.5, 14]];

// ---------- Szenen ----------
// Spielerbahn: drei Punkte (Start, Mitte, Ende).
const bahn = (ende, dx, dy) => { const s = [ende[0] - dx, ende[1] - dy]; return [s, [mix(s[0], ende[0], .5), mix(s[1], ende[1], .5) + dy * .2], ende]; };
const steht = p => [p, p, p];

// Assistentenhöhe nach Regel 11. ar1 läuft in der linken Hälfte, ar2 in der rechten.
// Torwart zählt mit. Steht kein vorletzter Verteidiger in der Hälfte: Mittellinie.
function assistentenHoehe(ang, abw, ball) {
  const rechts = abw.map(p => p[0]).sort((a, b) => b - a);   // verteidigt rechts
  const links = ang.map(p => p[0]).sort((a, b) => a - b);    // verteidigt links
  const ar2 = klemme(Math.max(rechts[1] ?? 52.5, ball[0]), 52.5, 105);
  const ar1 = klemme(Math.min(links[1] ?? 52.5, ball[0]), 0, 52.5);
  return {ar1, ar2};
}

const ARTEN = ["Aufbau", "Angriff", "Konter", "Flügel", "Rudel", "Eckstoß", "Freistoß", "Strafstoß"];

function erzeugeSzene(seed) {
  const r = zufall(seed), z = (a, b) => a + r() * (b - a);
  const art = ARTEN[seed % ARTEN.length];
  const allein = r() < .35;                  // ohne neutrale Assistenten
  const dreh = r() < .5;
  const s = {seed, art, allein, dreh, ang: [], abw: [], ball: null, zusatz: []};
  const A = s.ang, V = s.abw;

  if (art === "Aufbau") {
    const bx = z(28, 50), by = z(10, 58);
    A.push(steht([z(2, 5), 34]));
    A.push(bahn([bx - 1, by], z(3, 7), z(-3, 3)));
    [[bx - z(8, 14), klemme(by + z(10, 18), 5, 63)], [bx - z(8, 14), klemme(by - z(10, 18), 5, 63)],
     [bx + z(8, 16), klemme(by + z(-6, 6), 5, 63)], [bx + z(14, 22), klemme(68 - by + z(-6, 6), 5, 63)],
     [z(60, 70), z(12, 56)]].forEach(p => A.push(bahn(p, z(2, 6), z(-3, 3))));
    V.push(steht([z(100, 103), 34]));
    const kette = z(62, 72);
    [14, 27, 41, 54].forEach(y => V.push(bahn([kette + z(-2, 2), y + (by - 34) * .3], z(-3, 1), 0)));
    [-1, 1].forEach(sg => V.push(bahn([bx + z(9, 15), klemme(by + sg * z(5, 12), 4, 64)], z(-2, 2), z(-2, 2))));
    s.ball = bahn([bx, by], z(3, 7), z(-3, 3));
  } else if (art === "Angriff" || art === "Konter" || art === "Flügel") {
    let bx, by;
    if (art === "Angriff") { bx = z(62, 90); by = z(8, 60); }
    if (art === "Konter") { bx = z(58, 80); by = z(12, 56); }
    if (art === "Flügel") { bx = z(94, 102.5); by = r() < .5 ? z(2.5, 7) : z(61, 65.5); }
    const torwartRaus = art !== "Flügel" && r() < .25;
    const linie = art === "Konter" ? klemme(bx + z(-2, 3), 60, 92) : klemme(bx + z(2, 12), 66, 99);
    const lauf = art === "Konter" ? z(14, 22) : z(4, 10);
    A.push(steht([z(1.5, 4), 34]));
    A.push(bahn([bx - 1.2, by], lauf, z(-3, 3)));
    if (art === "Konter") {
      V.push(steht([torwartRaus ? z(84, 90) : z(100, 103.5), 34 + z(-6, 6)]));
      V.push(bahn([bx - z(.5, 2.5), by + (by < 34 ? 1.6 : -1.6)], lauf * z(.85, 1), z(-2, 2)));  // Verfolger
      V.push(bahn([bx + z(8, 16), klemme(34 + z(-10, 10), 6, 62)], z(6, 10), 0));
      [z(40, 55), z(35, 50)].forEach(x => V.push(bahn([x, z(10, 58)], z(8, 14), z(-3, 3))));
      A.push(bahn([bx - z(10, 20), klemme(68 - by + z(-8, 8), 6, 62)], z(14, 20), z(-3, 3)));
      A.push(bahn([z(40, 50), z(15, 53)], z(4, 8), 0));
    } else {
      V.push(steht([torwartRaus ? z(82, 90) : z(100, 103.5), 34 + (by - 34) * .15]));
      const versch = (by - 34) * .35;
      [14, 27, 41, 54].forEach(y => V.push(bahn([linie + z(-1.8, 1.8), klemme(y + versch + z(-2, 2), 3, 65)], z(2, 6), z(-2, 2))));
      [-1, 1].forEach(sg => V.push(bahn([Math.min(bx + z(1, 7), 103), klemme(by + sg * z(4, 10), 2, 66)], z(1, 4), z(-2, 2))));
      const ziele = art === "Flügel"
        ? [[z(92, 99), z(28, 40)], [z(88, 95), z(22, 46)], [z(80, 87), 34 + z(-10, 10)]]
        : [[linie + z(-4, 2.5), klemme(by - 18, 4, 64)], [linie + z(-4, 2.5), 34 + z(-6, 6)], [linie + z(-4, 2.5), klemme(by + 18, 4, 64)]];
      ziele.forEach(p => A.push(bahn(p, z(4, 10), z(-3, 3))));
      [-1, 1].forEach(sg => A.push(bahn([bx - z(9, 20), klemme(by + sg * z(8, 14), 4, 64)], z(3, 8), z(-3, 3))));
      A.push(bahn([z(40, 58), 34 + z(-12, 12)], z(3, 6), 0));
    }
    s.ball = bahn([bx, by], lauf, z(-3, 3));
    s.torwartRaus = torwartRaus;
  } else if (art === "Rudel") {
    const ox = z(30, 85), oy = z(12, 56);
    A.push(steht([z(1.5, 4), 34])); V.push(steht([z(100, 103.5), 34]));
    for (let i = 0; i < 3; i++) A.push(bahn([ox + z(-2.5, 2.5), oy + z(-2.5, 2.5)], z(-8, 8), z(-6, 6)));
    for (let i = 0; i < 3; i++) V.push(bahn([ox + z(-2.5, 2.5), oy + z(-2.5, 2.5)], z(-8, 8), z(-6, 6)));
    for (let i = 0; i < 4; i++) A.push(steht([z(15, 90), z(5, 63)]));
    for (let i = 0; i < 4; i++) V.push(steht([z(15, 95), z(5, 63)]));
    s.ball = steht([ox + z(-4, 4), oy + z(-4, 4)]);
    s.ort = [ox, oy];
  } else if (art === "Eckstoß") {
    const unten = r() < .5, cy = unten ? 67.6 : .4;
    A.push(steht([z(10, 25), 34]));
    A.push(steht([104.4, cy]));
    [[z(97, 101), z(28, 33)], [z(94, 99), z(34, 40)], [z(92, 97), z(24, 30)], [z(89, 93), z(36, 44)], [z(86, 89), 34 + z(-5, 5)], [z(70, 80), z(15, 53)], [z(50, 56), 34 + z(-10, 10)]].forEach(p => A.push(bahn(p, z(-3, 3), z(-3, 3))));
    V.push(steht([103.5, 34 + (unten ? 2 : -2)]));
    [[z(98, 102), z(29, 34)], [z(96, 100), z(34, 39)], [z(93, 98), z(26, 31)], [z(91, 95), z(37, 43)], [z(88, 92), 34 + z(-4, 4)], [103, unten ? 37.5 : 30.5], [z(80, 87), z(20, 48)], [z(75, 85), z(15, 53)], [z(60, 70), 34 + z(-10, 10)]].forEach(p => V.push(bahn(p, z(-2, 2), z(-2, 2))));
    s.ball = steht([104.5, unten ? 67.5 : .5]);
    s.eckeUnten = unten;
  } else if (art === "Freistoß") {
    const bx = z(72, 84), by = z(18, 50);
    const zum = [105 - bx, 34 - by], l = Math.hypot(...zum), e = [zum[0] / l, zum[1] / l];
    A.push(steht([z(10, 25), 34]));
    A.push(steht([bx - 1.2, by]));
    [[z(88, 96), z(20, 30)], [z(88, 96), z(38, 48)], [z(86, 92), 34 + z(-4, 4)], [bx - z(6, 12), by + z(-10, 10)], [z(55, 65), z(15, 53)]].forEach(p => A.push(steht(p)));
    V.push(steht([z(101, 103.5), 34]));
    const mauer = [bx + e[0] * 9.15, by + e[1] * 9.15];
    for (let i = -1.5; i <= 1.5; i++) V.push(steht([mauer[0] - e[1] * i * .9, mauer[1] + e[0] * i * .9]));
    [[z(90, 95), z(22, 30)], [z(90, 95), z(38, 46)], [z(92, 97), 34 + z(-3, 3)], [z(80, 87), z(10, 58)]].forEach(p => V.push(steht(p)));
    s.ball = steht([bx, by]);
    s.mauer = mauer; s.richtungTor = e;
  } else { // Strafstoß
    A.push(steht([z(10, 25), 34]));
    A.push(steht([92.2, 34]));
    [[z(84, 88), z(22, 30)], [z(84, 88), z(38, 46)], [z(82, 87), 34 + z(-3, 3)], [z(70, 80), z(15, 53)]].forEach(p => A.push(steht(p)));
    V.push(steht([105, 34]));
    [[z(84, 88), z(20, 26)], [z(84, 88), z(42, 48)], [z(82, 87.5), z(28, 32)], [z(82, 87.5), z(36, 40)], [z(70, 80), z(15, 53)]].forEach(p => V.push(steht(p)));
    s.ball = steht([94, 34]);
  }
  fertig(s);
  return s;
}

const ende = liste => liste.map(b => b[2]);

function fertig(s) {
  const ball = s.ball[2];
  Object.assign(s, assistentenHoehe(ende(s.ang), ende(s.abw), ball));
  if (s.art === "Strafstoß") s.ar2 = 105;          // auf der Torlinie
  if (s.art === "Eckstoß") s.ar2 = 105;            // an der Eckfahne / Torlinie
  // Richtung des Spiels für den Blickwinkel
  const [b0, , b2] = s.ball;
  const d = [b2[0] - b0[0], b2[1] - b0[1]], l = Math.hypot(...d);
  s.richtung = l > 2 ? [d[0] / l, d[1] / l] : [1, 0];
  s.bewegt = l > 2;
  // Vorletzter Verteidiger (für allein: Abseits selbst erlaufen)
  const xs = ende(s.abw).map(p => p[0]).sort((a, b) => b - a);
  s.abseitslinie = Math.max(xs[1], ball[0]);
}

// ---------- Bewertung ----------
// Jede Regel gibt einen Wert 0–100, einen Text und die Quelle zurück.
// art: "dfb" = Grundsatz steht so im DFB-Material, "zahl" = der Grundsatz
// ist belegt, die genaue Zahl haben wir gewählt.
// weich: true = kostet Punkte, kippt aber nicht die ganze Wertung.
const rampe = (v, null0, voll0, voll1, null1) => v <= null0 || v >= null1 ? 0 : v < voll0 ? (v - null0) / (voll0 - null0) * 100 : v <= voll1 ? 100 : (null1 - v) / (null1 - voll1) * 100;
// Nur nach oben begrenzt: bis "voll" 100, ab "null" 0.
const hoechstens = (v, voll, null1) => v <= voll ? 100 : v >= null1 ? 0 : (null1 - v) / (null1 - voll) * 100;

function aufSegment(p, a, b) {
  const v = [b[0] - a[0], b[1] - a[1]], w = [p[0] - a[0], p[1] - a[1]];
  const t = klemme((w[0] * v[0] + w[1] * v[1]) / (v[0] * v[0] + v[1] * v[1] || 1), 0, 1);
  return abst(p, [a[0] + v[0] * t, a[1] + v[1] * t]);
}

function regeln(s, p) {
  const ball = s.ball[2], out = [];
  const dB = abst(p, ball);
  const spieler = [...ende(s.ang), ...ende(s.abw)];
  const naechster = Math.min(...spieler.map(q => abst(p, q)));

  out.push({id: "weg", name: "Keinem im Weg", gew: 10, wert: rampe(naechster, .8, 2.2, 999, 1e9),
    text: "Gut zwei Meter Platz zu jedem Spieler, sonst stehst du im Laufweg.", quelle: Q.lb116, art: "dfb"});

  if (s.art === "Rudel") {
    out.push({id: "rudel", name: "Sofort hin", gew: 90, wert: rampe(dB, -1, 0, 6, 18),
      text: "Bei Rudelbildung verlässt du die Diagonale und bist schnell und nah vor Ort, um zu beruhigen. Bis 6 Meter gilt als nah.", quelle: Q.lb69 + "; " + Q.kreis, art: "zahl", zahl: "bis 6 Meter"});
    return out;
  }

  if (s.art === "Eckstoß") {
    // Mit Team: Seite gegenüber dem Assistenten (der steht unten an der
    // Torlinie). Allein: Seite gegenüber der Eckfahne. Jeweils eingerückt.
    const oben = s.allein ? s.eckeUnten : true;
    const ziel = [88, oben ? 21 : 47];
    out.push({id: "ecke", name: "Strafraumecke, etwas eingerückt", gew: 70, wert: rampe(abst(p, ziel), -1, 0, 4, 13),
      text: (s.allein ? "Allein beim Eckstoß auf die Seite gegenüber der Eckfahne: Du siehst das Gedränge von vorn und seitlich und kommst schnell weg, wenn gekontert wird." : "Mit Team auf die Seite gegenüber dem Assistenten. Der Assistent achtet an der Torlinie auf Aus und Tor, du auf den Strafraum.") + " Nicht genau aufs Strafraumeck, sondern ein paar Meter eingerückt: Vom Eck aus verdecken dir die Spieler am Strafraumrand die Sicht.",
      quelle: Q.kvf + "; " + Q.lb109 + "; " + Q.praxis, art: "zahl", zahl: "etwa 7 Meter vom Strafraumeck zur Mitte hin"});
    out.push({id: "grundlinie", name: "Nicht auf der Grundlinie", gew: 20, wert: p[0] > 100.5 ? 0 : 100,
      text: "Die Position auf der Grundlinie hilft nur beim seltenen Aus, dafür sieht man den Strafraum schlecht.", quelle: Q.lb109, art: "dfb"});
    return out;
  }

  if (s.art === "Strafstoß") {
    const ziel = [89.5, 22];
    out.push({id: "elfer", name: "Seitlich am Strafraum", gew: 90, wert: rampe(abst(p, ziel), -1, 0, 4, 13),
      text: "Seitlich hinter dem Schützen am Strafraum, etwa auf Höhe der Strafraumlinie: Du siehst Schützen, Torwart und wer zu früh in den Strafraum läuft. Der Assistent achtet auf der Torlinie auf den Torwart und darauf, ob der Ball drin ist.", quelle: Q.kvf + "; " + Q.lb109 + "; " + Q.ifab, art: "dfb"});
    return out;
  }

  if (s.art === "Freistoß") {
    const e = s.richtungTor, n = [e[1], -e[0]];              // Normale, zeigt nach oben bei Schuss nach rechts
    const rel = [p[0] - ball[0], p[1] - ball[1]];
    const laengs = rel[0] * e[0] + rel[1] * e[1], quer = rel[0] * n[0] + rel[1] * n[1];
    const weg = s.allein ? 0 : (quer > 0 ? 100 : 30);         // weg vom Assistenten unten rechts
    out.push({id: "fs-hoehe", name: "Zwischen Ball und Mauer", gew: 45, wert: rampe(laengs, -4, 2, 10, 16),
      text: "Auf Höhe zwischen Ball und Mauer: Du siehst die Ausführung, den Abstand der Mauer und den Raum dahinter.", quelle: Q.kvf + "; " + Q.lb109, art: "dfb"});
    out.push({id: "fs-seite", name: "Seitlich, nicht in der Schussbahn", gew: 45, wert: Math.min(rampe(Math.abs(quer), 1.5, 5, 13, 22), s.allein ? 100 : weg),
      text: s.allein ? "Seitlich versetzt, nicht in der Schussbahn. Ohne Assistenten musst du danach auch Abseits selbst sehen." : "Seitlich versetzt auf der Seite weg vom Assistenten: Er hat die Abseitslinie, du den Rest.", quelle: Q.kvf + "; " + Q.lb109, art: "zahl", zahl: "5 bis 13 Meter neben der Schusslinie"});
    return out;
  }

  // ---------- Laufendes Spiel: Aufbau, Angriff, Konter, Flügel ----------
  const aktiverAR = ball[0] > 52.5 ? [s.ar2, 70.6] : [s.ar1, -2.6];
  const ballRand = Math.min(ball[1], 68 - ball[1]);

  out.push({id: "abstand", name: "Nah, aber nicht zu nah", gew: 20, wert: rampe(dB, 5, 10, 18, 28),
    text: dB > 18 ? "Zu weit weg: Aus der Entfernung wirkt eine Entscheidung nicht glaubwürdig, und Details im Zweikampf gehen verloren." : dB < 10 ? "Sehr nah: Der Blick wird eng (nur Füße, kein Oberkörper), und du stehst schnell im Weg." : "Nah genug für Präsenz und Akzeptanz, weit genug für den Überblick.",
    quelle: Q.lb116 + "; " + Q.lb69, art: "zahl", zahl: "10 bis 18 Meter zum Ball"});

  // Freie Sicht auf Ball und Zweikampf: kein Spieler direkt auf der Sichtlinie.
  // Ziele: der Ball und die zwei Spieler am Ball (der Zweikampf). Wer selbst
  // direkt am Ziel steht, gehört zum Pulk und zählt nicht als Verdeckung.
  const ziele = [ball, ...spieler.filter(q => abst(q, ball) < 4).sort((a, b) => abst(a, ball) - abst(b, ball)).slice(0, 2)];
  const verdecktVon = zl => spieler.some(q => {
    if (q === zl || abst(q, zl) < 2.5 || abst(q, p) < 1.5) return false;
    const v = [zl[0] - p[0], zl[1] - p[1]], w = [q[0] - p[0], q[1] - p[1]], ll = v[0] * v[0] + v[1] * v[1] || 1;
    const t = (w[0] * v[0] + w[1] * v[1]) / ll;
    return t > .08 && t < .92 && aufSegment(q, p, zl) < 1.1;
  });
  const anteilVerdeckt = ziele.filter(verdecktVon).length / ziele.length;
  out.push({id: "sicht", name: "Freie Sicht auf Ball und Zweikampf", gew: 18, wert: anteilVerdeckt === 0 ? 100 : anteilVerdeckt < .5 ? 65 : 25,
    text: anteilVerdeckt === 0 ? "Zwischen dir und dem Zweikampf steht niemand." : "Zwischen dir und dem Zweikampf steht ein Spieler. Ein paar Schritte zur Seite und du siehst wieder alles.",
    quelle: Q.lb116 + "; " + Q.lb61, art: "dfb"});

  // Ohne Assistenten im letzten Drittel geht die Abseitslinie vor: Dann darf
  // man auch neben oder leicht vor dem Ball stehen.
  const abseitsVorrang = s.allein && ball[0] > 70 && ball[0] <= 92;
  if (s.bewegt) {
    const v = [p[0] - ball[0], p[1] - ball[1]], l = Math.hypot(...v) || 1;
    const cos = -(v[0] * s.richtung[0] + v[1] * s.richtung[1]) / l;   // 1 = genau dahinter
    const winkel = Math.acos(klemme(cos, -1, 1)) * 180 / Math.PI;      // 0 = dahinter, 180 = davor
    const bis = abseitsVorrang ? 135 : 105;
    if (ball[0] <= 90) out.push({id: "seite", name: "Seitlich zum Ball", gew: 16, wert: rampe(winkel, 10, 30, bis, bis + 35),
      text: winkel < 30 ? "Du läufst fast direkt hinter dem Zweikampf. So sieht man ein Halten am Oberkörper nicht (Beispiel im Lehrbrief: übersehene Notbremse trotz Nähe)." : winkel > bis ? "Du stehst vor dem Ball, also dort, wo das Spiel hinläuft. Du musst gleich ausweichen und siehst den Zweikampf von vorn verdeckt." : "Seitlich zum Ball: Du siehst den Zweikampf von der Seite.",
      quelle: Q.lb116 + "; " + Q.lb61, art: "zahl", zahl: `30 bis ${bis} Grad zur Laufrichtung`});
    // Mit dem Spiel gehen: nicht weit hinter dem Ball, sonst muss man sprinten.
    // Ist der Ball schon an der Grundlinie, kommt als Nächstes die Flanke: Dann
    // zählt die Position am Strafraum, nicht das Mitlaufen.
    // Bei schnellem Spiel (Konter) darf man etwas weiter zurück sein.
    const lang = v[0] * s.richtung[0] + v[1] * s.richtung[1];
    const tempo = abst(s.ball[0], s.ball[2]);                 // Meter in der Szene (etwa 3 Sekunden)
    const zurueck = Math.round(6 + Math.max(0, tempo - 8) * .5);
    const vorBis = abseitsVorrang ? 14 : 8;
    if (ball[0] <= 90) out.push({id: "mit", name: "Mit dem Spiel", gew: 18, wert: rampe(lang, -zurueck - 12, -zurueck, vorBis, vorBis + 8),
      text: lang < -zurueck ? "Du bist zu weit hinter dem Ball. Das Spiel läuft von dir weg, du musst sprinten, um wieder nah dran zu sein." : lang > vorBis ? "Du bist dem Spiel weit voraus." : "Du orientierst dich in Spielrichtung und bleibst ohne Sprint nah dran.",
      quelle: Q.lb116 + "; " + Q.praxis, art: "zahl", zahl: `hier höchstens ${zurueck} Meter hinter dem Ball, gemessen in Spielrichtung (6 Meter, bei schnellem Spiel mehr)`});
  }

  // Nicht hinter der Abwehr: Wer tiefer steht als der vorletzte Verteidiger
  // (bzw. der Ball), steht vor dem Spiel und bekommt Konter in den Rücken.
  const vorn = Math.max(s.abseitslinie, ball[0]);
  const tiefe = p[0] - vorn;
  out.push({id: "tiefe", name: "Nicht hinter der Abwehr", gew: 14, wert: hoechstens(tiefe, 2, 9),
    text: tiefe > 2 ? "Du stehst tiefer als die Abwehr, also zwischen Abwehr und Torwart. Dort bist du im Weg, siehst das Spiel von vorn und ein Konter läuft dir in den Rücken." : "Du bleibst auf Höhe der Abwehr oder dahinter und hast das Spiel vor dir.",
    quelle: Q.lb61 + "; " + Q.lb116, art: "zahl", zahl: "höchstens 2 Meter tiefer als der vorletzte Verteidiger"});

  const passziele = ende(s.ang).slice(2).filter(q => abst(q, ball) < 38);
  const pass = passziele.length ? Math.min(...passziele.map(q => aufSegment(p, ball, q))) : 99;
  out.push({id: "pass", name: "Nicht in Passwegen", gew: 12, wert: rampe(pass, 1, 3.5, 999, 1e9),
    text: "Nicht zwischen Ball und anspielbaren Mitspielern stehen, sonst störst du den Spielaufbau oder wirst angeschossen.", quelle: Q.lb69, art: "dfb"});

  const imStrafraum = p[0] > 88.5 && p[1] > 13.84 && p[1] < 54.16;
  const vorDemTor = p[0] > 74 && p[0] <= 88.5 && Math.abs(p[1] - 34) < 13;
  out.push({id: "zone", name: imStrafraum ? "Nicht in den Strafraum" : "Raum vor dem Strafraum frei", gew: 12, wert: imStrafraum ? 10 : vorDemTor ? 0 : 100,
    text: imStrafraum ? "Im Strafraum stehst du in der Flugbahn von Flanken und Schüssen. " + (s.allein ? "Bleib an der Strafraumgrenze und schau von dort hinein." : "Den Blick von der Torlinie hat der Assistent; du brauchst den anderen Blick, von der Strafraumgrenze.") : "Den Raum direkt vor dem Strafraum meiden: Dort laufen Spieler, Pässe und Schüsse.",
    quelle: Q.lb61 + "; " + Q.kreis + "; " + Q.praxis, art: "dfb"});

  // Drei Längszonen: Zone 1 an der Seitenlinie, Zone 2 Halbfeld, Zone 3 Mitte.
  const rand = Math.min(p[1], 68 - p[1]);
  const zoneNr = rand < 9 ? 1 : Math.abs(p[1] - 34) < 7 ? 3 : 2;
  const kritisch = zoneNr === 1 && ball[0] > 60 && ballRand < 15 && (p[1] < 34) === (ball[1] < 34);
  out.push({id: "laengszone", name: ["", "Zone 1: Seitenlinie", "Zone 2: Halbfeld", "Zone 3: Mitte"][zoneNr], gew: 14,
    wert: zoneNr === 2 || kritisch ? 100 : zoneNr === 3 ? 60 : 45, weich: zoneNr === 3,
    text: zoneNr === 2 ? "Zone 2 zwischen Seitenlinie und Mitte: Hier stehst du am häufigsten. Von hier erreichst du beide Seiten und beide Strafräume am schnellsten." : zoneNr === 1 ? (kritisch ? "An die Seitenlinie nur in kritischen Situationen, wie hier mit dem Ball tief auf deiner Seite." : "Direkt an der Seitenlinie: Wenn das Spiel die Seite wechselt, ist der Weg sehr weit. Dorthin nur in kritischen Situationen.") : "In der Mitte läuft der Ball am häufigsten durch. Dort stehst du schnell im Weg, besser etwas zur Seite (Zone 2). Das kostet Punkte, ist aber kein grober Fehler.",
    quelle: Q.zonen, art: "zahl", zahl: "Zone 1 = die äußeren 9 Meter, Zone 3 = 7 Meter links und rechts der Mittelachse"});

  if (s.allein) {
    const imDrittel = ball[0] > 70;
    const anGrundlinie = ball[0] > 92;
    out.push({id: "abseits", name: imDrittel ? "Abseits selbst sehen" : "Spiel vor dir", gew: 20,
      wert: imDrittel && !anGrundlinie ? rampe(Math.abs(p[0] - s.abseitslinie), -1, 0, 6, 15) : 100,
      text: anGrundlinie ? "Der Ball ist an der Grundlinie, damit gibt es kaum noch Abseits. Jetzt zählt der Blick in den Strafraum." : imDrittel ? "Ohne neutrale Assistenten musst du Abseits selbst beurteilen und dafür nah an die Höhe des vorletzten Verteidigers. Vereinsassistenten zeigen normalerweise nur Aus an." : "Ohne Assistenten: das Spiel immer vor dir, nie den Rücken zuwenden.",
      quelle: Q.kreis + "; " + Q.lb61, art: imDrittel && !anGrundlinie ? "zahl" : "dfb", zahl: "höchstens 6 Meter neben der Abseitslinie"});
  } else {
    // Der Assistent hat eine feste Position (Höhe vorletzter Verteidiger an der
    // Seitenlinie). Der Schiri ergänzt ihn mit einem anderen Blickwinkel.
    const v1 = [p[0] - ball[0], p[1] - ball[1]], v2 = [aktiverAR[0] - ball[0], aktiverAR[1] - ball[1]];
    const wB = Math.acos(klemme((v1[0] * v2[0] + v1[1] * v2[1]) / ((Math.hypot(...v1) || 1) * (Math.hypot(...v2) || 1)), -1, 1)) * 180 / Math.PI;
    out.push({id: "blick", name: "Anderer Blickwinkel als der Assistent", gew: 20, wert: rampe(wB, 20, 60, 181, 1e9),
      text: wB < 60 ? "Du schaust aus fast derselben Richtung wie der Assistent. Was er nicht sieht, siehst du dann auch nicht." : "Du schaust aus einer anderen Richtung als der Assistent. Zusammen seht ihr die Szene von zwei Seiten.",
      quelle: Q.lb69 + "; " + Q.ifab + "; " + Q.praxis, art: "zahl", zahl: "mindestens 60 Grad Unterschied zum Blick des Assistenten auf den Ball"});
    // Die Diagonale gilt im Spielaufbau und im Mittelfeld. Im letzten Drittel
    // und an der Eckfahne löst sich der Schiri davon (dann zählen die anderen Regeln).
    if (ball[0] >= 20 && ball[0] <= 85) {
      // Flexibel: Je weiter der Ball von der Diagonale weg ist, desto weiter
      // geht der Schiri mit (die Hälfte dieses Abstands zusätzlich).
      const dDiag = aufSegment(p, ...DIAGONALE);
      const spiel = Math.round(9 + .5 * aufSegment(ball, ...DIAGONALE));
      out.push({id: "diagonale", name: "Nahe der Diagonale", gew: 16, wert: rampe(dDiag, -1, 0, spiel, spiel + 11),
        text: dDiag > spiel ? "Du bist weit weg von der Diagonale (gestrichelte Linie). Von dort ist der Weg zu den Strafräumen länger, und du verlierst die Assistenten aus dem Blick." : "Grundlage ist die Diagonale von Strafraumecke zu Strafraumecke, gegenüber den Assistenten. Sie ist flexibel: Ist der Ball weit weg von ihr, gehst du ein Stück mit, aber nicht ganz.",
        quelle: Q.lb69 + "; " + Q.lb61 + "; " + Q.ifab, art: "zahl", zahl: `hier höchstens ${spiel} Meter neben der Diagonale: 9 Meter plus die Hälfte des Abstands vom Ball zur Diagonale`});
    }
  }
  return out;
}

// Gewichteter Schnitt, abgewertet durch die schwächste harte Regel: Eine klar
// verfehlte Regel lässt sich nicht durch die anderen ausgleichen.
function bewerte(s, p) {
  const liste = regeln(s, p);
  const g = liste.reduce((a, r) => a + r.gew, 0);
  const schnitt = liste.reduce((a, r) => a + r.wert * r.gew, 0) / g;
  const schwaechste = Math.min(...liste.filter(r => !r.weich).map(r => r.wert));
  return {punkte: Math.round(schnitt * (.5 + .5 * schwaechste / 100)), liste};
}

// Beste Positionen: Raster im Meterabstand.
function karte(s, schritt = 1) {
  const zellen = []; let best = {punkte: -1};
  for (let x = schritt / 2; x < 105; x += schritt) for (let y = schritt / 2; y < 68; y += schritt) {
    const pk = bewerte(s, [x, y]).punkte;
    zellen.push([x, y, pk]);
    if (pk > best.punkte) best = {punkte: pk, p: [x, y]};
  }
  return {zellen, best};
}

function bewerteAssistent(ist, soll) { return Math.round(Math.max(0, 100 - Math.abs(ist - soll) * 9)); }

export {Q, DIAGONALE, ARTEN, erzeugeSzene, regeln, bewerte, karte, bewerteAssistent, mix, klemme};
