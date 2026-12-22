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

export const REGELSTAND = "2026-12-22";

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
// Seit 22.12.2026: Beide Mannschaften spielen mit elf Spielern aus einer
// Grundordnung heraus (Ballbesitz 4-2-3-1, gegen den Ball 4-4-2), die sich mit
// dem Ball verschiebt. Laufwege entstehen, indem die Ordnung zu drei
// Zeitpunkten (Start, Mitte, Ende) zum jeweiligen Ballort gerechnet wird.
// Dadurch laufen Verteidiger mit dem Ball mit statt von ihm weg, und kein
// Sechser steht am eigenen Strafraum, wenn der Ball vorn ist (Max' Rückmeldung
// vom 22.12.). Index 0 ist immer der Torwart; die Anzeige nummeriert 1 bis 11.
const bahn = (ende, dx, dy) => { const s = [ende[0] - dx, ende[1] - dy]; return [s, [mix(s[0], ende[0], .5), mix(s[1], ende[1], .5) + dy * .2], ende]; };
const steht = p => [[...p], [...p], [...p]];
const fest = b => { b.fest = true; return b; };

// [Linie, y in der Grundordnung]. Linie 0 Tor, 1 Innenverteidiger,
// 1.5 Außenverteidiger, 2 Mittelfeld, 3 offensives Mittelfeld/Flügel, 4 Sturm.
const ORD_ANG = [[0, 34], [1.5, 60], [1.5, 8], [1, 42], [1, 26], [2, 40], [3, 62], [2, 28], [4, 34], [3, 34], [3, 6]];
const ORD_ABW = [[0, 34], [1.5, 8], [1.5, 60], [1, 26], [1, 42], [2, 27], [2, 7], [2, 41], [4, 40], [4, 28], [2, 61]];

// Gegen den Ball: kompakter Block zwischen Ball und eigenem Tor (rechts).
function abwehrOrdnung(b) {
  const XL = klemme(b[0] + 13, 58, 99.5);
  return ORD_ABW.map(([l, y]) => {
    if (l === 0) return [klemme(103.5 - Math.max(0, 85 - XL) * .45, 88, 103.5), klemme(34 + (b[1] - 34) * .15, 30, 38)];
    const x = l < 2 ? XL : l === 2 ? XL - 11 : XL - 23;
    return [x, klemme(34 + (y - 34) * .8 + (b[1] - 34) * .45, 3, 65)];
  });
}

// Abseitslinie: vorletzter Verteidiger (Torwart zählt mit).
const linieVon = pos => pos.map(p => p[0]).sort((a, b) => b - a)[1];

// Im Ballbesitz: breit, nach vorn gestaffelt, Angreifer höchstens bis zur Abseitslinie.
function angriffsOrdnung(b, linie) {
  const cap = Math.max(linie - .6, b[0]);
  return ORD_ANG.map(([l, y]) => {
    if (l === 0) return [klemme(3 + (b[0] - 35) * .3, 3, 22), 34 + (b[1] - 34) * .1];
    const breit = Math.abs(y - 34) > 20;
    const [dx, lo, hi] = {1: [-30, 12, 60], 1.5: [-18, 16, 80], 2: [-12, 22, 78], 3: [breit ? 4 : -2, 30, 104], 4: [10, 40, 104]}[l];
    return [Math.min(klemme(b[0] + dx, lo, hi), cap), klemme(y + (b[1] - 34) * (l === 3 && breit ? .25 : .45), 3, 65)];
  });
}

const naechster = (pos, ziel, ohne = [0]) => pos.reduce((best, p, i) => ohne.includes(i) || (best >= 0 && abst(pos[best], ziel) <= abst(p, ziel)) ? best : i, -1);
const einheit = (a, b) => { const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l]; };
const TOR = [105, 34];

// Laufendes Spiel: Ordnung zu drei Zeitpunkten, dazu Ballführer, Pressing und Tiefenläufe.
function laufszene(s, r, z, ballBahn) {
  const zeiten = [0, .5, 1];
  const richtung = einheit(ballBahn[0], ballBahn[2]);
  const abwEnde = abwehrOrdnung(ballBahn[2]);
  const fuehrer = naechster(angriffsOrdnung(ballBahn[2], linieVon(abwEnde)), ballBahn[2]);
  const presser = naechster(abwEnde, ballBahn[2]);
  const sicherer = naechster(abwEnde, ballBahn[2], [0, presser]);
  const wackel = () => [z(-1.8, 1.8), z(-1.8, 1.8)];
  const wA = ORD_ANG.map(wackel), wV = ORD_ABW.map(wackel);
  const laeufe = ORD_ANG.map(([l]) => l >= 3 ? z(0, 6) : 0);   // Tiefenläufe der Offensive
  const A = ORD_ANG.map(() => []), V = ORD_ABW.map(() => []);
  zeiten.forEach((t, k) => {
    const b = ballBahn[k], abw = abwehrOrdnung(b), linie = linieVon(abw);
    const torseite = einheit(b, TOR);
    abw.forEach((p, i) => {
      let q = [p[0] + wV[i][0], p[1] + wV[i][1]];
      if (i === presser) { const ziel = [b[0] + torseite[0] * 2.4, b[1] + torseite[1] * 2.4]; const w = [.45, .8, 1][k]; q = [mix(q[0], ziel[0], w), mix(q[1], ziel[1], w)]; }
      if (i === sicherer) { const ziel = [b[0] + torseite[0] * 8, b[1] + torseite[1] * 8]; q = [mix(q[0], ziel[0], .55), mix(q[1], ziel[1], .55)]; }
      V[i].push(q);
    });
    angriffsOrdnung(b, linie).forEach((p, i) => {
      if (i === fuehrer) { A[i].push([b[0] - richtung[0] * 1.2, b[1] - richtung[1] * 1.2]); return; }
      A[i].push([Math.min(p[0] + wA[i][0] + laeufe[i] * t, Math.max(linie - .6, b[0])), p[1] + wA[i][1]]);
    });
  });
  fest(A[fuehrer]);
  s.ang = A; s.abw = V; s.ball = ballBahn; s.fuehrer = fuehrer;
}

