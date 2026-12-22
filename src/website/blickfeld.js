// ============================================================
//  Blickfeld: Wahrnehmungstest nach dem Muster des UFOV-Tests
// ------------------------------------------------------------
//  Teil 1 nur Mitte (Gelb, Gelb-Rot oder Rot), Teil 2 dazu ein Ball am Rand,
//  dessen Richtung und Abstand (nah oder weit) man angeben muss, Teil 3
//  statt dessen weiße Störscheiben (nur die Richtung zählt).
//  Schwerer seit 22.12.2026: Max schaffte Teil 1 und 2 fehlerfrei bis 17 ms
//  (ein Bild bei 60 Hz, tiefer geht es nicht). Darum drei Karten statt zwei
//  (Raten nur noch 33 %), in Teil 2 auch nah oder weit, und eine dichte
//  Maske aus Karten und Bällen, die das Nachbild wirklich überdeckt. Die Anzeigezeit passt sich an:
//  zwei richtig in Folge kürzer, ein Fehler länger (pendelt bei etwa
//  70 % Treffern). Der Wert ist der Schnitt der letzten sechs Wendepunkte.
//  Simulation am 20.12.2026: Bei 24 Durchgängen streut der Wert um etwa
//  ±15 % von Runde zu Runde.
//  Ein Durchlauf läuft im Vollbild (wie das Stellungsspiel), damit Fläche
//  und Antwortknöpfe zugleich auf jedes Handy passen und niemand zwischen
//  zwei Bildern scrollen muss. Das X oder Escape pausiert (Max, 22.12.):
//  weiter, später weitermachen, abbrechen, und nur in den ersten zwei
//  Durchgängen neu starten (danach nicht mehr, sonst könnte man so lange
//  neu anfangen, bis ein guter Wert kommt). Der unterbrochene Durchgang
//  zählt nicht, nach der Pause kommt ein neues Bild mit Countdown.
// ============================================================

export const DURCHGAENGE = 24;
export const STARTZEIT = 250;
const RICHTUNGEN = 8, RINGE = [24, 41], STOER_RINGE = [17, 24, 32.5, 41];
const LIGEN = [[400, "Kreisklasse"], [250, "Kreisliga"], [160, "Bezirksliga"], [110, "Landesliga"], [75, "Oberliga"], [50, "Regionalliga"], [35, "3. Liga"], [25, "Bundesliga"], [0, "WM-Finale"]];
// Grobe Schätzung, bis es Werte von mehreren Personen gibt.
const FAKTOR = {1: .7, 2: 1.4, 3: 1.7};
export const KARTEN = ["gelb", "gelbrot", "rot"];
export const TEILE = {
  1: "In der Mitte blitzt eine Karte auf. Gelb, Gelb-Rot oder Rot?",
  2: "Wie Teil 1, und gleichzeitig blitzt am Rand ein Ball auf. Danach: Karte, und wo der Ball war (Richtung und ob nah oder weit).",
  3: "Karte in der Mitte und ein Ball, versteckt zwischen gleichen Scheiben auf denselben Linien. Gefragt ist nur die Richtung des Balls, nicht ob nah oder weit.",
};
// Was im Vollbild vor dem Countdown steht: ein Satz, was gleich passiert.
const VORAB = {
  1: "Gleich blitzt in der Mitte kurz eine Karte auf. Schau nur auf den Punkt.",
  2: "Gleich blitzt eine Karte in der Mitte auf und ein Ball am Rand. Schau auf den Punkt, nicht zum Rand.",
  3: "Gleich blitzt eine Karte auf und ein Ball zwischen vielen Scheiben. Schau auf den Punkt.",
};

export const ligaFuer = (ms, teil) => LIGEN.find(([grenze]) => ms >= grenze * FAKTOR[teil])[1];

export function neueMessung() {
  return {nr: 0, ms: STARTZEIT, folge: 0, wenden: [], richtung: 0, treffer: 0};
}

