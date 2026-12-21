// ============================================================
//  Stellungsspiel: Spielfeld, Ablauf und Auswertung im Browser
// ------------------------------------------------------------
//  Die Regeln stehen in stellungsspiel-logik.js. Diese Datei zeichnet
//  nur: Szene abspielen, Schiri setzen, Fähnchen ziehen, prüfen.
//  Gerechnet wird immer mit Angriff nach rechts; ist die Szene gedreht,
//  dreht T() nur die Anzeige.
// ============================================================
import {Q, DIAGONALE, erzeugeSzene, bewerte, karte, bewerteAssistent, mix, klemme} from "./stellungsspiel-logik.js";

const NS = "http://www.w3.org/2000/svg";
const RUNDE = 5;
const LAUFEND = ["Aufbau", "Angriff", "Konter", "Flügel"];

const el = (tag, attrs, eltern) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (eltern) eltern.appendChild(e);
  return e;
};
const lage = (b, t) => {
  const s = t < .5 ? 0 : 1, u = t < .5 ? t * 2 : (t - .5) * 2;
  return [mix(b[s][0], b[s + 1][0], u), mix(b[s][1], b[s + 1][1], u)];
};
const stufe = (w) => w >= 85 ? ["b-marke-gut", "erfüllt"] : w >= 50 ? ["b-marke-offen", "teilweise"] : ["b-marke-fehler", "nicht erfüllt"];

