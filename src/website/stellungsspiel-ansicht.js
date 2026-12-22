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
//  zieht man an ihrer Seitenlinie oder an der Zugfläche hinter der Torlinie,
//  wo der Finger den Assistenten nicht verdeckt. Solange gestellt wird, scrollt
//  das Feld die Seite nicht.
// ============================================================
import {Q, DIAGONALE, erzeugeSzene, bewerte, karte, bewerteAssistent, deckungsschatten, mix, klemme} from "./stellungsspiel-logik.js";

const NS = "http://www.w3.org/2000/svg";
const RUNDE = 5;
const LAUFEND = ["Aufbau", "Angriff", "Konter", "Flügel"];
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
    <div class="tp-hud-zahl"><strong data-st="punkte">0</strong><span>Punkte</span></div>
  </div>
  <ol class="tp-schritte" data-st="schritte" aria-label="Fortschritt der Runde">${"<li></li>".repeat(RUNDE)}</ol>
  <div class="tp-feld">
    <svg data-st="platz" role="img" aria-label="Spielfeld von oben. Gelb greift an, Weiß verteidigt, der Schiri ist schwarz.">
      <defs>
        <marker id="tp-spitze" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path class="tp-spitze" d="M0 0L10 5L0 10z" /></marker>
        <clipPath id="tp-feldrand"><rect width="105" height="68" /></clipPath>
        <pattern id="tp-streifen" width="21" height="68" patternUnits="userSpaceOnUse"><rect class="tp-rasen" width="10.5" height="68" /><rect class="tp-rasen-streifen" x="10.5" width="10.5" height="68" /></pattern>
      </defs>
      <g data-st="welt">
        <rect class="tp-rasen-rand" x="-14" y="-8" width="133" height="84" />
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
  <p class="tp-anweisung" data-st="anweisung" aria-live="polite"></p>
  <div class="tp-aktionen">
    <button type="button" class="tp-knopf" data-st="haupt">Szene abspielen</button>
    <button type="button" class="tp-knopf-neben" data-st="neben" hidden>Nochmal ansehen</button>
  </div>
</section>

<section class="tp-auswertung" data-st="auswertung" aria-label="Auswertung der Szene" hidden>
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
 */