// Treppenverfahren: gibt die Messung nach einer Antwort zurück.
export function nachAntwort(m, richtig) {
  const n = {...m, wenden: [...m.wenden], nr: m.nr + 1, treffer: m.treffer + (richtig ? 1 : 0)};
  let r = 0;
  if (richtig) { n.folge += 1; if (n.folge >= 2) { r = -1; n.folge = 0; } } else { r = 1; n.folge = 0; }
  if (r) {
    if (n.richtung && r !== n.richtung) n.wenden.push(n.ms);
    n.richtung = r;
    n.ms = Math.round(Math.min(800, Math.max(17, n.ms * (r < 0 ? .78 : 1.3))));
  }
  return n;
}

export function messwert(m) {
  const w = m.wenden.slice(-6);
  return Math.round(w.length >= 2 ? w.reduce((a, b) => a + b, 0) / w.length : m.ms);
}

const winkel = (i) => -Math.PI / 2 + i * 2 * Math.PI / RICHTUNGEN;
export const punkt = (i, ring) => [50 + Math.cos(winkel(i)) * ring, 50 + Math.sin(winkel(i)) * ring];

// Richtung aus einem Tipp relativ zur Mitte (Koordinaten -50 … 50).
export function richtungAusTipp(x, y) {
  if (Math.hypot(x, y) < 6) return null;
  return ((Math.round((Math.atan2(y, x) + Math.PI / 2) / (2 * Math.PI / RICHTUNGEN)) % RICHTUNGEN) + RICHTUNGEN) % RICHTUNGEN;
}

// Teil 2: Ort als Nummer 0–15 (Ring innen 0–7, außen 8–15). Teil 3: nur die Richtung 0–7.
export const ortNummer = (a, teil) => teil === 2 ? a.ort + (a.ring === RINGE[1] ? 8 : 0) : a.ort;
export function ortAusTipp(x, y, teil) {
  const r = richtungAusTipp(x, y);
  if (r === null || teil !== 2) return r;
  return r + (Math.hypot(x, y) > (RINGE[0] + RINGE[1]) / 2 ? 8 : 0);
}

export function neueAufgabe(teil, zufall = Math.random) {
  const a = {karte: KARTEN[Math.floor(zufall() * KARTEN.length)]};
  if (teil >= 2) { a.ort = Math.floor(zufall() * RICHTUNGEN); a.ring = RINGE[Math.floor(zufall() * RINGE.length)]; }
  if (teil === 3) {
    // Störer stehen auf denselben 8 Linien wie die Antworten (wie im
    // Original-Test), in vier Abständen; der Ball nimmt einen der Plätze ein.
    // Vorher lagen sie zufällig auf Kreisen und wirkten chaotisch (Max, 23.12.).
    a.stoerer = [];
    for (let i = 0; i < RICHTUNGEN; i++) for (const ring of STOER_RINGE) {
      if (i === a.ort && ring === a.ring) continue;
      a.stoerer.push(punkt(i, ring));
    }
  }
  return a;
}