// Konter: Der Gegner war aufgerückt. Zwei Innenverteidiger sichern vor dem Tor
// und weichen zurück, der Rest läuft von hinten nach (Richtung eigenes Tor,
// also auch Richtung Ball). Die Angreifer sprinten mit.
function konterszene(s, r, z, ballBahn, torwartRaus) {
  const breite = by => klemme(by, 6, 62);
  const zurueck = [0, z(4, 8), z(12, 22), 0, 0, z(14, 24), z(22, 32), z(10, 18), z(28, 38), z(26, 36), z(20, 30)];
  const verfolger = ballBahn[2][1] < 34 ? 1 : 2;              // Außenverteidiger auf Ballseite
  const yV = [34, 12, 56, 30, 40, 30, 10, 42, 44, 26, 58].map(y => y + z(-4, 4));
  const A = [], V = [];
  for (let i = 0; i < 11; i++) { A.push([]); V.push([]); }
  const vorn = [z(-1, 4), z(-3, 3)], weit = [z(10, 16), z(12, 18)], twX = z(101, 103.5);
  const oben = ballBahn[0][1] < 34 ? 1 : -1;          // Seite einmal festlegen, sonst springen Läufer
  ballBahn.forEach((b, k) => {
    const t = k / 2;
    V[0].push(torwartRaus ? [mix(84, 89, t), 34 + (b[1] - 34) * .2] : [twX, 34 + (b[1] - 34) * .15]);
    [3, 4].forEach((i, j) => V[i].push([Math.min(b[0] + mix(17, 9, t) + j * 2, 99), breite(34 + (j ? 6 : -6) + (b[1] - 34) * .4)]));
    for (const i of [1, 2, 5, 6, 7, 8, 9, 10]) {
      if (i === verfolger) { V[i].push([b[0] - mix(7, 2.5, t), b[1] + (b[1] < 34 ? 2 : -2)]); continue; }
      V[i].push([b[0] - zurueck[i] * (1 - .08 * t), breite(mix(yV[i], b[1], .2))]);
    }
    const linie = linieVon(V.map(v => v[k]));
    A[0].push([z(12, 16), 34]);
    A[9].push([b[0] - 1.2, b[1]]);                         // Ballführer
    const lauf = (dx, seite) => [Math.min(b[0] + dx, linie - .6), breite(b[1] + seite)];
    A[8].push(lauf(vorn[0], oben * weit[0]));
    A[6].push(lauf(vorn[1], oben * (weit[1] + 10)));
    A[10].push([b[0] - mix(12, 9, t), breite(b[1] + oben * 8)]);
    A[5].push([b[0] - 18, breite(34 + (b[1] - 34) * .3 + 4)]);
    A[7].push([b[0] - 22, breite(34 + (b[1] - 34) * .3 - 6)]);
    [[1, 58], [2, 10], [3, 40], [4, 28]].forEach(([i, y]) => A[i].push([klemme(ballBahn[0][0] - 24 + 6 * t + (i > 2 ? -6 : 0), 10, 50), y]));
  });
  fest(A[9]);
  s.ang = A; s.abw = V; s.ball = ballBahn; s.fuehrer = 9;
}

// Assistentenhöhe nach Regel 11. ar1 läuft in der linken Hälfte, ar2 in der rechten.
// Torwart zählt mit. Steht kein vorletzter Verteidiger in der Hälfte: Mittellinie.
function assistentenHoehe(ang, abw, ball) {
  const rechts = abw.map(p => p[0]).sort((a, b) => b - a);   // verteidigt rechts
  const links = ang.map(p => p[0]).sort((a, b) => a - b);    // verteidigt links
  const ar2 = klemme(Math.max(rechts[1] ?? 52.5, ball[0]), 52.5, 105);
  const ar1 = klemme(Math.min(links[1] ?? 52.5, ball[0]), 0, 52.5);
  return {ar1, ar2};
}

// Szenenarten: laufendes Spiel häufig, Rudel selten (1 von 16).
const ARTEN = ["Aufbau", "Angriff", "Konter", "Flügel", "Rudel", "Eckstoß", "Freistoß", "Strafstoß"];
const ABFOLGE = ["Aufbau", "Angriff", "Flügel", "Konter", "Freistoß", "Angriff", "Aufbau", "Flügel", "Eckstoß", "Angriff", "Konter", "Flügel", "Strafstoß", "Aufbau", "Freistoß", "Rudel"];