export function erstelleStellungsspiel({ $, beiGeprueft }) {
  const st = {seeds: [], nr: 0, punkte: [], szene: null, schiri: null, ar1: 26, ar2: 79, phase: "start", anim: 0, ergebnis: null};
  const T = (p) => st.szene.dreh ? [105 - p[0], 68 - p[1]] : p;
  const ebene = (name) => $("st-" + name);

  function neueRunde() {
    const basis = Math.floor(Math.random() * 900000) + 1000;
    st.seeds = Array.from({length: RUNDE}, (_, i) => basis + i * 13);
    st.nr = 0; st.punkte = [];
    ladeSzene();
  }

  function ladeSzene() {
    cancelAnimationFrame(st.anim);
    st.szene = erzeugeSzene(st.seeds[st.nr]);
    st.schiri = null; st.ar1 = 26; st.ar2 = 79; st.phase = "start"; st.ergebnis = null;
    $("st-ergebnis").hidden = true;
    for (const name of ["karte", "loesung", "pfeile", "schiri"]) ebene(name).replaceChildren();
    zeichne(0); zeichneAssistenten(); oberflaeche();
  }

  function zeichne(t) {
    const s = st.szene, g = ebene("spieler");
    g.replaceChildren();
    const male = (liste, klasse) => liste.forEach((b, i) => {
      const [x, y] = T(lage(b, t));
      el("circle", {cx: x, cy: y, r: 1.6, class: "tp-spieler " + klasse}, g);
      el("text", {x, y: y + .6, class: "tp-nummer " + klasse, "text-anchor": "middle"}, g).textContent = i + 1;
    });
    male(s.ang, "tp-ang");
    male(s.abw, "tp-abw");
    const [bx, by] = T(lage(s.ball, t));
    el("circle", {cx: bx, cy: by, r: .9, class: "tp-ball"}, g);
  }

  function zeichnePfeile() {
    const g = ebene("pfeile");
    g.replaceChildren();
    for (const b of [...st.szene.ang, ...st.szene.abw]) {
      const a = T(b[1]), e = T(b[2]);
      const dx = e[0] - a[0], dy = e[1] - a[1], l = Math.hypot(dx, dy);
      if (l < 1) continue;
      el("line", {x1: e[0], y1: e[1], x2: e[0] + dx / l * 5, y2: e[1] + dy / l * 5, class: "tp-pfeil", "marker-end": "url(#st-spitze)"}, g);
    }
  }

  function zeichneSchiri() {
    const g = ebene("schiri");
    g.replaceChildren();
    if (!st.schiri) return;
    const [x, y] = T(st.schiri);
    el("circle", {cx: x, cy: y, r: 1.9, class: "tp-schiri"}, g);
    el("text", {x, y: y - 2.8, class: "tp-schiri-text", "text-anchor": "middle"}, g).textContent = "Schiri";
  }

  // ar1 läuft (ungedreht) oben links, ar2 unten rechts.
  function zeichneAssistenten() {
    const g = ebene("assistenten"), allein = st.szene.allein;
    g.replaceChildren();
    for (const [k, yRoh] of [["ar1", -2.6], ["ar2", 70.6]]) {
      const [x, y] = T([st[k], yRoh]);
      const name = x < 52.5 ? "Assistent links" : "Assistent rechts";
      const grp = el("g", allein ? {"aria-hidden": "true"}
        : {class: "tp-ar", tabindex: 0, role: "slider", "aria-label": name + " verschieben", "aria-valuemin": 0, "aria-valuemax": 105, "aria-valuenow": Math.round(x), "data-ar": k}, g);
      el("rect", {x: x - 3, y: y - 2.4, width: 6, height: 4.8, class: "tp-ar-flaeche"}, grp);
      el("line", {x1: x, y1: y - 2, x2: x, y2: y + 2, class: "tp-ar-stab"}, grp);
      el("path", {d: `M${x} ${y - 2}h2.4l-.6 1.1.6 1.1H${x}z`, class: allein ? "tp-fahne-grau" : (k === "ar1" ? "tp-fahne-rot" : "tp-fahne-gelb")}, grp);
      el("circle", {cx: x, cy: y + 1.6, r: 1.2, class: allein ? "tp-ar-person tp-grau" : "tp-ar-person"}, grp);
      if (allein) el("text", {x, y: y < 34 ? y - 2.6 : y + 4.4, class: "tp-ar-text", "text-anchor": "middle"}, g).textContent = "Vereinsassistent: nur Aus";
    }
  }

  function zeigeKarte(b, zellen) {
    const g = ebene("karte");
    g.replaceChildren();
    for (const [x, y, p] of zellen) {
      if (p < 70) continue;
      const [dx, dy] = T([x, y]);
      el("rect", {x: dx - .52, y: dy - .52, width: 1.04, height: 1.04, class: p >= 85 ? "tp-gut" : "tp-knapp"}, g);
    }
    const l = ebene("loesung");
    l.replaceChildren();
    if (!st.szene.allein) for (const k of ["ar1", "ar2"]) {
      const [x] = T([st.szene[k], 0]);
      el("line", {x1: x, y1: 0, x2: x, y2: 68, class: "tp-arlinie"}, l);
    }
    if (b.liste.some((r) => r.id === "diagonale")) {
      const [a, e] = DIAGONALE.map(T);
      el("line", {x1: a[0], y1: a[1], x2: e[0], y2: e[1], class: "tp-diag"}, l);
    }
  }

  function abspielen() {
    cancelAnimationFrame(st.anim);
    for (const name of ["karte", "loesung", "pfeile"]) ebene(name).replaceChildren();
    $("st-ergebnis").hidden = true;
    st.phase = "laeuft"; oberflaeche();
    const ruhig = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dauer = ruhig ? 1 : 3000, start = performance.now();
    const schritt = (jetzt) => {
      const t = Math.min(1, (jetzt - start) / dauer);
      zeichne(t);
      if (t < 1) st.anim = requestAnimationFrame(schritt);
      else { st.phase = "stellen"; zeichnePfeile(); oberflaeche(); }
    };
    st.anim = requestAnimationFrame(schritt);
  }

  function regelKarte(r) {
    const [klasse, wort] = stufe(r.wert);
    const box = document.createElement("li");
    box.className = "tp-regel";
    const kopf = document.createElement("div");
    kopf.className = "tp-regel-kopf";
    const name = document.createElement("strong");
    name.textContent = r.name;
    const marke = document.createElement("span");
    marke.className = "b-marke " + klasse;
    marke.textContent = wort;
    kopf.append(name, marke);
    const text = document.createElement("p");
    text.textContent = r.text;
    const quelle = document.createElement("small");
    quelle.textContent = r.art === "zahl"
      ? `Grundsatz aus ${r.quelle}. Die Zahl (${r.zahl || "Meterangabe"}) haben wir festgelegt.`
      : `Grundsatz aus ${r.quelle}.`;
    box.append(kopf, text, quelle);
    return box;
  }

  function pruefen() {
    if (!st.schiri) { $("st-hinweis").textContent = "Tippe zuerst aufs Feld, wo der Schiri stehen soll."; return; }
    const s = st.szene, b = bewerte(s, st.schiri);
    const ar1 = s.allein ? null : bewerteAssistent(st.ar1, s.ar1);
    const ar2 = s.allein ? null : bewerteAssistent(st.ar2, s.ar2);
    const summe = s.allein ? b.punkte : Math.round(b.punkte * .6 + ar1 * .2 + ar2 * .2);
    st.punkte[st.nr] = summe; st.phase = "geprueft";
    st.ergebnis = {szene: s.seed, art: s.art, x: st.schiri[0], y: st.schiri[1], punkte: b.punkte};
    const raster = karte(s, 1);
    zeigeKarte(b, raster.zellen); zeichneSchiri(); oberflaeche();

    $("st-summe").textContent = `${summe} von 100 Punkten`;
    const teile = [["Schiri", b.punkte]];
    if (!s.allein) {
      const links = T([s.ar1, 0])[0] < 52.5;
      teile.push([links ? "Assistent links" : "Assistent rechts", ar1], [links ? "Assistent rechts" : "Assistent links", ar2]);
    }
    $("st-teile").replaceChildren(...teile.map(([n, w]) => {
      const d = document.createElement("div"), z = document.createElement("strong"), t = document.createElement("span");
      z.textContent = w; t.textContent = n; d.append(z, t); return d;
    }));
    $("st-diag-legende").hidden = !b.liste.some((r) => r.id === "diagonale");
    $("st-ar-legende").hidden = s.allein;
    $("st-widerspruch").hidden = raster.best.punkte >= 85;
    const regeln = b.liste.map(regelKarte);
    if (!s.allein) regeln.push(regelKarte({name: "Assistenten", wert: Math.min(ar1, ar2), art: "dfb", quelle: Q.regel11,
      text: s.art === "Strafstoß" ? "Beim Strafstoß steht der Assistent auf der Torlinie, der andere auf Höhe des vorletzten Verteidigers in seiner Hälfte."
        : s.art === "Eckstoß" ? "Beim Eckstoß steht der Assistent an der Torlinie, der andere auf Höhe des vorletzten Verteidigers oder an der Mittellinie."
          : "Jeder Assistent hält in seiner Hälfte die Höhe des vorletzten Verteidigers (Torwart zählt mit) oder des Balls, wenn der weiter vorn ist. Steht dort keiner, an der Mittellinie."}));
    $("st-regeln").replaceChildren(...regeln);
    $("st-ergebnis").hidden = false;
    beiGeprueft?.(st.ergebnis);
  }

  function oberflaeche() {
    const s = st.szene, letzte = st.nr === RUNDE - 1;
    const fertig = st.punkte.filter((x) => x != null), summe = fertig.reduce((a, b) => a + b, 0);
    $("st-abspielen").disabled = st.phase === "laeuft";
    $("st-abspielen").textContent = st.phase === "start" ? "Szene abspielen" : "Nochmal abspielen";
    $("st-abspielen").className = st.phase === "start" ? "b-knopf" : "b-knopf-neben";
    $("st-pruefen").hidden = st.phase !== "stellen";
    $("st-weiter").hidden = st.phase !== "geprueft";
    $("st-weiter").textContent = letzte ? "Neue Runde" : "Nächste Szene";
    $("st-untertitel").textContent = `Szene ${st.nr + 1} von ${RUNDE} · Nr. ${s.seed}`;
    const chips = [s.art, s.allein ? "ohne neutrale Assistenten" : "mit Assistenten"];
    if (s.torwartRaus) chips.push("Torwart weit vor dem Tor");
    $("st-chips").replaceChildren(...chips.map((t) => { const c = document.createElement("span"); c.className = "b-marke"; c.textContent = t; return c; }));
    $("st-punkte").textContent = summe;
    $("st-fortschritt").textContent = `${fertig.length}/${RUNDE}`;
    $("st-hinweis").textContent = {
      start: "Schau dir die Szene an. Danach tippst du, wo der Schiri stehen soll" + (s.allein ? ". Die Assistenten zeigen hier nur Aus an." : ", und ziehst die Fähnchen auf die richtige Höhe."),
      laeuft: "Die Szene läuft …",
      stellen: st.schiri ? "Passt alles? Dann prüfen." : (LAUFEND.includes(s.art) ? "Wo stehst du in diesem Moment? Tippe aufs Feld." : "Wo stehst du jetzt? Tippe aufs Feld."),
      geprueft: letzte ? `Runde fertig: ${summe} von ${RUNDE * 100} Punkten.` : "Gelb: wo alle Regeln erfüllt sind. Unten steht, warum.",
    }[st.phase];
  }

  // ---------- Eingaben ----------
  const platz = $("st-platz");
  const punktImFeld = (ev) => {
    const pt = platz.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    return pt.matrixTransform(platz.getScreenCTM().inverse());
  };
  const grenzen = (k) => k === "ar1" ? [0, 52.5] : [52.5, 105];
  let ziehe = null;
  platz.addEventListener("pointerdown", (ev) => {
    if (st.phase !== "stellen") return;
    const ar = ev.target.closest(".tp-ar");
    if (ar) { ziehe = ar.dataset.ar; platz.setPointerCapture(ev.pointerId); return; }
    const p = punktImFeld(ev);
    if (p.x < 0 || p.x > 105 || p.y < 0 || p.y > 68) return;
    st.schiri = T([p.x, p.y]); zeichneSchiri(); oberflaeche();
  });
  platz.addEventListener("pointermove", (ev) => {
    if (!ziehe) return;
    const [a, b] = grenzen(ziehe);
    st[ziehe] = klemme(T([punktImFeld(ev).x, 0])[0], a, b);
    zeichneAssistenten();
  });
  const loslassen = () => { ziehe = null; };
  platz.addEventListener("pointerup", loslassen);
  platz.addEventListener("pointercancel", loslassen);
  platz.addEventListener("keydown", (ev) => {
    const ar = ev.target.closest?.(".tp-ar");
    if (!ar || st.phase !== "stellen" || (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight")) return;
    ev.preventDefault();
    const k = ar.dataset.ar, [a, b] = grenzen(k);
    const schritt = (ev.key === "ArrowRight" ? 1 : -1) * (st.szene.dreh ? -1 : 1);
    st[k] = klemme(st[k] + schritt, a, b);
    zeichneAssistenten();
    platz.querySelector(`[data-ar="${k}"]`)?.focus();
  });
  $("st-abspielen").addEventListener("click", abspielen);
  $("st-pruefen").addEventListener("click", pruefen);
  $("st-weiter").addEventListener("click", () => {
    if (st.nr === RUNDE - 1) neueRunde(); else { st.nr += 1; ladeSzene(); }
  });

  neueRunde();
  return Object.freeze({zustand: st, ladeSzene});
}
