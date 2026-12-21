// Beobachten · Minikarte (B7).
// Nachträglich festhalten, wo die Szene war und wo die beobachtete Person
// stand. Koordinaten in Metern auf einem 105 × 68-Feld, Angriff egal.
// Jeder Tipp meldet den ganzen Ort über beiAenderung(ort|null).
const LINIEN = `
  <rect class="bo-mk-rasen" x="-4" y="-4" width="113" height="76" />
  <g class="bo-mk-linien">
    <rect x="0" y="0" width="105" height="68" />
    <line x1="52.5" y1="0" x2="52.5" y2="68" />
    <circle cx="52.5" cy="34" r="9.15" />
    <rect x="0" y="13.84" width="16.5" height="40.32" /><rect x="88.5" y="13.84" width="16.5" height="40.32" />
    <rect x="0" y="24.84" width="5.5" height="18.32" /><rect x="99.5" y="24.84" width="5.5" height="18.32" />
  </g>`;
const ZIELE = [{ id: "szene", wort: "Szene" }, { id: "schiri", wort: "Beobachtete Person" }];
const klemme = (w, a, b) => Math.min(b, Math.max(a, w));
const rund = (w) => Math.round(w * 10) / 10;

export function erstelleMinikarte({ wurzel, ort, beiAenderung }) {
  let stand = { szene: ort?.szene ?? null, schiri: ort?.schiri ?? null };
  let ziel = stand.szene ? "schiri" : "szene";

  wurzel.innerHTML = `
    <div class="bo-chips" role="group" aria-label="Was setzt der nächste Tipp?">
      ${ZIELE.map((z) => `<button type="button" class="bo-chip" data-mk-ziel="${z.id}">${z.wort} setzen</button>`).join("")}
    </div>
    <svg class="bo-minikarte" viewBox="-4 -4 113 76" role="img" aria-label="Spielfeld von oben. Tippen setzt den gewählten Punkt.">
      ${LINIEN}<line class="bo-mk-verbindung" data-mk="linie" /><circle class="bo-mk-szene" data-mk="szene" r="2.4" /><circle class="bo-mk-schiri" data-mk="schiri" r="1.8" />
    </svg>
    <div class="bo-blattfuss"><button type="button" class="bo-knopf-leise" data-mk-weg>Ort entfernen</button></div>
    <p class="bo-stand" data-mk="text"></p>`;
  const svg = wurzel.querySelector("svg");
  const el = (n) => wurzel.querySelector(`[data-mk="${n}"]`);

  function zeichne() {
    for (const z of ZIELE) {
      const knopf = wurzel.querySelector(`[data-mk-ziel="${z.id}"]`);
      knopf.setAttribute("aria-pressed", String(ziel === z.id));
      const p = stand[z.id], kreis = el(z.id);
      kreis.toggleAttribute("hidden", !p);
      if (p) { kreis.setAttribute("cx", p[0]); kreis.setAttribute("cy", p[1]); }
    }
    const l = el("linie");
    l.toggleAttribute("hidden", !(stand.szene && stand.schiri));
    if (stand.szene && stand.schiri) {
      l.setAttribute("x1", stand.szene[0]); l.setAttribute("y1", stand.szene[1]);
      l.setAttribute("x2", stand.schiri[0]); l.setAttribute("y2", stand.schiri[1]);
    }
    const abstand = stand.szene && stand.schiri ? Math.round(Math.hypot(stand.szene[0] - stand.schiri[0], stand.szene[1] - stand.schiri[1])) : null;
    el("text").textContent = abstand !== null ? `Abstand etwa ${abstand} m` : stand.szene ? "Jetzt tippen, wo die Person stand" : "Tippen, wo die Szene war";
    wurzel.querySelector("[data-mk-weg]").hidden = !stand.szene && !stand.schiri;
  }

  function melden() {
    beiAenderung(stand.szene || stand.schiri ? { szene: stand.szene, schiri: stand.schiri } : null);
  }

  const aus = new AbortController();
  svg.addEventListener("click", (e) => {
    const m = svg.getScreenCTM();
    if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    stand = { ...stand, [ziel]: [rund(klemme(p.x, -4, 109)), rund(klemme(p.y, -4, 72))] };
    if (ziel === "szene" && !stand.schiri) ziel = "schiri";
    zeichne();
    melden();
  }, { signal: aus.signal });
  wurzel.addEventListener("click", (e) => {
    const k = e.target.closest("button");
    if (!k) return;
    if (k.dataset.mkZiel) { ziel = k.dataset.mkZiel; zeichne(); }
    if (k.hasAttribute("data-mk-weg")) { stand = { szene: null, schiri: null }; ziel = "szene"; zeichne(); melden(); }
  }, { signal: aus.signal });

  zeichne();
  return { zerstoeren: () => { aus.abort(); wurzel.replaceChildren(); } };
}
