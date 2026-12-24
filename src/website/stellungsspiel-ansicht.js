// ============================================================
//  Stellungsspiel: eigenständiger Baustein (Anzeige und Ablauf)
// ------------------------------------------------------------
//  Herauslösbar: braucht nur ein leeres Element, stil/testphase.css
//  (Tokens aus stil/basis.css) und stellungsspiel-logik.js. Speichern
//  geht über den Rückruf beiRueckmeldung; Anmeldung und Datenbank kennt
//  der Baustein nicht. So lässt er sich später auch außerhalb der
//  Vereinsseite nutzen, etwa für Beobachter.
//
//  Auf schmalen Hochkant-Bildschirmen steht das Feld senkrecht (Angriff
//  nach oben) und wird dadurch fast doppelt so groß. Gerechnet wird immer
//  in Feldkoordinaten mit Angriff nach rechts; T() dreht gespiegelte
//  Szenen, die Gruppe "welt" dreht nur die Anzeige.
//
//  Bedienung (22.12.2026): Der Schiri wird gesetzt, indem man irgendwo aufs
//  Feld tippt, und verschoben, indem man irgendwo im Feld zieht (der Punkt
//  folgt dem Finger relativ und halb so schnell, man muss ihn nicht treffen). Die Assistenten
//  zieht man an ihrer Seitenlinie, am besten auf der freien Hälfte (gestrichelt),
//  wo der Finger den Assistenten nicht verdeckt.
//
//  Abspielen und Stellen laufen im Vollbild (Max, 22.12.): Auf der Seite würde
//  jedes Wischen zum Scrollen den Schiri mitbewegen. Nach dem Prüfen schließt
//  das Vollbild, die Auflösung steht wieder auf der normalen, scrollbaren Seite.
// ============================================================
import {Q, DIAGONALE, STRAFRAUMECKE, erzeugeSzene, bewerte, karte, bewerteAssistent, naeherAssistent, deckungsschatten, beschreibung, mix, klemme} from "./stellungsspiel-logik.js";
import {rekordText} from "./stellungsspiel-rekord.js";

const NS = "http://www.w3.org/2000/svg";
const RUNDE = 5;
export const GRUENDE = ["Zu weit weg", "Zu nah dran", "Andere Seite", "Zu weit hinten", "Zu weit vorn", "Sicht verdeckt", "Assistenten falsch"];
const HOCHKANT = "(max-width: 640px) and (orientation: portrait)";

const lage = (b, t) => {
  const s = t < .5 ? 0 : 1, u = t < .5 ? t * 2 : (t - .5) * 2;
  return [mix(b[s][0], b[s + 1][0], u), mix(b[s][1], b[s + 1][1], u)];
};
export const stufe = (w) => w >= 85 ? "gut" : w >= 50 ? "mittel" : "schwach";
const STUFENWORT = {gut: "erfüllt", mittel: "teilweise", schwach: "nicht erfüllt"};
const urteilWort = (p) => p >= 85 ? "Sehr gut gestanden" : p >= 60 ? "Ordentlich gestanden" : "Da geht noch mehr";