// ---------- Anzeige ----------
// Eigenständiger Baustein: zeichnet sich in ein leeres Element und meldet
// fertige Durchläufe über beiFertig. Speichern und Anmeldung macht die Seite.
const GERUEST = `
<div class="tp-teilwahl" role="group" aria-label="Teil des Tests">
  ${[1, 2, 3].map((t) => `<button type="button" class="tp-teilknopf" data-bf-teil="${t}" aria-pressed="${t === 1}"><strong>Teil ${t}</strong><span>${["Mitte", "Mitte und Rand", "Mit Störern"][t - 1]}</span></button>`).join("")}
</div>
<section class="tp-spiel" aria-label="Blickfeld-Test">
  <div class="tp-hud">
    <div class="tp-hud-text">
      <p class="tp-hud-titel" data-bf="titel">Teil 1: Mitte</p>
      <p class="tp-hud-unter" data-bf="beschreibung"></p>
    </div>
    <div class="tp-hud-zahl"><strong data-bf="zeit">–</strong><span>Anzeigezeit</span></div>
    <button type="button" class="x-knopf x-knopf--auf-dunkel" data-bf="zu" aria-label="Pause" hidden>×</button>
  </div>
  <progress class="tp-balken" data-bf="balken" max="${DURCHGAENGE}" value="0" aria-label="Durchgang"></progress>
  <div class="tp-buehne"><canvas data-bf="flaeche" aria-label="Anzeigefläche des Blickfeld-Tests"></canvas></div>
  <p class="tp-anweisung" data-bf="anweisung" aria-live="polite"></p>
  <div class="tp-aktionen" data-bf="start-reihe">
    <button type="button" class="tp-knopf" data-bf="start">Teil 1 starten</button>
    <button type="button" class="tp-knopf-neben" data-bf="beispiel">Beispiel in Zeitlupe</button>
    <button type="button" class="tp-knopf-neben" data-bf="verwerfen" hidden>Runde abbrechen</button>
  </div>
  <div class="tp-pause" data-bf="pausemenue" role="group" aria-labelledby="tp-pause-titel" hidden>
    <p class="tp-pause-titel" id="tp-pause-titel">Pause</p>
    <p class="tp-pause-stand" data-bf="pause-stand"></p>
    <button type="button" class="tp-knopf" data-bf="weiter">Weiter</button>
    <button type="button" class="tp-knopf-neben" data-bf="neu">Neu starten</button>
    <button type="button" class="tp-knopf-neben" data-bf="spaeter">Später weitermachen</button>
    <button type="button" class="tp-knopf-neben" data-bf="verwerfen-pause">Runde abbrechen</button>
  </div>
  <div class="tp-kartenwahl" data-bf="karten" hidden>
    <button type="button" class="tp-kartenknopf tp-gelb" data-bf="gelb"><i></i>Gelb</button>
    <button type="button" class="tp-kartenknopf tp-gelbrot" data-bf="gelbrot"><i></i>Gelb-Rot</button>
    <button type="button" class="tp-kartenknopf tp-rot" data-bf="rot"><i></i>Rot</button>
  </div>
</section>
<section class="tp-karte tp-bf-ergebnis" data-bf="ergebnis" aria-live="polite" hidden>
  <div class="tp-wertung" data-bf="wertung"><strong data-bf="ergebnis-ms"></strong><span>ms</span></div>
  <div class="tp-ergebnis-text">
    <h3 data-bf="ergebnis-titel"></h3>
    <p data-bf="ergebnis-text"></p>
    <p class="tp-leise" data-bf="gespeichert"></p>
  </div>
</section>`;

const ANWEISUNG = {
  start: "Blick auf den Punkt in der Mitte. Starte, wenn du bereit bist.",
  zeigen: "Blick auf die Mitte …",
  karte: "Welche Karte war es?",
  ort: "Wo war der Ball? Tippe auf die Stelle.",
  pause: "",
  ende: "Fertig. Noch einmal, oder ein anderer Teil?",
  unterbrochen: "Pausiert. Du kannst die Runde fortsetzen oder abbrechen.",
};

/**
 * @param {object} o
 * @param {HTMLElement} o.wurzel  leeres Element
 * @param {(wert: {teil, wertMs, treffer, durchgaenge}) => (Promise<boolean>|void)} [o.beiFertig]
 */