function erzeugeSzene(seed) {
  const r = zufall(seed), z = (a, b) => a + r() * (b - a);
  const art = ABFOLGE[seed % ABFOLGE.length];
  const allein = r() < .35;                  // ohne neutrale Assistenten
  const dreh = r() < .5;
  const s = {seed, art, allein, dreh, ang: [], abw: [], ball: null};

  if (art === "Aufbau" || art === "Angriff") {
    const ende = art === "Aufbau" ? [z(28, 48), z(10, 58)] : [z(64, 86), z(10, 58)];
    laufszene(s, r, z, bahn(ende, z(4, 10), z(-5, 5)));
  } else if (art === "Flügel") {
    const oben = r() < .5, by = oben ? z(3, 7) : z(61, 65);
    const ende = [z(95, 101), by];
    laufszene(s, r, z, bahn(ende, z(5, 10), oben ? z(-2, 0) : z(0, 2)));
    // Flanke kommt: Stürmer, Zehner und der ballferne Flügel laufen in den Strafraum.
    const lauf = (i, ziel) => { if (i === s.fuehrer) return; const b = s.ang[i]; b[0] = [Math.min(b[0][0], ziel[0] - z(2, 6)), b[0][1]]; b[1] = [mix(b[0][0], ziel[0], .5), mix(b[0][1], ziel[1], .5)]; b[2] = ziel; };
    const nah = y => oben ? y : 68 - y;
    lauf(8, [z(96, 99), nah(z(28, 33))]);
    lauf(9, [z(89, 93), nah(z(34, 40))]);
    lauf(oben ? 6 : 10, [z(94, 98), nah(z(40, 46))]);
  } else if (art === "Konter") {
    const torwartRaus = r() < .25;
    konterszene(s, r, z, bahn([z(66, 80), z(14, 54)], z(14, 19), z(-4, 4)), torwartRaus);
    s.torwartRaus = torwartRaus;
  } else if (art === "Rudel") {
    // Erste Hälfte: normales Spiel, der Pass kommt am Foulort an. Dort wird
    // gefoult (Mitte der Szene), das Spiel steht. Zweite Hälfte: Nur wer in der
    // Nähe ist, läuft zum Foulort (höchstens 10 Meter, also normales Sprinttempo),
    // alle anderen bleiben stehen (Max' Rückmeldung vom 22.12.).
    const ort = [z(35, 82), z(14, 54)];
    const lauf = [z(5, 9), z(-4, 4)];
    laufszene(s, r, z, [[ort[0] - lauf[0], ort[1] - lauf[1]], ort, [ort[0] + 1.2, ort[1] + .8]]);
    const opfer = s.fuehrer;
    const taeter = naechster(s.abw.map(b => b[1]), ort);
    s.ang[opfer][1] = [ort[0] - .6, ort[1]]; s.ang[opfer][2] = [ort[0] - .6, ort[1] + .3];
    s.abw[taeter][1] = [ort[0] + .9, ort[1] - .7]; s.abw[taeter][2] = [ort[0] + 1, ort[1] - .8];
    fest(s.abw[taeter]);
    for (const b of [...s.ang, ...s.abw]) if (b !== s.ang[opfer] && b !== s.abw[taeter]) b[2] = [...b[1]];
    const hin = (liste, ohne, n) => {
      const nah = liste.map((b, i) => [abst(b[1], ort), i]).filter(([d, i]) => !ohne.includes(i) && d < 15).sort((a, b) => a[0] - b[0]).slice(0, n);
      for (const [d0, i] of nah) {
        const u = einheit(ort, liste[i][1]), d = Math.max(Math.min(z(2.6, 4.2), d0 * .7), d0 - 10);
        liste[i][2] = [ort[0] + u[0] * d, ort[1] + u[1] * d];
      }
    };
    hin(s.ang, [0, opfer], 3);
    hin(s.abw, [0, taeter], 3);
    s.ort = ort; s.pfeilMax = 2.5;
  } else if (art === "Eckstoß") {
    const unten = r() < .5, cy = unten ? 67.6 : .4;
    s.ang.push(steht([z(10, 25), 34]));
    s.ang.push(fest(steht([104.4, cy])));
    [[z(97, 101), z(28, 33)], [z(94, 99), z(34, 40)], [z(92, 97), z(24, 30)], [z(89, 93), z(36, 44)], [z(86, 89), 34 + z(-5, 5)], [z(70, 80), z(15, 53)], [z(50, 56), 34 + z(-10, 10)], [z(40, 50), z(18, 28)], [z(40, 50), z(40, 50)]].forEach(p => s.ang.push(bahn(p, z(-3, 3), z(-3, 3))));
    s.abw.push(steht([103.5, 34 + (unten ? 2 : -2)]));
    [[z(98, 102), z(29, 34)], [z(96, 100), z(34, 39)], [z(93, 98), z(26, 31)], [z(91, 95), z(37, 43)], [z(88, 92), 34 + z(-4, 4)], [103, unten ? 37.5 : 30.5], [z(80, 87), z(20, 48)], [z(75, 85), z(15, 53)], [z(60, 70), 34 + z(-10, 10)], [z(62, 72), 34 + z(-12, 12)]].forEach(p => s.abw.push(bahn(p, z(-2, 2), z(-2, 2))));
    s.ball = steht([104.5, unten ? 67.5 : .5]);
    s.eckeUnten = unten;
  } else if (art === "Freistoß") {
    const bx = z(72, 84), by = z(18, 50);
    const zum = [105 - bx, 34 - by], l = Math.hypot(...zum), e = [zum[0] / l, zum[1] / l];
    s.ang.push(steht([z(10, 25), 34]));
    s.ang.push(fest(steht([bx - 1.2, by])));
    [[z(88, 96), z(20, 30)], [z(88, 96), z(38, 48)], [z(86, 92), 34 + z(-4, 4)], [bx - z(6, 12), by + z(-10, 10)], [z(55, 65), z(15, 53)], [z(90, 96), 34 + z(-8, 8)], [z(80, 86), by < 34 ? z(48, 56) : z(12, 20)], [z(45, 55), z(18, 30)], [z(45, 55), z(38, 50)]].forEach(p => s.ang.push(steht(p)));
    s.abw.push(steht([z(101, 103.5), 34]));
    const mauer = [bx + e[0] * 9.15, by + e[1] * 9.15];
    for (let i = -1.5; i <= 1.5; i++) s.abw.push(fest(steht([mauer[0] - e[1] * i * .9, mauer[1] + e[0] * i * .9])));
    [[z(90, 95), z(22, 30)], [z(90, 95), z(38, 46)], [z(92, 97), 34 + z(-3, 3)], [z(80, 87), z(10, 58)], [z(62, 70), z(20, 48)], [z(90, 96), by < 34 ? z(44, 52) : z(16, 24)]].forEach(p => s.abw.push(steht(p)));
    s.ball = steht([bx, by]);
    s.mauer = mauer; s.richtungTor = e;
  } else { // Strafstoß
    s.ang.push(steht([z(10, 25), 34]));
    s.ang.push(fest(steht([92.2, 34])));
    [[z(84, 88), z(22, 30)], [z(84, 88), z(38, 46)], [z(82, 87), 34 + z(-3, 3)], [z(70, 80), z(15, 53)], [z(80, 84), z(12, 18)], [z(80, 84), z(50, 56)], [z(45, 55), z(20, 30)], [z(45, 55), z(38, 48)], [z(55, 62), 34 + z(-6, 6)]].forEach(p => s.ang.push(steht(p)));
    s.abw.push(fest(steht([105, 34])));
    [[z(84, 88), z(20, 26)], [z(84, 88), z(42, 48)], [z(82, 87.5), z(28, 32)], [z(82, 87.5), z(36, 40)], [z(70, 80), z(15, 53)], [z(80, 84), z(10, 16)], [z(80, 84), z(52, 58)], [z(62, 70), z(18, 30)], [z(62, 70), z(38, 50)], [z(72, 78), 34 + z(-8, 8)]].forEach(p => s.abw.push(steht(p)));
    s.ball = steht([94, 34]);
  }
  fertig(s);
  return s;
}

