// ============================================================
//  Blickfeld: Wahrnehmungstest nach dem Muster des UFOV-Tests
// ------------------------------------------------------------
//  Teil 1 nur Mitte (Gelb oder Gelb-Rot), Teil 2 dazu ein Ball am Rand,
//  Teil 3 dazu weiße Störscheiben. Die Anzeigezeit passt sich an:
//  zwei richtig in Folge kürzer, ein Fehler länger (pendelt bei etwa
//  70 % Treffern). Der Wert ist der Schnitt der letzten sechs Wendepunkte.
//  Simulation am 20.12.2026: Bei 24 Durchgängen streut der Wert um etwa
//  ±15 % von Runde zu Runde.
// ============================================================

export const DURCHGAENGE = 24;
export const STARTZEIT = 250;
const RICHTUNGEN = 8, RINGE = [24, 41];
const LIGEN = [[400, "Kreisklasse"], [250, "Kreisliga"], [160, "Bezirksliga"], [110, "Landesliga"], [75, "Oberliga"], [50, "Regionalliga"], [35, "3. Liga"], [25, "Bundesliga"], [0, "WM-Finale"]];
const FAKTOR = {1: .45, 2: 1, 3: 1.7};
export const TEILE = {
  1: "In der Mitte blitzt eine Karte auf. Gelb oder Gelb-Rot?",
  2: "Wie Teil 1, und gleichzeitig blitzt irgendwo am Rand ein Ball auf, nah oder weit außen. Danach: Karte und Richtung des Balls.",
  3: "Wie Teil 2, aber zwischen vielen weißen Scheiben. Nur der echte Ball mit Muster zählt.",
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

export function neueAufgabe(teil, zufall = Math.random) {
  const a = {karte: zufall() < .5 ? "gelb" : "gelbrot"};
  if (teil >= 2) { a.ort = Math.floor(zufall() * RICHTUNGEN); a.ring = RINGE[Math.floor(zufall() * RINGE.length)]; }
  if (teil === 3) {
    a.stoerer = [];
    const ziel = punkt(a.ort, a.ring);
    for (const ring of [16, 24, 32.5, 41]) {
      const n = Math.round(ring * .55), versatz = zufall() * Math.PI;
      for (let i = 0; i < n; i++) {
        const w = versatz + i * 2 * Math.PI / n, p = [50 + Math.cos(w) * ring, 50 + Math.sin(w) * ring];
        if (Math.hypot(p[0] - ziel[0], p[1] - ziel[1]) > 5.5) a.stoerer.push(p);
      }
    }
  }
  return a;
}

// ---------- Anzeige ----------
export function erstelleBlickfeld({ $, beiFertig }) {
  const c = $("bf-flaeche"), ctx = c.getContext("2d");
  const z = {teil: 1, phase: "start", messung: neueMessung(), aufgabe: null, karte: null, demo: false};
  const farbe = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  let F = {};

  function groesse() {
    const r = c.getBoundingClientRect(), d = devicePixelRatio || 1;
    c.width = Math.round(r.width * d); c.height = Math.round(r.height * d);
    ctx.setTransform(c.width / 100, 0, 0, c.height / 100, 0, 0);
    F = {grund: farbe("--marke-dunkel"), weiss: farbe("--flaeche"), gelb: farbe("--karte-gelb"), rot: farbe("--red"),
      gruen: farbe("--green"), leise: farbe("--text-auf-dunkel"), linie: farbe("--marke-hell"), feld: farbe("--marke")};
    if (z.phase === "ort") orteZeigen(); else leer();
  }

  function leer() {
    ctx.fillStyle = F.grund; ctx.fillRect(0, 0, 100, 100);
    ctx.fillStyle = F.weiss; ctx.beginPath(); ctx.arc(50, 50, .8, 0, 7); ctx.fill();
  }

  function scheibe(x, y, ball) {
    ctx.fillStyle = F.weiss; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill();
    if (!ball) return;
    ctx.fillStyle = F.grund;
    ctx.beginPath(); ctx.arc(x, y, .65, 0, 7); ctx.fill();
    for (let k = 0; k < 5; k++) { const w = k * 2 * Math.PI / 5 - Math.PI / 2; ctx.beginPath(); ctx.arc(x + Math.cos(w) * 1.55, y + Math.sin(w) * 1.55, .5, 0, 7); ctx.fill(); }
  }

  function reiz(a) {
    leer();
    for (const [x, y] of a.stoerer || []) scheibe(x, y, false);
    ctx.save(); ctx.beginPath(); ctx.roundRect(47.8, 46.6, 4.4, 6.4, .6); ctx.clip();
    ctx.fillStyle = F.gelb; ctx.fillRect(47.8, 46.6, 4.4, 6.4);
    if (a.karte === "gelbrot") { ctx.fillStyle = F.rot; ctx.beginPath(); ctx.moveTo(52.2, 46.6); ctx.lineTo(52.2, 53); ctx.lineTo(47.8, 53); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    if (a.ort != null) scheibe(...punkt(a.ort, a.ring), true);
  }

  function maske() {
    const farben = [F.gelb, F.rot, F.weiss, F.gruen, F.linie, F.feld];
    ctx.fillStyle = F.grund; ctx.fillRect(0, 0, 100, 100);
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = farben[i % farben.length];
      const x = Math.random() * 100, y = Math.random() * 100, g = 1.2 + Math.random() * 2.4;
      if (i % 3) ctx.fillRect(x, y, g, g); else { ctx.beginPath(); ctx.arc(x, y, g * .7, 0, 7); ctx.fill(); }
    }
  }

  function orteZeigen(markiert) {
    leer();
    ctx.font = "600 3.2px Inter, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let i = 0; i < 8; i++) {
      const [x, y] = punkt(i, 33);
      ctx.strokeStyle = F.feld; ctx.lineWidth = .4;
      ctx.beginPath(); ctx.moveTo(...punkt(i, 8)); ctx.lineTo(...punkt(i, 46)); ctx.stroke();
      ctx.fillStyle = markiert === i ? F.gelb : F.feld;
      ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill();
      ctx.fillStyle = markiert === i ? F.grund : F.leise; ctx.fillText(String(i + 1), x, y);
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
    z.phase = "zeigen"; oberflaeche(); leer();
    await new Promise((r) => setTimeout(r, 700 + Math.random() * 500));
    z.aufgabe = neueAufgabe(z.teil);
    await zeige(z.aufgabe, z.demo ? 1500 : z.messung.ms);
    z.phase = "karte"; oberflaeche();
    $("bf-gelb").focus();
  }

  function karteGewaehlt(k) {
    if (z.phase !== "karte") return;
    z.karte = k;
    if (z.teil === 1) { auswerten(null); return; }
    z.phase = "ort"; oberflaeche(); orteZeigen();
  }

  function auswerten(ort) {
    if (z.teil >= 2 && z.phase !== "ort") return;
    if (z.teil >= 2) orteZeigen(ort); else leer();
    const a = z.aufgabe;
    const karteOk = z.karte === a.karte, ortOk = z.teil === 1 || ort === a.ort, richtig = karteOk && ortOk;
    ctx.font = "700 6px Inter, sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = richtig ? F.gruen : F.rot;
    ctx.fillText(richtig ? "Richtig" : !karteOk ? "Karte falsch" : "Richtung falsch", 50, 60);
    z.phase = "pause"; oberflaeche();
    if (z.demo) { setTimeout(() => { z.demo = false; z.phase = "start"; leer(); oberflaeche(); }, 900); return; }
    z.messung = nachAntwort(z.messung, richtig);
    if (z.messung.nr >= DURCHGAENGE) setTimeout(ende, 600); else setTimeout(durchgang, 650);
  }

  function ende() {
    z.phase = "ende";
    const ms = messwert(z.messung);
    $("bf-ergebnis-titel").textContent = `Teil ${z.teil}: ${ms} Millisekunden · ${ligaFuer(ms, z.teil)}`;
    $("bf-ergebnis-text").textContent = `So kurz durfte das Bild sein, damit du noch meistens richtig lagst (${z.messung.treffer} von ${DURCHGAENGE} richtig). Kleiner ist besser. Ein Augenzwinkern dauert etwa 100 bis 150 Millisekunden.`;
    $("bf-ergebnis").hidden = false;
    oberflaeche(); leer();
    beiFertig?.({teil: z.teil, wertMs: ms, treffer: z.messung.treffer, durchgaenge: DURCHGAENGE});
  }

  function starte(demo) {
    Object.assign(z, {messung: neueMessung(), demo: !!demo});
    if (!demo) $("bf-ergebnis").hidden = true;
    durchgang();
  }

  function oberflaeche() {
    const laeuft = ["zeigen", "karte", "ort", "pause"].includes(z.phase);
    $("bf-start-reihe").hidden = laeuft;
    $("bf-karte-reihe").hidden = z.phase !== "karte";
    $("bf-ort-hinweis").hidden = z.phase !== "ort";
    $("bf-start").textContent = z.phase === "ende" ? `Teil ${z.teil} nochmal` : `Teil ${z.teil} starten`;
    $("bf-beschreibung").textContent = TEILE[z.teil];
    const zeigeWerte = !z.demo && z.phase !== "start";
    const ms = z.phase === "ende" ? messwert(z.messung) : z.messung.ms;
    $("bf-zeit").textContent = zeigeWerte ? `${ms} ms` : (z.demo ? "Zeitlupe" : "–");
    $("bf-durchgang").textContent = `${z.demo ? 0 : Math.min(z.messung.nr + (laeuft ? 1 : 0), DURCHGAENGE)}/${DURCHGAENGE}`;
    $("bf-liga").textContent = zeigeWerte ? ligaFuer(ms, z.teil) : "–";
    for (const b of document.querySelectorAll("[data-bf-teil]")) {
      b.disabled = laeuft;
      b.setAttribute("aria-pressed", String(Number(b.dataset.bfTeil) === z.teil));
    }
  }

  $("bf-start").addEventListener("click", () => starte(false));
  $("bf-beispiel").addEventListener("click", () => starte(true));
  $("bf-gelb").addEventListener("click", () => karteGewaehlt("gelb"));
  $("bf-gelbrot").addEventListener("click", () => karteGewaehlt("gelbrot"));
  c.addEventListener("pointerdown", (ev) => {
    if (z.phase !== "ort") return;
    const r = c.getBoundingClientRect();
    const i = richtungAusTipp((ev.clientX - r.left) / r.width * 100 - 50, (ev.clientY - r.top) / r.height * 100 - 50);
    if (i !== null) auswerten(i);
  });
  document.addEventListener("keydown", (ev) => {
    if ($("bf-bereich").hidden) return;
    if (z.phase === "karte" && /^[gG]$/.test(ev.key)) karteGewaehlt("gelb");
    if (z.phase === "karte" && /^[rR]$/.test(ev.key)) karteGewaehlt("gelbrot");
    if (z.phase === "ort" && /^[1-8]$/.test(ev.key)) auswerten(Number(ev.key) - 1);
  });
  for (const b of document.querySelectorAll("[data-bf-teil]")) b.addEventListener("click", () => {
    z.teil = Number(b.dataset.bfTeil); z.phase = "start"; $("bf-ergebnis").hidden = true; oberflaeche(); leer();
  });
  addEventListener("resize", groesse);

  return Object.freeze({
    zustand: z,
    zeigen() { groesse(); oberflaeche(); },
    karteGewaehlt, auswerten,
  });
}