export function erstelleBlickfeld({ wurzel, beiFertig }) {
  wurzel.innerHTML = GERUEST;
  wurzel.classList.add("tp-baustein", "tp-blickfeld");
  const $ = (n) => wurzel.querySelector(`[data-bf="${n}"]`);
  const c = $("flaeche"), ctx = c.getContext("2d");
  // lauf zählt hoch, sobald ein Durchlauf beginnt oder abgebrochen wird;
  // noch wartende Schritte eines alten Durchlaufs erkennen sich daran.
  const z = {teil: 1, phase: "start", messung: neueMessung(), aufgabe: null, karte: null, demo: false, lauf: 0};
  const spaeter = (f, ms) => { const lauf = z.lauf; setTimeout(() => { if (lauf === z.lauf) f(); }, ms); };
  const farbe = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  let F = {};

  function groesse() {
    const r = c.getBoundingClientRect(), d = devicePixelRatio || 1;
    if (!r.width) return;
    c.width = Math.round(r.width * d); c.height = Math.round(r.height * d);
    ctx.setTransform(c.width / 100, 0, 0, c.height / 100, 0, 0);
    // Scheiben folgen --flaeche: im Dunkelmodus dunkel und schwerer zu sehen,
    // so gewollt (Max, 23.12.2026). Nicht auf --weiss umstellen.
    F = {grund: farbe("--marke-dunkel"), weiss: farbe("--flaeche"), gelb: farbe("--karte-gelb"), rot: farbe("--red"),
      gruen: farbe("--green"), leise: farbe("--text-auf-dunkel"), linie: farbe("--marke-hell"), feld: farbe("--marke")};
    if (z.phase === "ort") orteZeigen(); else leer();
  }

  function leer() {
    ctx.fillStyle = F.grund; ctx.fillRect(0, 0, 100, 100);
    ctx.strokeStyle = F.feld; ctx.lineWidth = .3;
    for (const r of [24, 41]) { ctx.beginPath(); ctx.arc(50, 50, r, 0, 7); ctx.stroke(); }
    if (["start", "ende", "unterbrochen"].includes(z.phase)) beispielBild();
    ctx.fillStyle = F.weiss; ctx.beginPath(); ctx.arc(50, 50, .8, 0, 7); ctx.fill();
  }

  // Ruhebild vor dem Start: blass, was gleich aufblitzt, mit Beschriftung.
  // Viele lesen den Text nicht; das Bild erklärt es ohne Lesen (Max, 22.12.).
  function beispielBild() {
    ctx.save(); ctx.globalAlpha = .45;
    if (z.teil === 3) { ctx.globalAlpha = .25; for (const [x, y] of neueAufgabe(3, ((w) => () => w.shift())([0, .2, .9])).stoerer) scheibe(x, y, false); ctx.globalAlpha = .45; }
    ctx.fillStyle = F.gelb; ctx.fillRect(47.8, 46.6, 4.4, 6.4);
    ctx.fillStyle = F.rot; ctx.beginPath(); ctx.moveTo(52.2, 46.6); ctx.lineTo(52.2, 53); ctx.lineTo(47.8, 53); ctx.closePath(); ctx.fill();
    if (z.teil >= 2) scheibe(...punkt(1, RINGE[1]), true);
    ctx.restore();
    ctx.font = "600 3.6px Inter, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = F.leise;
    ctx.fillText("Welche Karte?", 50, 58);
    if (z.teil >= 2) { const [x, y] = punkt(1, RINGE[1]); ctx.fillText(z.teil === 2 ? "Wo, nah oder weit?" : "Welche Richtung?", x - 4, y + 6); }
  }

  // Countdown im Vollbild: groß 3, 2, 1, damit niemand überrascht startet.
  const countdown = () => new Promise((fertig) => {
    const lauf = z.lauf;
    const schritt = (n) => {
      if (lauf !== z.lauf) return;
      if (!n) { fertig(); return; }
      ctx.fillStyle = F.grund; ctx.fillRect(0, 0, 100, 100);
      ctx.font = "700 30px Poppins, Inter, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = F.gelb; ctx.fillText(String(n), 50, 52);
      setTimeout(() => schritt(n - 1), 800);
    };
    schritt(3);
  });

  function scheibe(x, y, ball) {
    ctx.fillStyle = F.weiss; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill();
    if (!ball) return;
    ctx.fillStyle = F.grund;
    ctx.beginPath(); ctx.arc(x, y, .65, 0, 7); ctx.fill();
    for (let k = 0; k < 5; k++) { const w = k * 2 * Math.PI / 5 - Math.PI / 2; ctx.beginPath(); ctx.arc(x + Math.cos(w) * 1.55, y + Math.sin(w) * 1.55, .5, 0, 7); ctx.fill(); }
  }

  function reiz(a) {
    ctx.fillStyle = F.grund; ctx.fillRect(0, 0, 100, 100);
    for (const [x, y] of a.stoerer || []) scheibe(x, y, false);
    ctx.save(); ctx.beginPath(); ctx.roundRect(47.8, 46.6, 4.4, 6.4, .6); ctx.clip();
    ctx.fillStyle = a.karte === "rot" ? F.rot : F.gelb; ctx.fillRect(47.8, 46.6, 4.4, 6.4);
    if (a.karte === "gelbrot") { ctx.fillStyle = F.rot; ctx.beginPath(); ctx.moveTo(52.2, 46.6); ctx.lineTo(52.2, 53); ctx.lineTo(47.8, 53); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    if (a.ort != null) scheibe(...punkt(a.ort, a.ring), true);
  }

  // Dichte Maske: Kartenstücke über der Mitte, Bälle und Scheiben auf beiden
  // Ringen, dazu Rauschen. Sie löscht das Nachbild; ohne sie reichte ein
  // einziges Bild (17 ms) für eine sichere Antwort.
  function maske() {
    const farben = [F.gelb, F.rot, F.weiss, F.gruen, F.linie, F.feld];
    ctx.fillStyle = F.grund; ctx.fillRect(0, 0, 100, 100);
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = farben[i % farben.length];
      const x = Math.random() * 100, y = Math.random() * 100, g = 1.2 + Math.random() * 2.4;
      if (i % 3) ctx.fillRect(x, y, g, g); else { ctx.beginPath(); ctx.arc(x, y, g * .7, 0, 7); ctx.fill(); }
    }
    for (let i = 0; i < 14; i++) {
      const x = 45 + Math.random() * 10, y = 44 + Math.random() * 12, w = Math.random() < .5;
      ctx.fillStyle = [F.gelb, F.rot, F.gelb][i % 3];
      ctx.fillRect(x - (w ? 2.2 : 3.2), y - (w ? 3.2 : 2.2), w ? 4.4 : 6.4, w ? 6.4 : 4.4);
    }
    for (const ring of RINGE) for (let i = 0; i < RICHTUNGEN * 2; i++) {
      const w = i * Math.PI / RICHTUNGEN + Math.random() * .3, r = ring + (Math.random() - .5) * 6;
      scheibe(50 + Math.cos(w) * r, 50 + Math.sin(w) * r, i % 2 === 0);
    }
  }

  // Teil 2: 16 Stellen (8 Richtungen, nah und weit), Teil 3: 8 Richtungen.
  function orteZeigen(markiert, richtig) {
    leer();
    ctx.font = "600 3.4px Inter, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const ringe = z.teil === 2 ? RINGE : [33];
    for (let i = 0; i < RICHTUNGEN; i++) {
      ctx.strokeStyle = F.feld; ctx.lineWidth = .4;
      ctx.beginPath(); ctx.moveTo(...punkt(i, 8)); ctx.lineTo(...punkt(i, 46)); ctx.stroke();
      ringe.forEach((ring, k) => {
        const n = i + k * 8, [x, y] = punkt(i, ring);
        ctx.fillStyle = n === richtig ? F.gruen : markiert === n ? F.gelb : F.linie;
        ctx.beginPath(); ctx.arc(x, y, z.teil === 2 ? 4.6 : 6, 0, 7); ctx.fill();
        if (z.teil !== 2) { ctx.fillStyle = markiert === n || n === richtig ? F.grund : F.weiss; ctx.fillText(String(i + 1), x, y); }
      });
    }
  }

  // Anzeige über Bildwechsel, damit die Zeit auch bei kurzen Werten stimmt.
  const zeige = (a, ms) => new Promise((fertig) => {
    let start = null;
    const schritt = (jetzt) => {
      if (start === null) { reiz(a); start = jetzt; requestAnimationFrame(schritt); return; }
      if (jetzt - start + 8 < ms) { requestAnimationFrame(schritt); return; }
      maske();
      setTimeout(() => { leer(); fertig(); }, 400);
    };
    requestAnimationFrame(schritt);
  });

  async function durchgang() {
    const lauf = z.lauf;
    z.phase = "zeigen"; oberflaeche(); leer();
    await new Promise((r) => setTimeout(r, 700 + Math.random() * 500));
    if (lauf !== z.lauf) return;
    z.aufgabe = neueAufgabe(z.teil);
    await zeige(z.aufgabe, z.demo ? 1500 : z.messung.ms);
    if (lauf !== z.lauf) return;
    z.phase = "karte"; oberflaeche();
    $("gelb").focus({preventScroll: true});
  }

  function karteGewaehlt(k) {
    if (z.phase !== "karte") return;
    z.karte = k;
    if (z.teil === 1) { auswerten(null); return; }
    z.phase = "ort"; oberflaeche(); orteZeigen();
  }

  function auswerten(ort) {
    if (z.teil >= 2 && z.phase !== "ort") return;
    const a = z.aufgabe;
    const soll = z.teil >= 2 ? ortNummer(a, z.teil) : null;
    const karteOk = z.karte === a.karte, ortOk = z.teil === 1 || ort === soll, richtig = karteOk && ortOk;
    const nurAbstand = z.teil === 2 && !ortOk && ort % 8 === soll % 8;
    if (z.teil >= 2) orteZeigen(ort, soll); else leer();
    ctx.font = "700 6px Inter, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = richtig ? F.gruen : F.rot;
    ctx.fillText(richtig ? "Richtig" : !karteOk ? "Karte falsch" : nurAbstand ? (ort < 8 ? "War weiter außen" : "War weiter innen") : "Richtung falsch", 50, 50);
    z.phase = "pause"; oberflaeche();
    if (z.demo) { spaeter(() => { z.demo = false; z.phase = "start"; vollbild(false); leer(); oberflaeche(); }, 1100); return; }
    z.messung = nachAntwort(z.messung, richtig);
    if (z.messung.nr >= DURCHGAENGE) spaeter(ende, 700); else spaeter(durchgang, 700);
  }

  async function ende() {
    z.phase = "ende";
    const ms = messwert(z.messung);
    $("ergebnis-ms").textContent = ms;
    $("ergebnis-titel").textContent = `Teil ${z.teil}: ${ligaFuer(ms, z.teil)}`;
    $("ergebnis-text").textContent = `So kurz durfte das Bild sein, damit du noch meistens richtig lagst (${z.messung.treffer} von ${DURCHGAENGE} richtig). Kleiner ist besser. Ein Augenzwinkern dauert etwa 100 bis 150 Millisekunden.`;
    $("gespeichert").textContent = beiFertig ? "Speichert …" : "";
    $("ergebnis").hidden = false;
    vollbild(false); oberflaeche(); leer();
    $("ergebnis").scrollIntoView({block: "nearest", behavior: "smooth"});
    if (!beiFertig) return;
    const ok = await beiFertig({teil: z.teil, wertMs: ms, treffer: z.messung.treffer, durchgaenge: DURCHGAENGE});
    $("gespeichert").textContent = ok === false ? "Der Wert konnte nicht gespeichert werden." : "In deinem Verlauf gespeichert.";
  }

  function vollbild(an) {
    wurzel.classList.toggle("tp-vollbild", an);
    document.documentElement.classList.toggle("tp-vollbild-offen", an);
    const spiel = wurzel.querySelector(".tp-spiel");
    if (an) { spiel.setAttribute("role", "dialog"); spiel.setAttribute("aria-modal", "true"); }
    else { spiel.removeAttribute("role"); spiel.removeAttribute("aria-modal"); }
    $("zu").hidden = !an;
    if (an) $("zu").focus({preventScroll: true});
  }

  async function starte(demo) {
    Object.assign(z, {messung: neueMessung(), demo: !!demo, lauf: z.lauf + 1, phase: "bereit"});
    const lauf = z.lauf;
    $("ergebnis").hidden = true;
    vollbild(true); oberflaeche();
    await countdown();
    if (lauf === z.lauf) durchgang();
  }

  // ---------- Pause ----------
  const NEU_BIS = 2;                       // neu starten nur in den ersten zwei Durchgängen
  const aktiv = () => ["bereit", "zeigen", "karte", "ort", "pause"].includes(z.phase);
  const neuErlaubt = () => z.messung.nr < NEU_BIS;

  function pausieren() {
    if (!wurzel.classList.contains("tp-vollbild") || !aktiv()) return;
    if (z.demo) { verwerfen(); return; }
    Object.assign(z, {lauf: z.lauf + 1, phase: "unterbrochen"});
    leer(); oberflaeche();
    $("weiter").focus({preventScroll: true});
  }

  async function fortsetzen() {
    if (z.phase !== "unterbrochen") return;
    if (z.messung.nr >= DURCHGAENGE) { ende(); return; }
    Object.assign(z, {lauf: z.lauf + 1, phase: "bereit"});
    const lauf = z.lauf;
    vollbild(true); oberflaeche();
    await countdown();
    if (lauf === z.lauf) durchgang();
  }

  // Später weitermachen: raus aus dem Vollbild, der Stand bleibt.
  function spaeterWeiter() {
    if (z.phase !== "unterbrochen") return;
    vollbild(false); oberflaeche(); leer();
    $("start").focus({preventScroll: true});
  }

  // Abbrechen: nichts wird gewertet oder gespeichert.
  function verwerfen() {
    Object.assign(z, {lauf: z.lauf + 1, phase: "start", messung: neueMessung(), demo: false});
    vollbild(false); oberflaeche(); leer();
    $("start").focus({preventScroll: true});
  }

  function oberflaeche() {
    const laeuft = aktiv(), unterbrochen = z.phase === "unterbrochen";
    wurzel.classList.toggle("tp-laeuft", laeuft || unterbrochen);
    const voll = wurzel.classList.contains("tp-vollbild");
    $("start-reihe").hidden = laeuft || (unterbrochen && voll);
    $("pausemenue").hidden = !(unterbrochen && voll);
    $("beispiel").hidden = unterbrochen;
    $("verwerfen").hidden = !unterbrochen;
    $("neu").hidden = !neuErlaubt();
    $("pause-stand").textContent = `Durchgang ${Math.min(z.messung.nr + 1, DURCHGAENGE)} von ${DURCHGAENGE}.`
      + (neuErlaubt() ? "" : " Neu starten geht nur in den ersten zwei Durchgängen.");
    // Im Vollbild behalten die Kartenknöpfe ihren Platz (nur unsichtbar),
    // sonst wüchse und schrumpfte die Fläche zwischen den Schritten.
    $("karten").hidden = z.phase !== "karte" && !voll;
    $("karten").classList.toggle("tp-ruhend", voll && z.phase !== "karte");
    for (const b of $("karten").querySelectorAll("button")) b.disabled = z.phase !== "karte";
    $("titel").textContent = `Teil ${z.teil}: ${["Mitte", "Mitte und Rand", "Mit Störern"][z.teil - 1]}`;
    $("beschreibung").textContent = TEILE[z.teil];
    $("start").textContent = z.phase === "ende" ? `Teil ${z.teil} nochmal` : unterbrochen ? `Teil ${z.teil} fortsetzen` : `Teil ${z.teil} starten`;
    $("anweisung").textContent = z.phase === "bereit" ? (z.demo ? "Beispiel in Zeitlupe. " : "") + VORAB[z.teil]
      : z.demo && z.phase === "zeigen" ? "Beispiel in Zeitlupe: Blick auf die Mitte …" : ANWEISUNG[z.phase];
    const zeigeWerte = !z.demo && z.phase !== "start";
    $("zu").setAttribute("aria-label", z.demo ? "Beispiel schließen" : "Pause");
    const ms = z.phase === "ende" ? messwert(z.messung) : z.messung.ms;
    $("zeit").textContent = zeigeWerte ? `${ms} ms` : z.demo ? "Zeitlupe" : "–";
    $("balken").value = z.demo ? 0 : Math.min(z.messung.nr, DURCHGAENGE);
    $("balken").setAttribute("aria-valuetext", `Durchgang ${Math.min(z.messung.nr + 1, DURCHGAENGE)} von ${DURCHGAENGE}`);
    // Solange eine Runde unterbrochen ist, bleibt der Teil fest:
    // erst fortsetzen oder abbrechen.
    for (const b of wurzel.querySelectorAll("[data-bf-teil]")) {
      b.disabled = laeuft || unterbrochen;
      b.setAttribute("aria-pressed", String(Number(b.dataset.bfTeil) === z.teil));
    }
  }

  $("start").addEventListener("click", () => z.phase === "unterbrochen" ? fortsetzen() : starte(false));
  $("zu").addEventListener("click", pausieren);
  $("weiter").addEventListener("click", fortsetzen);
  $("neu").addEventListener("click", () => { if (neuErlaubt()) starte(false); });
  $("spaeter").addEventListener("click", spaeterWeiter);
  $("verwerfen").addEventListener("click", verwerfen);
  $("verwerfen-pause").addEventListener("click", verwerfen);
  // Wer die App wechselt, verpasst sonst ein Bild: dann automatisch Pause.
  document.addEventListener("visibilitychange", () => { if (document.hidden) pausieren(); });
  $("beispiel").addEventListener("click", () => starte(true));
  $("gelb").addEventListener("click", () => karteGewaehlt("gelb"));
  $("gelbrot").addEventListener("click", () => karteGewaehlt("gelbrot"));
  $("rot").addEventListener("click", () => karteGewaehlt("rot"));
  c.addEventListener("pointerdown", (ev) => {
    if (z.phase !== "ort") return;
    const r = c.getBoundingClientRect();
    const i = ortAusTipp((ev.clientX - r.left) / r.width * 100 - 50, (ev.clientY - r.top) / r.height * 100 - 50, z.teil);
    if (i !== null) auswerten(i);
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") { if (z.phase === "unterbrochen") spaeterWeiter(); else pausieren(); return; }
    if (!wurzel.offsetParent) return;
    // Tastatur: Karten 1 Gelb, 2 Gelb-Rot, 3 Rot. Ort 1–8 = Richtung (in Teil 2
    // nah), mit Umschalt weit.
    if (z.phase === "karte" && /^[1-3]$/.test(ev.key)) karteGewaehlt(KARTEN[Number(ev.key) - 1]);
    const ziffer = /^Digit([1-8])$/.exec(ev.code);
    if (z.phase === "ort" && ziffer) auswerten(Number(ziffer[1]) - 1 + (z.teil === 2 && ev.shiftKey ? 8 : 0));
  });
  for (const b of wurzel.querySelectorAll("[data-bf-teil]")) b.addEventListener("click", () => {
    z.teil = Number(b.dataset.bfTeil); z.phase = "start"; z.messung = neueMessung(); $("ergebnis").hidden = true; oberflaeche(); leer();
  });
  // Die Fläche wechselt beim Vollbild ihre Größe: dann neu einmessen.
  new ResizeObserver(() => groesse()).observe(c);

  oberflaeche();
  return Object.freeze({
    zustand: z,
    /** Nach dem Sichtbarwerden aufrufen, damit die Fläche ihre Größe kennt. */
    zeigen() { groesse(); oberflaeche(); },
    /** Teil vorwählen, etwa nach dem Studienplan. Nur, wenn gerade nichts läuft. */
    waehleTeil(teil) {
      if (aktiv() || z.phase === "unterbrochen") return;
      z.teil = teil; z.phase = "start"; $("ergebnis").hidden = true; oberflaeche(); leer();
    },
    karteGewaehlt, auswerten,
  });
}