const GERUEST = `
<section class="tp-spiel" aria-label="Stellungsspiel">
  <div class="tp-hud">
    <div class="tp-hud-text">
      <p class="tp-hud-titel" data-st="titel">Szene 1 von ${RUNDE}</p>
      <div class="tp-pillen" data-st="pillen"></div>
    </div>
    <div class="tp-hud-zahl"><strong data-st="punkte">0</strong><span>Punkte</span><span data-st="rekord" hidden></span></div>
    <button type="button" class="x-knopf x-knopf--auf-dunkel" data-st="zu" aria-label="Szene schließen" hidden>×</button>
  </div>
  <ol class="tp-schritte" data-st="schritte" aria-label="Fortschritt der Runde">${"<li></li>".repeat(RUNDE)}</ol>
  <p class="tp-anweisung" data-st="anweisung" aria-live="polite"></p>
  <div class="tp-feld">
    <svg data-st="platz" role="img" aria-label="Spielfeld von oben. Gelb greift an, Hellblau verteidigt, der Schiri ist schwarz.">
      <defs>
        <marker id="tp-spitze" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path class="tp-spitze" d="M0 0L10 5L0 10z" /></marker>
        <clipPath id="tp-feldrand"><rect width="105" height="68" /></clipPath>
        <pattern id="tp-streifen" width="21" height="68" patternUnits="userSpaceOnUse"><rect class="tp-rasen" width="10.5" height="68" /><rect class="tp-rasen-streifen" x="10.5" width="10.5" height="68" /></pattern>
      </defs>
      <g data-st="welt">
        <rect class="tp-rasen-rand" x="-5" y="-8" width="115" height="84" />
        <rect x="0" y="0" width="105" height="68" fill="url(#tp-streifen)" />
        <g data-st="karte"></g>
        <g class="tp-linien">
          <rect x="0" y="0" width="105" height="68" />
          <line x1="52.5" y1="0" x2="52.5" y2="68" />
          <circle cx="52.5" cy="34" r="9.15" />
          <rect x="0" y="13.84" width="16.5" height="40.32" /><rect x="88.5" y="13.84" width="16.5" height="40.32" />
          <rect x="0" y="24.84" width="5.5" height="18.32" /><rect x="99.5" y="24.84" width="5.5" height="18.32" />
          <path d="M16.5 26.7a9.15 9.15 0 0 1 0 14.6M88.5 26.7a9.15 9.15 0 0 0 0 14.6" />
          <rect x="-1.6" y="30.34" width="1.6" height="7.32" /><rect x="105" y="30.34" width="1.6" height="7.32" />
        </g>
        <g class="tp-punkte"><circle cx="11" cy="34" r=".4" /><circle cx="94" cy="34" r=".4" /><circle cx="52.5" cy="34" r=".4" /></g>
        <g data-st="loesung"></g>
        <g data-st="griffe"></g>
        <g data-st="pfeile"></g>
        <g data-st="spieler"></g>
        <g data-st="schiri"></g>
        <g data-st="assistenten"></g>
      </g>
    </svg>
  </div>
  <button type="button" class="tp-start" data-st="start"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg><span data-st="start-text">Szene abspielen</span></button>
  <div class="tp-ar-knoepfe" data-st="ar-knoepfe"></div>
  <div class="tp-aktionen" data-st="aktionen" hidden>
    <button type="button" class="tp-knopf-neben" data-st="neben">Nochmal ansehen</button>
    <button type="button" class="tp-knopf" data-st="haupt">Stellung prüfen</button>
  </div>
</section>

<section class="tp-auswertung" data-st="auswertung" aria-label="Auswertung der Szene" hidden>
  <div class="tp-karte tp-runde" data-st="runde" role="status" hidden>
    <h3 data-st="runde-titel"></h3>
    <p data-st="runde-text"></p>
  </div>
  <div class="tp-karte tp-ergebnis">
    <div class="tp-wertung" data-st="wertung"><strong data-st="summe">0</strong><span>von 100</span></div>
    <div class="tp-ergebnis-text">
      <h3 data-st="urteil"></h3>
      <ul class="tp-teilwerte" data-st="teile"></ul>
    </div>
    <ul class="tp-legende">
      <li><i class="tp-legende-gut"></i>Alle Regeln erfüllt</li>
      <li><i class="tp-legende-knapp"></i>Knapp daneben</li>
      <li data-st="legende-schatten"><i class="tp-legende-schatten"></i>Deckungsschatten</li>
      <li data-st="legende-diag"><i class="tp-legende-diag"></i>Diagonale</li>
      <li data-st="legende-ar"><i class="tp-legende-ar"></i>Richtige Höhe der Assistenten</li>
    </ul>
    <p class="tp-widerspruch" data-st="widerspruch" hidden>Hier gibt es keine Stelle, die alle Regeln erfüllt, weil sich zwei Grundsätze widersprechen. Genau dafür ist deine Rückmeldung wichtig.</p>
  </div>

  <div class="tp-karte tp-rueckmeldung" data-st="rueckmeldung">
    <h3>Passt die gelbe Fläche?</h3>
    <p class="tp-leise">Würdest du als Schiri auch dort stehen?</p>
    <div class="tp-urteil" role="group" aria-label="Deine Einschätzung">
      <button type="button" class="tp-wahl" data-urteil="passt" aria-pressed="false">Passt</button>
      <button type="button" class="tp-wahl" data-urteil="passt_nicht" aria-pressed="false">Passt nicht</button>
    </div>
    <div class="tp-gruende" data-st="gruende" hidden>
      <p class="tp-gruende-titel">Was stimmt nicht? Tippe an, was zutrifft.</p>
      <div class="tp-chips" role="group" aria-label="Gründe">${GRUENDE.map((g) => `<button type="button" class="tp-chip" aria-pressed="false">${g}</button>`).join("")}</div>
      <label class="tp-textfeld"><span>Noch ein Satz dazu (freiwillig)</span><textarea data-st="kommentar" rows="2" maxlength="400"></textarea></label>
      <button type="button" class="tp-knopf-dunkel" data-st="speichern">Rückmeldung speichern</button>
    </div>
    <p class="tp-meldung" data-st="meldung" aria-live="polite"></p>
    <div class="tp-weiterreihe">
      <button type="button" class="tp-knopf-dunkel" data-st="weiter" hidden>Nächste Szene</button>
      <button type="button" class="tp-knopf-leise" data-st="ueberspringen">Ohne Einschätzung weiter</button>
    </div>
  </div>

  <details class="b-aufklapper tp-karte tp-warum">
    <summary data-st="warum-titel">Warum? Die Regeln im Einzelnen</summary>
    <ul class="tp-regeln" data-st="regeln"></ul>
  </details>
</section>`;