const ende = liste => liste.map(b => b[2]);

// Spieler halten mindestens zwei Meter Abstand (Ausnahmen: Mauer, Ballführer,
// Foul im Rudel) und bleiben im Feld. Verschoben wird die ganze Bahn, damit
// der Laufweg erhalten bleibt.
function auseinander(s) {
  const alle = [...s.ang, ...s.abw];
  const schiebe = (b, dx, dy) => { for (const p of b) { p[0] += dx; p[1] += dy; } };
  for (let runde = 0; runde < 8; runde++) {
    for (let i = 0; i < alle.length; i++) for (let j = i + 1; j < alle.length; j++) {
      const a = alle[i], b = alle[j];
      if (a.fest && b.fest) continue;
      const d = abst(a[2], b[2]);
      if (d >= 2) continue;
      const u = d > .01 ? [(b[2][0] - a[2][0]) / d, (b[2][1] - a[2][1]) / d] : [0, 1];
      const fa = a.fest ? 0 : b.fest ? 1 : .5, fb = 1 - fa, n = 2 - d;
      schiebe(a, -u[0] * n * fa, -u[1] * n * fa);
      schiebe(b, u[0] * n * fb, u[1] * n * fb);
    }
    for (const b of alle) if (!b.fest) for (const p of b) { p[0] = klemme(p[0], .8, 104.2); p[1] = klemme(p[1], .8, 67.2); }
  }
}

function fertig(s) {
  auseinander(s);
  const ball = s.ball[2];
  Object.assign(s, assistentenHoehe(ende(s.ang), ende(s.abw), ball));
  if (s.art === "Strafstoß") { s.ar2 = 105; s.ar2Innen = true; }   // Torlinie, an der Strafraumlinie
  if (s.art === "Eckstoß") s.ar2 = 105;            // an der Eckfahne / Torlinie
  // Richtung des Spiels für den Blickwinkel
  const [b0, , b2] = s.ball;
  const d = [b2[0] - b0[0], b2[1] - b0[1]], l = Math.hypot(...d);
  s.richtung = l > 2 ? [d[0] / l, d[1] / l] : [1, 0];
  s.bewegt = l > 2 && s.art !== "Rudel";
  // Vorletzter Verteidiger (für allein: Abseits selbst erlaufen)
  const xs = ende(s.abw).map(p => p[0]).sort((a, b) => b - a);
  s.abseitslinie = Math.max(xs[1], ball[0]);
}

// ---------- Deckungsschatten ----------
// Ein Spieler verdeckt die Sicht, wenn er nah an der Linie vom Schiri zum Ziel
// steht. Die Breite wächst mit dem Abstand zum Ziel: Direkt am Ball verdeckt
// ein Körper wenig, weiter weg ein breiterer Streifen (der Schiri sieht dann
// nur noch einen Teil des Geschehens). Rechnung und gezeichnete Schattenkeile
// nutzen dieselbe Formel.
const sichtBreite = d => Math.min(.9, .35 + .04 * d);

function verdeckt(p, ziel, spieler, frei = 1) {
  return spieler.some(q => {
    const d = abst(q, ziel);
    if (d <= frei || abst(q, p) < 1) return false;
    const v = [ziel[0] - p[0], ziel[1] - p[1]], w = [q[0] - p[0], q[1] - p[1]], ll = v[0] * v[0] + v[1] * v[1] || 1;
    const t = (w[0] * v[0] + w[1] * v[1]) / ll;
    return t > .03 && t < .97 && aufSegment(q, p, ziel) < sichtBreite(d);
  });
}

// Das Geschehen am Ball: bis zu drei Spieler im Umkreis von 7 Metern.
const geschehen = (s, spieler) => {
  const nah = spieler.filter(q => abst(q, s.ball[2]) < 7).sort((a, b) => abst(a, s.ball[2]) - abst(b, s.ball[2])).slice(0, 3);
  return nah.map(q => ({p: q, frei: .5, gew: .5 / nah.length}));
};