export function erstelleStellungsspiel({ wurzel, beiRueckmeldung }) {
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
      platz.setAttribute("viewBox", "-8 -14 84 133");
      welt.setAttribute("transform", "matrix(0 -1 1 0 0 105)");
    } else {
      platz.setAttribute("viewBox", "-14 -8 133 84");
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
    Object.assign(st, {schiri: null, ar1: 26, ar2: 79, phase: "start", ergebnis: null, t: 0});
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
    male(s.ang, "tp-ang");
    male(s.abw, "tp-abw");
    const [bx, by] = T(lage(s.ball, t));
    el("circle", {cx: bx, cy: by, r: .95, class: "tp-ball"}, g);
  }

  function zeichnePfeile() {
    const g = $("pfeile");
    g.replaceChildren();
    for (const b of [...st.szene.ang, ...st.szene.abw]) {
      const a = T(b[1]), e = T(b[2]);
      const dx = e[0] - a[0], dy = e[1] - a[1], l = Math.hypot(dx, dy);
      if (l < .8) continue;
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
      const [x, y] = T([st[k], yRoh]);
      const grp = el("g", allein ? {"aria-hidden": "true"}
        : {class: "tp-ar", tabindex: 0, role: "slider", "aria-label": `Assistent mit ${k === "ar1" ? "roter" : "gelber"} Fahne verschieben`,
          "aria-valuemin": 0, "aria-valuemax": 105, "aria-valuenow": Math.round(st[k]), "data-ar": k}, g);
      el("rect", {x: x - 6, y: y - 4, width: 12, height: 8, class: "tp-ar-flaeche"}, grp);
      el("line", {x1: x, y1: y - 2, x2: x, y2: y + 2, class: "tp-ar-stab"}, grp);
      el("path", {d: `M${x} ${y - 2}h2.4l-.6 1.1.6 1.1H${x}z`, class: allein ? "tp-fahne-grau" : (k === "ar1" ? "tp-fahne-rot" : "tp-fahne-gelb")}, grp);
      el("circle", {cx: x, cy: y + 1.6, r: 1.2, class: allein ? "tp-ar-person tp-grau" : "tp-ar-person"}, grp);
    }
  }

  // Zugflächen der Assistenten (Feldkoordinaten, ungedreht): der Streifen an
  // ihrer Seitenlinie und die Fläche hinter der Torlinie ihrer Hälfte.
  const ZONEN = {ar1: [[-14, -8, 52.5, 0], [-14, -8, 0, 30]], ar2: [[52.5, 68, 119, 76], [105, 38, 119, 76]]};
  const rechteck = ([x0, y0, x1, y1]) => {
    const [a, b] = [T([x0, y0]), T([x1, y1])];
    return {x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(a[0] - b[0]), height: Math.abs(a[1] - b[1])};
  };
  function zeichneGriffe() {
    const g = $("griffe");
    g.replaceChildren();
    if (!st.szene || st.szene.allein || st.phase !== "stellen") return;
    for (const k of ["ar1", "ar2"]) {
      for (const z of ZONEN[k]) el("rect", {...rechteck(z), class: "tp-ar-zone", "data-ar": k}, g);
      // Sichtbarer Griff hinter der Torlinie: Schiene mit Pfeilen in Laufrichtung,
      // etwas nach innen gerückt, damit der Daumen nicht an den Bildschirmrand muss.
      const hinten = ZONEN[k][1], mx = (hinten[0] + hinten[2]) / 2, my = k === "ar1" ? 5 : 63;
      el("rect", {...rechteck([mx - 6, my - 3, mx + 6, my + 3]), rx: 3, class: "tp-griff", "data-ar": k}, g);
      const [ax, ay] = T([mx, my]), r = T([mx + 1, my]), u = [r[0] - ax, r[1] - ay];
      const spitze = (sg) => `M${ax + u[0] * sg * 1.6 - u[1] * 1.1} ${ay + u[1] * sg * 1.6 + u[0] * 1.1}L${ax + u[0] * sg * 3.2} ${ay + u[1] * sg * 3.2}L${ax + u[0] * sg * 1.6 + u[1] * 1.1} ${ay + u[1] * sg * 1.6 - u[0] * 1.1}`;
      el("path", {d: spitze(1) + spitze(-1), class: "tp-griff-pfeil"}, g);
      el("circle", {cx: ax, cy: ay, r: .9, class: k === "ar1" ? "tp-fahne-rot" : "tp-fahne-gelb", "data-ar": k}, g);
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

  function abspielen() {
    cancelAnimationFrame(st.anim);
    for (const n of ["karte", "loesung", "pfeile"]) $(n).replaceChildren();
    $("auswertung").hidden = true;
    st.phase = "laeuft"; oberflaeche();
    const dauer = ruhig() ? 1 : 3000, start = performance.now();
    const schritt = (jetzt) => {
      const t = Math.min(1, (jetzt - start) / dauer);
      zeichne(t);
      if (t < 1) st.anim = requestAnimationFrame(schritt);
      else { st.phase = "stellen"; zeichnePfeile(); oberflaeche(); }
    };
    st.anim = requestAnimationFrame(schritt);
  }

  function regelZeile(r) {
    const s = stufe(r.wert);
    const li = document.createElement("li");
    li.className = "tp-regel";
    li.dataset.stufe = s;
    const kopf = document.createElement("div");
    kopf.className = "tp-regel-kopf";
    const name = document.createElement("strong");
    name.textContent = r.name;
    const marke = document.createElement("span");
    marke.className = "tp-stufe";
    marke.textContent = STUFENWORT[s];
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
    const ar1 = s.allein ? null : bewerteAssistent(st.ar1, s.ar1);
    const ar2 = s.allein ? null : bewerteAssistent(st.ar2, s.ar2);
    const summe = s.allein ? b.punkte : Math.round(b.punkte * .6 + ar1 * .2 + ar2 * .2);
    st.punkte[st.nr] = summe; st.phase = "geprueft";
    st.ergebnis = {szene: s.seed, art: s.art, x: st.schiri[0], y: st.schiri[1], punkte: b.punkte};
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
      text: s.art === "Strafstoß" ? "Beim Strafstoß steht ein Assistent auf der Torlinie, der andere auf Höhe des vorletzten Verteidigers in seiner Hälfte."
        : s.art === "Eckstoß" ? "Beim Eckstoß steht ein Assistent an der Torlinie, der andere auf Höhe des vorletzten Verteidigers oder an der Mittellinie."
          : "Jeder Assistent hält in seiner Hälfte die Höhe des vorletzten Verteidigers (Torwart zählt mit) oder des Balls, wenn der weiter vorn ist. Steht dort keiner, an der Mittellinie."}));
    $("regeln").replaceChildren(...regeln);
    const erfuellt = regeln.filter((r) => r.dataset.stufe === "gut").length;
    $("warum-titel").textContent = `Warum? ${erfuellt} von ${regeln.length} Regeln erfüllt`;
    rueckmeldungZuruecksetzen();
    $("auswertung").hidden = false;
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
    const s = st.szene, letzte = st.nr === RUNDE - 1;
    const summe = st.punkte.reduce((a, b) => a + (b || 0), 0);
    $("titel").textContent = `Szene ${st.nr + 1} von ${RUNDE}`;
    const pillen = [s.art, s.allein ? "Ohne neutrale Assistenten" : "Mit Assistenten"];
    if (s.torwartRaus) pillen.push("Torwart weit vor dem Tor");
    $("pillen").replaceChildren(...pillen.map((t) => { const p = document.createElement("span"); p.className = "tp-pille"; p.textContent = t; return p; }));
    $("punkte").textContent = summe;
    [...$("schritte").children].forEach((li, i) => {
      li.dataset.zustand = st.punkte[i] != null ? "fertig" : i === st.nr ? "jetzt" : "offen";
    });

    wurzel.classList.toggle("tp-stellen", st.phase === "stellen");
    zeichneGriffe();
    const haupt = $("haupt"), neben = $("neben");
    neben.hidden = st.phase === "start" || st.phase === "laeuft";
    haupt.disabled = st.phase === "laeuft";
    // Nach dem Prüfen führt der Weg über die Einschätzung unten, nicht direkt zur nächsten Szene.
    haupt.hidden = st.phase === "geprueft";
    haupt.dataset.aktion = {start: "abspielen", laeuft: "abspielen", stellen: "pruefen", geprueft: "weiter"}[st.phase];
    haupt.textContent = {
      start: "Szene abspielen", laeuft: "Szene läuft …", stellen: "Stellung prüfen",
      geprueft: letzte ? "Neue Runde starten" : "Nächste Szene",
    }[st.phase];

    $("anweisung").textContent = {
      start: s.art === "Rudel" ? "Ein Pass, dann ein Foul. Schau dir an, wer zum Foulort läuft."
        : s.allein ? "Schau dir an, wohin der Ball läuft. Danach tippst du, wo der Schiri steht. Die Assistenten zeigen hier nur Aus an."
        : "Schau dir an, wohin der Ball läuft. Danach setzt du den Schiri und ziehst die beiden Fähnchen auf die richtige Höhe.",
      laeuft: "Die Szene läuft …",
      stellen: st.schiri ? (s.allein ? "Zum Verschieben irgendwo im Feld ziehen. Passt es? Dann prüfen." : "Fähnchen am Rand neben dem Feld ziehen, dann prüfen.")
        : s.art === "Rudel" ? "Die Spieler laufen zusammen. Wo stehst du jetzt? Tippe aufs Feld."
          : (LAUFEND.includes(s.art) ? "Wo stehst du in diesem Moment? Tippe aufs Feld." : "Wo stehst du jetzt? Tippe aufs Feld."),
      geprueft: (letzte ? `Runde geschafft: ${summe} von ${RUNDE * 100} Punkten. ` : "") + "Gelb zeigt, wo alle Regeln erfüllt sind. Passt das? Darunter gibst du deine Einschätzung ab.",
    }[st.phase];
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
    zeichneAssistenten();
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
    zeichneAssistenten();
    platz.querySelector(`[data-ar="${k}"]`)?.focus();
  });
  function weiter() {
    if (st.nr === RUNDE - 1) neueRunde(); else { st.nr += 1; ladeSzene(); }
    wurzel.scrollIntoView({block: "start", behavior: ruhig() ? "auto" : "smooth"});
  }
  $("weiter").addEventListener("click", weiter);
  $("ueberspringen").addEventListener("click", weiter);
  $("haupt").addEventListener("click", () => {
    const aktion = $("haupt").dataset.aktion;
    if (aktion === "abspielen") abspielen();
    else if (aktion === "pruefen") {
      if (!st.schiri) { $("anweisung").textContent = "Tippe zuerst aufs Feld, wo der Schiri stehen soll."; return; }
      pruefen();
    } else weiter();
  });
  $("neben").addEventListener("click", abspielen);
  hochkant.addEventListener("change", ausrichten);

  ausrichten();
  neueRunde();
  return Object.freeze({zustand: st, ladeSzene});
}