/**
 * @param {object} o
 * @param {HTMLElement} o.wurzel  leeres Element, in das der Baustein zeichnet
 * @param {(daten: {szene, art, x, y, punkte, urteil, kommentar}) => Promise<boolean>} [o.beiRueckmeldung]
 *        speichert eine Rückmeldung und gibt bei Erfolg true zurück
 * @param {{lesen: () => number|null, merken: (punkte: number) => object}} [o.rekord]
 *        beste Runde lesen und eine fertige Runde merken (stellungsspiel-rekord.js)
 */
export function erstelleStellungsspiel({ wurzel, beiRueckmeldung, rekord }) {
  wurzel.innerHTML = GERUEST;
  wurzel.classList.add("tp-baustein");
  const $ = (n) => wurzel.querySelector(`[data-st="${n}"]`);
  const platz = $("platz"), welt = $("welt");
  const hochkant = matchMedia(HOCHKANT);
  const ruhig = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const st = {seeds: [], nr: 0, punkte: [], szene: null, schiri: null, ar1: 26, ar2: 79, phase: "start", anim: 0, ergebnis: null, t: 0};
  const T = (p) => st.szene.dreh ? [105 - p[0], 68 - p[1]] : p;

  const el = (tag, attrs, eltern) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (eltern) eltern.appendChild(e);
    return e;
  };
  // Schrift bleibt auch im gedrehten Feld waagerecht. Mittig über dy (Hälfte
  // der Versalhöhe) statt dominant-baseline: Das setzt Safari nicht verlässlich.
  const text = (x, y, inhalt, klasse, eltern) => {
    const e = el("text", {x, y, dy: ".36em", class: klasse, "text-anchor": "middle"}, eltern);
    if (hochkant.matches) e.setAttribute("transform", `rotate(90 ${x} ${y})`);
    e.textContent = inhalt;
    return e;
  };

  function ausrichten() {
    if (hochkant.matches) {
      platz.setAttribute("viewBox", "-8 -5 84 115");
      welt.setAttribute("transform", "matrix(0 -1 1 0 0 105)");
    } else {
      platz.setAttribute("viewBox", "-5 -8 115 84");
      welt.removeAttribute("transform");
    }
    wurzel.classList.toggle("tp-hochkant", hochkant.matches);
    if (!st.szene) return;
    zeichne(st.t); zeichneAssistenten(); zeichneSchiri(); zeichneGriffe();
    if (st.phase === "stellen" || st.phase === "geprueft") zeichnePfeile();
    if (st.phase === "geprueft") zeigeKarte(bewerte(st.szene, st.schiri), karte(st.szene, 1).zellen);
  }

  function neueRunde() {
    const basis = Math.floor(Math.random() * 900000) + 1000;
    st.seeds = Array.from({length: RUNDE}, (_, i) => basis + i * 13);
    st.nr = 0; st.punkte = [];
    ladeSzene();
  }

  function ladeSzene() {
    cancelAnimationFrame(st.anim);
    st.szene = erzeugeSzene(st.seeds[st.nr]);
    Object.assign(st, {schiri: null, ar1: 26, ar2: 79, innen: {ar1: false, ar2: false}, phase: "start", ergebnis: null, t: 0, spielt: false});
    $("auswertung").hidden = true;
    for (const n of ["karte", "loesung", "pfeile", "schiri"]) $(n).replaceChildren();
    zeichne(0); zeichneAssistenten(); oberflaeche();
  }

  function zeichne(t) {
    st.t = t;
    const s = st.szene, g = $("spieler");
    g.replaceChildren();
    const male = (liste, klasse) => liste.forEach((b, i) => {
      const [x, y] = T(lage(b, t));
      el("circle", {cx: x, cy: y, r: 1.7, class: "tp-spieler " + klasse}, g);
      text(x, y, i + 1, "tp-nummer " + klasse, g);
    });
    // Rudel: ab dem Foul (Mitte der Szene) ein Ring um den Foulort und darüber
    // das Wort "Foul", damit man es nicht für einen normalen Zweikampf hält.
    const foul = s.art === "Rudel" && t >= .5;
    if (foul) el("circle", {cx: T(s.ort)[0], cy: T(s.ort)[1], r: 4.8, class: "tp-foul-ring"}, g);
    male(s.ang, "tp-ang");
    male(s.abw, "tp-abw");
    if (foul) {
      // Schild auf dem Bildschirm immer oberhalb des Rings, über den Spielern.
      const [ox, oy] = T(s.ort), quer = hochkant.matches;
      const [lx, ly] = quer ? [ox + 7.6, oy] : [ox, oy - 7.6];
      const [w, h] = quer ? [2.8, 7] : [7, 2.8];
      el("rect", {x: lx - w / 2, y: ly - h / 2, width: w, height: h, rx: 1.4, class: "tp-foul-schild"}, g);
      text(lx, ly, "Foul", "tp-foul-text", g);
    }
    const [bx, by] = T(lage(s.ball, t));
    // Leuchtring nur auf dem Standbild vor dem Abspielen, damit man den Ball
    // nicht suchen muss. Danach verrät ihn die Bewegung (Max, 22.12.).
    if (st.phase === "start" && !st.spielt) {
      el("circle", {cx: bx, cy: by, r: 3.6, class: "tp-ball-leuchten"}, g);
      el("circle", {cx: bx, cy: by, r: 2.6, class: "tp-ball-ring"}, g);
    }
    el("circle", {cx: bx, cy: by, r: .95, class: "tp-ball"}, g);
  }

  function zeichnePfeile() {
    const g = $("pfeile");
    g.replaceChildren();
    for (const b of [...st.szene.ang, ...st.szene.abw]) {
      const a = T(b[1]), e = T(b[2]);
      const dx = e[0] - a[0], dy = e[1] - a[1], l = Math.hypot(dx, dy);
      if (l < .8) continue;
      // Im Rudel zeigt ein gestrichelter Pfeil den ganzen Weg zum Foulort.
      if (st.szene.art === "Rudel") { el("line", {x1: a[0], y1: a[1], x2: e[0], y2: e[1], class: "tp-pfeil tp-pfeil-rudel", "marker-end": "url(#tp-spitze)"}, g); continue; }
      const lang = Math.min(klemme(l * 1.2, 2, 6), st.szene.pfeilMax ?? 6);   // schneller = länger
      el("line", {x1: e[0], y1: e[1], x2: e[0] + dx / l * lang, y2: e[1] + dy / l * lang, class: "tp-pfeil", "marker-end": "url(#tp-spitze)"}, g);
    }
  }

  function zeichneSchiri() {
    const g = $("schiri");
    g.replaceChildren();
    if (!st.schiri) return;
    const [x, y] = T(st.schiri);
    el("circle", {cx: x, cy: y, r: 3.4, class: "tp-schiri-hof"}, g);
    el("circle", {cx: x, cy: y, r: 2, class: "tp-schiri"}, g);
    text(x, y, "S", "tp-schiri-text", g);
  }

  // ar1 läuft (ungedreht) oben und hat die rote Fahne, ar2 unten mit gelber Fahne.
  // Die unsichtbare Fläche ist größer als das Fähnchen, damit man es auf dem Handy greift.
  function zeichneAssistenten() {
    const g = $("assistenten"), allein = st.szene.allein;
    g.replaceChildren();
    for (const [k, yRoh] of [["ar1", -2.6], ["ar2", 70.6]]) {
      const [x, y] = T(st.innen?.[k] ? STRAFRAUMECKE[k] : [st[k], yRoh]);
      const grp = el("g", allein ? {"aria-hidden": "true"}
        : {class: "tp-ar", tabindex: 0, role: "slider", "aria-label": `Assistent mit ${k === "ar1" ? "roter" : "gelber"} Fahne verschieben`,
          "aria-valuemin": 0, "aria-valuemax": 105, "aria-valuenow": Math.round(st[k]), "data-ar": k}, g);
      el("rect", {x: x - 6, y: y - 4, width: 12, height: 8, class: "tp-ar-flaeche"}, grp);
      el("line", {x1: x, y1: y - 2, x2: x, y2: y + 2, class: "tp-ar-stab"}, grp);
      el("path", {d: `M${x} ${y - 2}h2.4l-.6 1.1.6 1.1H${x}z`, class: allein ? "tp-fahne-grau" : (k === "ar1" ? "tp-fahne-rot" : "tp-fahne-gelb")}, grp);
      el("circle", {cx: x, cy: y + 1.6, r: 1.2, class: allein ? "tp-ar-person tp-grau" : "tp-ar-person"}, grp);
    }
  }

  // Steht ein Assistent an der Torlinie, kann man ihn per Knopf an die
  // Strafraumlinie stellen (Strafstoß). Der Knopf erscheint in jeder Szene,
  // sonst verriete er die Lösung; beim Eckstoß gehört er an die Eckfahne.
  const AN_TORLINIE = {ar1: (x) => x <= 1, ar2: (x) => x >= 104};
  function zeichneArKnoepfe() {
    const box = $("ar-knoepfe");
    box.replaceChildren();
    if (!st.szene || st.szene.allein || st.phase !== "stellen") return;
    for (const k of ["ar1", "ar2"]) {
      if (!AN_TORLINIE[k](st[k])) continue;
      const b = document.createElement("button");
      b.type = "button"; b.className = "tp-knopf-neben";
      b.setAttribute("aria-pressed", String(st.innen[k]));
      const fahne = k === "ar1" ? "Rote" : "Gelbe";
      b.textContent = st.innen[k] ? `${fahne} Fahne zurück an die Seitenlinie` : `${fahne} Fahne an die Strafraumlinie`;
      b.addEventListener("click", () => { st.innen[k] = !st.innen[k]; zeichneAssistenten(); zeichneArKnoepfe(); });
      box.append(b);
    }
  }

  // Zugflächen der Assistenten (Feldkoordinaten, ungedreht): der ganze Streifen
  // neben ihrer Seitenlinie. Auf der freien Hälfte, wo der Assistent nie steht,
  // zeigt eine gestrichelte Schiene, dass man dort ziehen kann.
  const ZONEN = {ar1: [-5, -8, 110, 0], ar2: [-5, 68, 110, 76]};
  const SCHIENE = {ar1: [[55, -2.6], [103, -2.6]], ar2: [[2, 70.6], [50, 70.6]]};
  const rechteck = ([x0, y0, x1, y1]) => {
    const [a, b] = [T([x0, y0]), T([x1, y1])];
    return {x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(a[0] - b[0]), height: Math.abs(a[1] - b[1])};
  };
  function zeichneGriffe() {
    const g = $("griffe");
    g.replaceChildren();
    if (!st.szene || st.szene.allein || st.phase !== "stellen") return;
    for (const k of ["ar1", "ar2"]) {
      el("rect", {...rechteck(ZONEN[k]), class: "tp-ar-zone", "data-ar": k}, g);
      const [a, e] = SCHIENE[k].map(T);
      el("line", {x1: a[0], y1: a[1], x2: e[0], y2: e[1], class: "tp-schiene " + (k === "ar1" ? "tp-schiene-rot" : "tp-schiene-gelb"), "data-ar": k}, g);
    }
  }

  function zeigeKarte(b, zellen) {
    const g = $("karte");
    g.replaceChildren();
    for (const [x, y, p] of zellen) {
      if (p < 70) continue;
      const [dx, dy] = T([x, y]);
      el("rect", {x: dx - .52, y: dy - .52, width: 1.04, height: 1.04, class: p >= 85 ? "tp-gut" : "tp-knapp"}, g);
    }
    const l = $("loesung");
    l.replaceChildren();
    if (!st.szene.allein) for (const k of ["ar1", "ar2"]) {
      const [x] = T([st.szene[k], 0]);
      el("line", {x1: x, y1: 0, x2: x, y2: 68, class: "tp-arlinie"}, l);
    }
    // Strafstoß: Platz an der Strafraumlinie. Rudel: der Assistent, der aufs Feld darf.
    if (!st.szene.allein && st.szene.art === "Strafstoß") { const [x, y] = T(STRAFRAUMECKE.ar2); el("circle", {cx: x, cy: y, r: 3, class: "tp-arziel"}, l); }
    if (!st.szene.allein && st.szene.art === "Rudel") {
      const k = naeherAssistent(st.szene), [x, y] = T([st.szene[k], k === "ar1" ? -2.6 : 70.6]);
      el("circle", {cx: x, cy: y, r: 3.4, class: "tp-arziel"}, l);
    }
    if (b.liste.some((r) => r.id === "sicht")) {
      // Eine Gruppe mit gemeinsamer Deckkraft: Überlappende Keile werden nicht dunkler.
      const schatten = el("g", {"clip-path": "url(#tp-feldrand)", class: "tp-schatten"}, l);
      for (const keil of deckungsschatten(st.szene, 30, 25)) el("path", {d: "M" + keil.map((q) => T(q).join(" ")).join("L") + "z"}, schatten);
    }
    if (b.liste.some((r) => r.id === "diagonale")) {
      const [a, e] = DIAGONALE.map(T);
      el("line", {x1: a[0], y1: a[1], x2: e[0], y2: e[1], class: "tp-diag"}, l);
    }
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

  // Erstes Abspielen und "Nochmal ansehen" beim Stellen: im Vollbild.
  // Nach dem Prüfen läuft die Szene auf der Seite, die Auflösung bleibt danach stehen.
  function abspielen() {
    cancelAnimationFrame(st.anim);
    const nachher = st.phase === "geprueft";
    for (const n of ["karte", "loesung", "pfeile"]) $(n).replaceChildren();
    if (!nachher) { $("auswertung").hidden = true; vollbild(true); st.phase = "laeuft"; }
    st.spielt = true; oberflaeche();
    const dauer = ruhig() ? 1 : 3000, start = performance.now();
    const schritt = (jetzt) => {
      const t = Math.min(1, (jetzt - start) / dauer);
      zeichne(t);
      if (t < 1) { st.anim = requestAnimationFrame(schritt); return; }
      st.spielt = false;
      if (nachher) zeigeKarte(bewerte(st.szene, st.schiri), karte(st.szene, 1).zellen);
      else st.phase = "stellen";
      zeichnePfeile(); oberflaeche();
    };
    st.anim = requestAnimationFrame(schritt);
  }

  function schliessen() {
    if (!wurzel.classList.contains("tp-vollbild")) return;
    vollbild(false); ladeSzene();
    $("start").focus({preventScroll: true});
  }

  function regelZeile(r) {
    const s = r.hinweis ? "hinweis" : stufe(r.wert);
    const li = document.createElement("li");
    li.className = "tp-regel";
    li.dataset.stufe = s;
    const kopf = document.createElement("div");
    kopf.className = "tp-regel-kopf";
    const name = document.createElement("strong");
    name.textContent = r.name;
    const marke = document.createElement("span");
    marke.className = "tp-stufe";
    marke.textContent = r.hinweis ? "Hinweis" : STUFENWORT[s];
    kopf.append(name, marke);
    const p = document.createElement("p");
    p.textContent = r.text;
    const quelle = document.createElement("small");
    quelle.textContent = r.art === "zahl"
      ? `Grundsatz aus ${r.quelle}. Die Zahl (${r.zahl || "Meterangabe"}) haben wir festgelegt.`
      : `Grundsatz aus ${r.quelle}.`;
    li.append(kopf, p, quelle);
    return li;
  }

  function pruefen() {
    const s = st.szene, b = bewerte(s, st.schiri), raster = karte(s, 1);
    const ar1 = s.allein ? null : bewerteAssistent(st.ar1, s.ar1, st.innen.ar1, !!s.ar1Innen);
    const ar2 = s.allein ? null : bewerteAssistent(st.ar2, s.ar2, st.innen.ar2, !!s.ar2Innen);
    const summe = s.allein ? b.punkte : Math.round(b.punkte * .6 + ar1 * .2 + ar2 * .2);
    st.punkte[st.nr] = summe; st.phase = "geprueft";
    vollbild(false);
    st.ergebnis = {szene: s.seed, art: s.art, x: st.schiri[0], y: st.schiri[1], punkte: b.punkte};
    $("runde").hidden = st.nr !== RUNDE - 1;
    if (st.nr === RUNDE - 1) {
      const runde = st.punkte.reduce((a, b) => a + b, 0), ergebnis = rekord?.merken(runde);
      $("runde").dataset.neu = String(!!ergebnis?.neu);
      $("runde-titel").textContent = `Runde geschafft: ${runde} von ${RUNDE * 100} Punkten`;
      $("runde-text").textContent = ergebnis ? rekordText(runde, ergebnis) : "";
    }
    zeigeKarte(b, raster.zellen); zeichneSchiri(); oberflaeche();

    $("summe").textContent = summe;
    $("wertung").dataset.stufe = stufe(summe);
    $("urteil").textContent = urteilWort(summe);
    const teile = [["Schiri", b.punkte]];
    if (!s.allein) teile.push(["Rote Fahne", ar1], ["Gelbe Fahne", ar2]);
    $("teile").replaceChildren(...teile.map(([n, w]) => {
      const li = document.createElement("li");
      li.dataset.stufe = stufe(w);
      const name = document.createElement("span"), zahl = document.createElement("strong");
      name.textContent = n; zahl.textContent = w;
      li.append(name, zahl);
      return li;
    }));
    $("legende-diag").hidden = !b.liste.some((r) => r.id === "diagonale");
    $("legende-schatten").hidden = !b.liste.some((r) => r.id === "sicht");
    $("legende-ar").hidden = s.allein;
    $("widerspruch").hidden = raster.best.punkte >= 85;
    const regeln = b.liste.map(regelZeile);
    if (!s.allein) regeln.push(regelZeile({name: "Assistenten", wert: Math.min(ar1, ar2), art: "dfb", quelle: Q.regel11,
      text: s.art === "Strafstoß" ? "Beim Strafstoß steht ein Assistent auf der Torlinie, genau dort, wo sie auf die Strafraumlinie trifft (Knopf „an die Strafraumlinie“). Der andere steht auf Höhe des vorletzten Verteidigers in seiner Hälfte."
        : s.art === "Eckstoß" ? "Beim Eckstoß steht ein Assistent an der Torlinie, der andere auf Höhe des vorletzten Verteidigers oder an der Mittellinie."
          : "Jeder Assistent hält in seiner Hälfte die Höhe des vorletzten Verteidigers (Torwart zählt mit) oder des Balls, wenn der weiter vorn ist. Steht dort keiner, an der Mittellinie."}));
    $("regeln").replaceChildren(...regeln);
    if (s.art === "Rudel" && !s.allein) {
      const fahne = naeherAssistent(s) === "ar1" ? "roten" : "gelben";
      regeln.push(regelZeile({hinweis: true, name: "Bei Tumult darf ein Assistent aufs Feld", art: "dfb", quelle: Q.ifab,
        text: `Der Assistent, der näher am Geschehen ist, darf das Spielfeld betreten und dich unterstützen; hier der mit der ${fahne} Fahne (Kreis im Feld). Der andere bleibt draußen und beobachtet. Das wird hier nicht gewertet.`}));
    }
    const gewertet = regeln.filter((r) => r.dataset.stufe !== "hinweis");
    const erfuellt = gewertet.filter((r) => r.dataset.stufe === "gut").length;
    $("warum-titel").textContent = `Warum? ${erfuellt} von ${gewertet.length} Regeln erfüllt`;
    rueckmeldungZuruecksetzen();
    $("auswertung").hidden = false;
    wurzel.scrollIntoView({block: "start", behavior: "auto"});
  }

  // ---------- Rückmeldung ----------
  const wahlKnoepfe = [...wurzel.querySelectorAll("[data-urteil]")];
  const chips = [...wurzel.querySelectorAll(".tp-chip")];
  let gespeichert = false;

  function rueckmeldungZuruecksetzen() {
    gespeichert = false;
    for (const b of [...wahlKnoepfe, ...chips]) { b.setAttribute("aria-pressed", "false"); b.disabled = false; }
    $("gruende").hidden = true;
    $("kommentar").value = "";
    $("meldung").textContent = "";
    $("speichern").disabled = false;
    $("speichern").textContent = "Rückmeldung speichern";
    $("rueckmeldung").dataset.zustand = "offen";
    $("weiter").hidden = true;
    $("ueberspringen").hidden = false;
    $("ueberspringen").textContent = st.nr === RUNDE - 1 ? "Ohne Einschätzung neue Runde" : "Ohne Einschätzung weiter";
  }

  async function senden(urteil) {
    if (gespeichert || !st.ergebnis) return;
    const gruende = chips.filter((c) => c.getAttribute("aria-pressed") === "true").map((c) => c.textContent);
    const satz = $("kommentar").value.trim();
    const kommentar = [gruende.length ? `Gründe: ${gruende.join(", ")}.` : "", satz].filter(Boolean).join(" ");
    $("meldung").textContent = "Speichert …";
    $("speichern").disabled = true;
    for (const b of wahlKnoepfe) b.disabled = true;
    const ok = beiRueckmeldung ? await beiRueckmeldung({...st.ergebnis, urteil, kommentar}) : true;
    if (!ok) {
      $("speichern").disabled = false;
      for (const b of wahlKnoepfe) b.disabled = false;
      $("meldung").textContent = "Konnte nicht gespeichert werden. Deine Auswahl bleibt stehen, versuch es gleich noch einmal.";
      return;
    }
    gespeichert = true;
    for (const b of chips) b.disabled = true;
    $("speichern").textContent = "Gespeichert";
    $("rueckmeldung").dataset.zustand = "gespeichert";
    $("meldung").textContent = "Gespeichert. Danke für deine Einschätzung.";
    $("weiter").textContent = st.nr === RUNDE - 1 ? "Neue Runde starten" : "Nächste Szene";
    $("weiter").hidden = false;
    $("ueberspringen").hidden = true;
    $("weiter").focus({preventScroll: true});
  }

  for (const b of wahlKnoepfe) b.addEventListener("click", () => {
    if (gespeichert) return;
    for (const a of wahlKnoepfe) a.setAttribute("aria-pressed", String(a === b));
    if (b.dataset.urteil === "passt") { $("gruende").hidden = true; void senden("passt"); return; }
    $("gruende").hidden = false;
    $("meldung").textContent = "";
  });
  for (const c of chips) c.addEventListener("click", () => c.setAttribute("aria-pressed", String(c.getAttribute("aria-pressed") !== "true")));
  $("speichern").addEventListener("click", () => senden("passt_nicht"));

  // ---------- Kopf und Knöpfe ----------
  function oberflaeche() {
    const s = st.szene, bester = rekord?.lesen() ?? null;
    const summe = st.punkte.reduce((a, b) => a + (b || 0), 0);
    $("titel").textContent = `Szene ${st.nr + 1} von ${RUNDE}`;
    const pillen = [s.art, s.allein ? "Ohne neutrale Assistenten" : "Mit Assistenten"];
    if (s.torwartRaus) pillen.push("Torwart weit vor dem Tor");
    $("pillen").replaceChildren(...pillen.map((t) => { const p = document.createElement("span"); p.className = "tp-pille"; p.textContent = t; return p; }));
    $("punkte").textContent = summe;
    $("rekord").hidden = bester === null;
    $("rekord").textContent = `Rekord ${bester}`;
    [...$("schritte").children].forEach((li, i) => {
      li.dataset.zustand = st.punkte[i] != null ? "fertig" : i === st.nr ? "jetzt" : "offen";
    });

    wurzel.classList.toggle("tp-stellen", st.phase === "stellen");
    zeichneGriffe(); zeichneArKnoepfe();
    // Knopfleiste nur im Vollbild; auf der Seite liegt der Abspielknopf auf dem Feld.
    // Nach dem Prüfen führt der Weg über die Einschätzung unten.
    const imVollbild = st.phase === "laeuft" || st.phase === "stellen";
    $("aktionen").hidden = !imVollbild;
    $("haupt").disabled = st.phase === "laeuft";
    $("neben").disabled = st.phase === "laeuft";
    $("haupt").textContent = st.phase === "laeuft" ? "Szene läuft …" : "Stellung prüfen";
    $("start").hidden = imVollbild || st.spielt;
    $("start").classList.toggle("tp-start-klein", st.phase === "geprueft");
    $("start-text").textContent = st.phase === "geprueft" ? "Nochmal ansehen" : "Szene abspielen";

    // Über dem Feld steht, worum es in der Szene geht, keine Bedienhinweise
    // (Max, 22.12.). Nur solange der Schiri fehlt, kommt die Frage dazu.
    const worum = beschreibung(s);
    $("anweisung").textContent = st.phase === "geprueft"
      ? "Gelb zeigt, wo alle Regeln erfüllt sind."
      : st.phase === "stellen" && !st.schiri ? worum + " Wo stehst du jetzt? Tippe aufs Feld." : worum;
  }

  // ---------- Eingaben ----------
  const punktImFeld = (ev) => {
    const pt = platz.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    return pt.matrixTransform(welt.getScreenCTM().inverse());
  };
  // Grenzen in Feldkoordinaten: jeder Assistent bleibt in seiner Hälfte.
  const GRENZEN = {ar1: [0, 52.5], ar2: [52.5, 105]};
  const imFeld = (q) => [klemme(q[0], 0, 105), klemme(q[1], 0, 68)];
  // ziehe: {art: "ar1" | "ar2" | "schiri", start, wert, bewegt}. Alles relativ
  // zum Aufsetzpunkt; ein Tippen ohne Ziehen setzt den Schiri dorthin.
  // Übersetzung 2:1 (Max, 22.12.): Ein Zentimeter Fingerweg bewegt Schiri und
  // Fahnen nur einen halben Zentimeter, damit man sie genauer setzen kann.
  const FEIN = .5;
  let ziehe = null;
  platz.addEventListener("pointerdown", (ev) => {
    if (st.phase !== "stellen" || ziehe) return;
    const p = punktImFeld(ev), start = T([p.x, p.y]);
    const ar = st.szene.allein ? null : ev.target.closest("[data-ar]");
    const drinnen = p.x >= 0 && p.x <= 105 && p.y >= 0 && p.y <= 68;
    if (ar) ziehe = {art: ar.dataset.ar, start, wert: st[ar.dataset.ar]};
    else if (st.schiri || drinnen) {
      if (!st.schiri) { st.schiri = start; zeichneSchiri(); oberflaeche(); }
      ziehe = {art: "schiri", start, wert: [...st.schiri], tippen: drinnen ? start : null};
    } else return;
    ziehe.id = ev.pointerId;
    platz.setPointerCapture(ev.pointerId);
    ev.preventDefault();
  });
  platz.addEventListener("pointermove", (ev) => {
    if (!ziehe || ev.pointerId !== ziehe.id) return;
    const p = punktImFeld(ev), jetzt = T([p.x, p.y]);
    const d = [jetzt[0] - ziehe.start[0], jetzt[1] - ziehe.start[1]];
    if (!ziehe.bewegt && Math.hypot(...d) < 1.5) return;     // kleine Zitterer zählen als Tippen
    ziehe.bewegt = true;
    if (ziehe.art === "schiri") { st.schiri = imFeld([ziehe.wert[0] + d[0] * FEIN, ziehe.wert[1] + d[1] * FEIN]); zeichneSchiri(); return; }
    st[ziehe.art] = klemme(ziehe.wert + d[0] * FEIN, ...GRENZEN[ziehe.art]);
    st.innen[ziehe.art] = false;                 // wer zieht, holt ihn an die Seitenlinie
    zeichneAssistenten(); zeichneArKnoepfe();
  });
  const loslassen = (ev) => {
    if (!ziehe || ev.pointerId !== ziehe.id) return;
    if (ziehe.art === "schiri" && !ziehe.bewegt && ziehe.tippen && ev.type === "pointerup") { st.schiri = ziehe.tippen; zeichneSchiri(); }
    ziehe = null;
  };
  platz.addEventListener("pointerup", loslassen);
  platz.addEventListener("pointercancel", loslassen);
  platz.addEventListener("keydown", (ev) => {
    const ar = ev.target.closest?.(".tp-ar");
    const richtung = {ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1}[ev.key];
    if (!ar || st.phase !== "stellen" || !richtung) return;
    ev.preventDefault();
    const k = ar.dataset.ar;
    st[k] = klemme(st[k] + richtung * (st.szene.dreh ? -1 : 1), ...GRENZEN[k]);
    st.innen[k] = false;
    zeichneAssistenten(); zeichneArKnoepfe();
    platz.querySelector(`[data-ar="${k}"]`)?.focus();
  });
  function weiter() {
    if (st.nr === RUNDE - 1) neueRunde(); else { st.nr += 1; ladeSzene(); }
    wurzel.scrollIntoView({block: "start", behavior: ruhig() ? "auto" : "smooth"});
  }
  $("weiter").addEventListener("click", weiter);
  $("ueberspringen").addEventListener("click", weiter);
  $("haupt").addEventListener("click", () => {
    if (!st.schiri) { $("anweisung").textContent = "Tippe zuerst aufs Feld, wo der Schiri stehen soll."; return; }
    pruefen();
  });
  $("neben").addEventListener("click", abspielen);
  $("start").addEventListener("click", abspielen);
  $("zu").addEventListener("click", schliessen);
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") schliessen(); });   // greift nur im Vollbild
  hochkant.addEventListener("change", ausrichten);

  ausrichten();
  neueRunde();
  return Object.freeze({zustand: st, ladeSzene, neueRunde});
}