function sichtRegel(s, p, ziele, worauf = "Ball") {
  const spieler = [...ende(s.ang), ...ende(s.abw)];
  if (worauf === "Strafraum") {
    // Ball direkt vor dem Assistenten: Er entscheidet dort, der Schiri schaut in
    // den Strafraum (Max, 22.12.). Verdeckte Sicht kostet hier nur Punkte.
    const summe = ziele.reduce((a, z) => a + z.gew, 0) || 1;
    const anteil = ziele.filter(z => verdeckt(p, z.p, spieler, z.frei)).reduce((a, z) => a + z.gew, 0) / summe;
    return {id: "sicht", weich: anteil < .5, name: "Freie Sicht in den Strafraum", gew: 20, wert: Math.round(100 - 70 * anteil),
      text: (anteil > 0 ? "Ein Teil der Spieler im Strafraum ist von hier verdeckt. " : "Du siehst in den Strafraum, ohne dass jemand im Weg steht. ") + "Das Geschehen an der Seitenlinie hat der Assistent direkt vor sich; für dich zählt der Blick in den Strafraum.",
      quelle: Q.lb69 + "; " + Q.lb116 + "; " + Q.praxis, art: "dfb"};
  }
  const haupt = verdeckt(p, ziele[0].p, spieler, ziele[0].frei);
  const rest = ziele.slice(1).filter(z => verdeckt(p, z.p, spieler, z.frei)).reduce((a, z) => a + z.gew, 0) / (ziele.slice(1).reduce((a, z) => a + z.gew, 0) || 1);
  // Ball verdeckt: harter Fehler. Nur ein Teil des Geschehens verdeckt: kostet
  // Punkte, kippt aber nicht die Wertung (oft gibt es keine ganz freie Stelle).
  const wert = haupt ? Math.round(30 - 15 * rest) : Math.round(100 - 40 * rest);
  return {id: "sicht", weich: !haupt, name: worauf === "Ball" ? "Freie Sicht auf Ball und Geschehen" : `Freie Sicht auf ${worauf === "Mauer" ? "Ball und Mauer" : "das Rudel"}`, gew: 20, wert,
    text: haupt ? `Ein Spieler steht genau zwischen dir und ${worauf === "Foulort" ? "dem Rudel" : "dem Ball"}: Du stehst in seinem Deckungsschatten (dunkle Keile im Feld). Ein paar Schritte zur Seite, und du siehst wieder alles.`
      : rest > 0 ? (worauf === "Mauer" ? "Den Ball siehst du, aber die Mauer ist teilweise verdeckt. Etwas seitlicher siehst du beides." : "Den Ball siehst du, aber ein Spieler verdeckt dir einen Teil des Geschehens am Ball. Etwas seitlicher siehst du mehr.")
        : "Zwischen dir und dem Geschehen steht niemand. Es gibt oft mehrere gute Stellen: Entscheidend ist, dass kein Spieler die Sicht verdeckt.",
    quelle: Q.lb116 + "; " + Q.lb61 + "; " + Q.praxis, art: "dfb"};
}

// Schattenkeile für die Auflösung: Von hier aus verdeckt ein Spieler den Ball.
function deckungsschatten(s, weite = 40, bis = 35) {
  const ball = s.ball[2], keile = [];
  for (const q of [...ende(s.ang), ...ende(s.abw)]) {
    const d = abst(q, ball);
    if (d <= 1 || d > bis) continue;
    const h = Math.asin(sichtBreite(d) / d), u = [(q[0] - ball[0]) / d, (q[1] - ball[1]) / d];
    const dreh = w => [u[0] * Math.cos(w) - u[1] * Math.sin(w), u[0] * Math.sin(w) + u[1] * Math.cos(w)];
    const innen = Math.sqrt(d * d - sichtBreite(d) ** 2), aussen = d + weite;
    const [l, r] = [dreh(h), dreh(-h)];
    keile.push([[ball[0] + l[0] * innen, ball[1] + l[1] * innen], [ball[0] + l[0] * aussen, ball[1] + l[1] * aussen], [ball[0] + r[0] * aussen, ball[1] + r[1] * aussen], [ball[0] + r[0] * innen, ball[1] + r[1] * innen]]);
  }
  return keile;
}

// ---------- Bewertung ----------
// Jede Regel gibt einen Wert 0–100, einen Text und die Quelle zurück.
// art: "dfb" = Grundsatz steht so im DFB-Material, "zahl" = der Grundsatz
// ist belegt, die genaue Zahl haben wir gewählt.
// weich: true = kostet Punkte, kippt aber nicht die ganze Wertung.
const rampe = (v, null0, voll0, voll1, null1) => v <= null0 || v >= null1 ? 0 : v < voll0 ? (v - null0) / (voll0 - null0) * 100 : v <= voll1 ? 100 : (null1 - v) / (null1 - voll1) * 100;
// Nur nach oben begrenzt: bis "voll" 100, ab "null" 0.
const hoechstens = (v, voll, null1) => v <= voll ? 100 : v >= null1 ? 0 : (null1 - v) / (null1 - voll) * 100;

// Kreuzen sich die Strecken a–b und c–d? (echt, nicht nur berühren)
function schneidet(a, b, c, d) {
  const kreuz = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = kreuz(c, d, a), d2 = kreuz(c, d, b), d3 = kreuz(a, b, c), d4 = kreuz(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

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

  if (s.bewegt || s.art === "Rudel") {
    // Laufweg: wohin ein Spieler in den nächsten anderthalb Sekunden läuft.
    // Dort stehen hieße, er rennt gleich in dich hinein (Max, 22.12.).
    const imLaufweg = [...s.ang.slice(1), ...s.abw.slice(1)].some(b => {
      const v = [b[2][0] - b[1][0], b[2][1] - b[1][1]];
      if (Math.hypot(...v) < 1.5 || abst(b[2], ball) > 25) return false;
      return aufSegment(p, b[2], [b[2][0] + v[0], b[2][1] + v[1]]) < 1.8;
    });
    out.push({id: "laufweg", name: "Nicht im Laufweg", gew: 12, wert: imLaufweg ? 15 : 100,
      text: imLaufweg ? "Ein Spieler läuft genau auf dich zu (Pfeil): Gleich rennt er in dich hinein, oder du musst ausweichen." : "Kein Spieler läuft gerade in deine Richtung.",
      quelle: Q.lb116 + "; " + Q.praxis, art: "dfb"});
    if (!s.start) {
      // Erreichbar: Ein Kreisliga-Schiri ist langsamer als die Spieler (Max, 22.12.).
      // Gemessen wird vom nächsten guten Platz zu Beginn der Szene. Der wird nicht
      // angezeigt, er dient nur der Rechnung. Der Weg dorthin darf nicht quer durchs
      // Spiel führen: nicht über die Bahn des Balls und nicht über die Linie Ball–Tor.
      const von = startIdeal(s, p), weit = abst(p, von);
      const tempo = abst(s.ball[0], s.ball[2]), reicht = Math.round(Math.max(10, .6 * tempo + 4));
      const quer = schneidet(von, p, s.ball[0], s.ball[2]) || schneidet(von, p, ball, TOR);
      out.push({id: "erreichbar", name: "In der Zeit erreichbar", gew: 14, wert: quer ? 20 : rampe(weit, -1, 0, reicht, reicht + 10),
        text: quer ? "Dein Weg hierher führt quer durchs Spiel: über die Bahn des Balls oder zwischen Ball und Tor hindurch. Ein Schiri läuft außen herum mit."
          : weit > reicht ? `Von einem guten Platz zu Beginn der Szene sind es hierher etwa ${Math.round(weit)} Meter. Das ist ein Sprint, den in der Kreisliga kaum ein Schiri schafft, schon gar nicht schneller als die Spieler.`
          : "Von einem guten Platz zu Beginn der Szene kommst du hier ohne Sprint hin.",
        quelle: Q.lb116 + "; " + Q.praxis, art: "zahl", zahl: `hier höchstens ${reicht} Meter in der Szene, ohne quer durchs Spiel zu laufen`});
    }
  }

  if (s.art === "Rudel") {
    out.push({id: "rudel", name: "Sofort hin", gew: 90, wert: rampe(dB, -1, 0, 6, 18),
      text: "Bei Rudelbildung verlässt du die Diagonale und bist schnell und nah vor Ort, um zu beruhigen. Bis 6 Meter gilt als nah.", quelle: Q.lb69 + "; " + Q.kreis, art: "zahl", zahl: "bis 6 Meter"});
    out.push(sichtRegel(s, p, [{p: s.ort, frei: 1.5, gew: 1}], "Foulort"));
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
    out.push(sichtRegel(s, p, [{p: ball, frei: 1, gew: .6}, {p: s.mauer, frei: 2.2, gew: .4}], "Mauer"));
    return out;
  }

  // ---------- Laufendes Spiel: Aufbau, Angriff, Konter, Flügel ----------
  const aktiverAR = ball[0] > 52.5 ? [s.ar2, 70.6] : [s.ar1, -2.6];
  const ballRand = Math.min(ball[1], 68 - ball[1]);
  // Ball im letzten Drittel direkt vor dem Assistenten: sein Bereich.
  const vorDemAR = !s.allein && ball[0] > 80 && Math.abs(ball[1] - aktiverAR[1]) < 16;

  if (vorDemAR) {
    out.push({id: "abstand", name: "Abstand zum Ball", gew: 20, wert: rampe(dB, 5, 10, 28, 38),
      text: "Vor dem Assistenten musst du nicht nah an den Ball: Wichtiger ist der Überblick über den Strafraum.",
      quelle: Q.lb69 + "; " + Q.praxis, art: "zahl", zahl: "10 bis 28 Meter zum Ball"});
    const imStrafraumAng = ende(s.ang).filter(q => q[0] > 88.5 && q[1] > 13.84 && q[1] < 54.16);
    out.push(sichtRegel(s, p, [{p: ball, frei: 1, gew: .2}, ...imStrafraumAng.map(q => ({p: q, frei: .5, gew: .8 / (imStrafraumAng.length || 1)}))], "Strafraum"));
  } else {
  out.push({id: "abstand", name: "Nah, aber nicht zu nah", gew: 20, wert: rampe(dB, 5, 10, 18, 28),
    text: dB > 18 ? "Zu weit weg: Aus der Entfernung wirkt eine Entscheidung nicht glaubwürdig, und Details im Zweikampf gehen verloren." : dB < 10 ? "Sehr nah: Der Blick wird eng (nur Füße, kein Oberkörper), und du stehst schnell im Weg." : "Nah genug für Präsenz und Akzeptanz, weit genug für den Überblick.",
    quelle: Q.lb116 + "; " + Q.lb69, art: "zahl", zahl: "10 bis 18 Meter zum Ball"});

  out.push(sichtRegel(s, p, [{p: ball, frei: 1, gew: .5}, ...geschehen(s, spieler)]));
  }

  // Ohne Assistenten im letzten Drittel geht die Abseitslinie vor: Dann darf
  // man auch neben oder leicht vor dem Ball stehen.
  // Früher durfte man ohne Assistenten im letzten Drittel neben oder vor den Ball,
  // um an die Abseitslinie zu kommen. Max (22.12.): läuferisch unrealistisch.
  const abseitsVorrang = false;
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

  const passziele = ende(s.ang).filter((q, i) => i > 0 && i !== s.fuehrer && abst(q, ball) < 30).sort((a, b) => abst(a, ball) - abst(b, ball)).slice(0, 4);
  const pass = passziele.length ? Math.min(...passziele.map(q => aufSegment(p, ball, q))) : 99;
  out.push({id: "pass", name: "Nicht in Passwegen", gew: 12, wert: rampe(pass, 1, 3.5, 999, 1e9),
    text: "Nicht zwischen Ball und anspielbaren Mitspielern stehen, sonst störst du den Spielaufbau oder wirst angeschossen.", quelle: Q.lb69, art: "dfb"});

  const imStrafraum = p[0] > 88.5 && p[1] > 13.84 && p[1] < 54.16;
  // Ist das Spiel schon am Strafraum, gehört der Schiri dorthin (Max, 22.12.):
  // Dann zählt nur noch, nicht in der Schussbahn zwischen Ball und Tor zu stehen.
  const spielAmStrafraum = ball[0] > 75;
  const schussbahn = aufSegment(p, ball, TOR) < 4 && p[0] > ball[0] - 2;
  const vorDemTor = p[0] > 74 && p[0] <= 88.5 && Math.abs(p[1] - 34) < 13 && (!spielAmStrafraum || schussbahn);
  out.push({id: "zone", name: imStrafraum ? "Nicht in den Strafraum" : spielAmStrafraum ? "Nicht in der Schussbahn" : "Raum vor dem Strafraum frei", gew: 12, wert: imStrafraum ? 10 : vorDemTor ? 0 : 100,
    text: imStrafraum ? "Im Strafraum stehst du in der Flugbahn von Flanken und Schüssen. " + (s.allein ? "Bleib an der Strafraumgrenze und schau von dort hinein." : "Den Blick von der Torlinie hat der Assistent; du brauchst den anderen Blick, von der Strafraumgrenze.")
      : spielAmStrafraum ? (vorDemTor ? "Du stehst zwischen Ball und Tor: genau dort, wo gleich geschossen wird." : "Das Spiel ist am Strafraum, also bist du in der Nähe, aber nicht zwischen Ball und Tor.")
      : "Den Raum direkt vor dem Strafraum meiden, solange das Spiel noch weiter weg ist: Dort laufen Spieler, Pässe und Schüsse.",
    quelle: Q.lb61 + "; " + Q.kreis + "; " + Q.praxis, art: "dfb"});

  // Drei Längszonen: Zone 1 an der Seitenlinie, Zone 2 Halbfeld, Zone 3 Mitte.
  const rand = Math.min(p[1], 68 - p[1]);
  const zoneNr = rand < 9 ? 1 : Math.abs(p[1] - 34) < 7 ? 3 : 2;
  // Früher galt die Seitenlinie bei Ball tief auf derselben Seite als gut. Max (22.12.):
  // läuferisch unrealistisch, und dort steht der Assistent. Deshalb nie mehr ideal.
  const kritisch = false;
  out.push({id: "laengszone", name: ["", "Zone 1: Seitenlinie", "Zone 2: Halbfeld", "Zone 3: Mitte"][zoneNr], gew: 14,
    wert: zoneNr === 2 || kritisch ? 100 : zoneNr === 3 ? 60 : 45, weich: zoneNr === 3,
    text: zoneNr === 2 ? "Zone 2 zwischen Seitenlinie und Mitte: Hier stehst du am häufigsten. Von hier erreichst du beide Seiten und beide Strafräume am schnellsten." : zoneNr === 1 ? (kritisch ? "An die Seitenlinie nur in kritischen Situationen, wie hier mit dem Ball tief auf deiner Seite." : "Direkt an der Seitenlinie: Wenn das Spiel die Seite wechselt, ist der Weg sehr weit. Dorthin nur in kritischen Situationen.") : "In der Mitte läuft der Ball am häufigsten durch. Dort stehst du schnell im Weg, besser etwas zur Seite (Zone 2). Das kostet Punkte, ist aber kein grober Fehler.",
    quelle: Q.zonen, art: "zahl", zahl: "Zone 1 = die äußeren 9 Meter, Zone 3 = 7 Meter links und rechts der Mittelachse"});

  if (s.allein) {
    const imDrittel = ball[0] > 70;
    const anGrundlinie = ball[0] > 92;
    out.push({id: "abseits", name: imDrittel ? "Abseits selbst sehen" : "Spiel vor dir", gew: 20,
      // Steht die Abwehr schon im Strafraum, zählt die Strafraumgrenze (dort hinein geht der Schiri nicht).
      // Nur ungefähr auf Höhe, kein grober Fehler: Niemand sprintet in der
      // Kreisliga an die Abseitslinie (Max, 22.12.).
      wert: imDrittel && !anGrundlinie ? rampe(Math.abs(p[0] - Math.min(s.abseitslinie, 88)), -1, 0, 15, 28) : 100, weich: true,
      text: anGrundlinie ? "Der Ball ist an der Grundlinie, damit gibt es kaum noch Abseits. Jetzt zählt der Blick in den Strafraum." : imDrittel ? "Ohne neutrale Assistenten beurteilst du Abseits selbst. Dafür reicht es, ungefähr auf Höhe des vorletzten Verteidigers zu sein; ganz an die Linie musst du nicht. Vereinsassistenten zeigen normalerweise nur Aus an." : "Ohne Assistenten: das Spiel immer vor dir, nie den Rücken zuwenden.",
      quelle: Q.kreis + "; " + Q.lb61, art: imDrittel && !anGrundlinie ? "zahl" : "dfb", zahl: "höchstens 15 Meter von der Höhe des vorletzten Verteidigers"});
  } else {
    // Der Assistent hat eine feste Position (Höhe vorletzter Verteidiger an der
    // Seitenlinie). Der Schiri ergänzt ihn mit einem anderen Blickwinkel.
    const v1 = [p[0] - ball[0], p[1] - ball[1]], v2 = [aktiverAR[0] - ball[0], aktiverAR[1] - ball[1]];
    const wB = Math.acos(klemme((v1[0] * v2[0] + v1[1] * v2[1]) / ((Math.hypot(...v1) || 1) * (Math.hypot(...v2) || 1)), -1, 1)) * 180 / Math.PI;
    // Nur wenn der Ball auf der Seite des Assistenten ist. Auf der anderen Seite
    // entscheidet der Assistent dort ohnehin nichts (außer Abseits), der Schiri
    // muss selbst sehen (Max, 22.12.).
    if (Math.abs(ball[1] - aktiverAR[1]) < 30 && !vorDemAR) out.push({id: "blick", name: "Anderer Blickwinkel als der Assistent", gew: 20, wert: rampe(wB, 20, 60, 181, 1e9),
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
// Die Szene zu Beginn: alle stehen an ihrem Startpunkt. Ihr bester Platz ist
// der Ausgangspunkt für die Regel "In der Zeit erreichbar".
function startSzene(s) {
  const stand = b => [[...b[0]], [...b[0]], [...b[0]]];
  const t = {...s, ang: s.ang.map(stand), abw: s.abw.map(stand), ball: stand(s.ball), start: true};
  Object.assign(t, assistentenHoehe(ende(t.ang), ende(t.abw), t.ball[2]));
  const xs = ende(t.abw).map(q => q[0]).sort((a, b) => b - a);
  t.abseitslinie = Math.max(xs[1], t.ball[2][0]);
  return t;
}
// Gute Startplätze: alle Stellen, die zu Beginn fast so gut sind wie die beste.
// Gemessen wird zum nächstgelegenen davon, denn der Schiri kann von jedem
// guten Platz aus starten.
const startIdeale = new WeakMap();
function startPlaetze(s) {
  if (!startIdeale.has(s)) {
    const k = karte(startSzene(s), 2), grenze = Math.min(85, k.best.punkte - 8);
    startIdeale.set(s, k.zellen.filter(z => z[2] >= grenze).map(z => [z[0], z[1]]));
  }
  return startIdeale.get(s);
}
function startIdeal(s, p) {
  return startPlaetze(s).reduce((best, q) => abst(q, p) < abst(best, p) ? q : best);
}

function karte(s, schritt = 1) {
  const zellen = []; let best = {punkte: -1};
  for (let x = schritt / 2; x < 105; x += schritt) for (let y = schritt / 2; y < 68; y += schritt) {
    const pk = bewerte(s, [x, y]).punkte;
    zellen.push([x, y, pk]);
    if (pk > best.punkte) best = {punkte: pk, p: [x, y]};
  }
  return {zellen, best};
}

// Wo Torlinie und Strafraumlinie sich treffen: Platz des Assistenten beim
// Strafstoß (IFAB, Praktische Hinweise). Feldkoordinaten, ungedreht.
const STRAFRAUMECKE = {ar1: [0, 13.84], ar2: [105, 54.16]};

// innen: der Assistent steht an der Strafraumlinie statt an der Seitenlinie.
// Falsch innen oder außen kostet mehr als die Hälfte (Max, 22.12.).
function bewerteAssistent(ist, soll, innen = false, sollInnen = false) {
  const wert = Math.max(0, 100 - Math.abs(ist - soll) * 9);
  return Math.round(innen === sollInnen ? wert : wert * .4);
}

// Bei Tumult darf der näher stehende Assistent das Feld betreten (IFAB).
function naeherAssistent(s) {
  const ort = s.ort || s.ball[2];
  return abst(ort, [s.ar1, -2.6]) <= abst(ort, [s.ar2, 70.6]) ? "ar1" : "ar2";
}

// Kurze Beschreibung über dem Feld: worum es in der Szene geht.
function beschreibung(s) {
  const allein = s.allein ? " Ohne neutrale Assistenten siehst du Abseits selbst." : "";
  return {
    Aufbau: "Spielaufbau: Gelb baut aus der eigenen Hälfte auf, Hellblau läuft an.",
    Angriff: "Angriff: Gelb spielt sich in die gegnerische Hälfte Richtung Strafraum.",
    Konter: "Konter: Gelb hat den Ball erobert und läuft schnell nach vorn, Hellblau ist aufgerückt.",
    Flügel: "Flügelangriff: Gelb läuft an der Seitenlinie zur Grundlinie, gleich kommt die Flanke.",
    Rudel: "Ein Pass, dann ein Foul. Danach laufen Spieler zum Foulort.",
    Eckstoß: "Eckstoß für Gelb.",
    Freistoß: "Freistoß für Gelb vor dem Strafraum, Hellblau stellt eine Mauer.",
    Strafstoß: "Strafstoß für Gelb.",
  }[s.art] + allein;
}

export {Q, DIAGONALE, ARTEN, STRAFRAUMECKE, erzeugeSzene, regeln, bewerte, karte, bewerteAssistent, naeherAssistent, deckungsschatten, startIdeal, beschreibung, mix, klemme};
