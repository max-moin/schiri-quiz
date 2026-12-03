import { SCHRITTE, BESCHRIFTUNGEN, RICHTUNGEN, schrittGueltig, fertigeAntwort, antwortBeschriftung } from "./szenencheck-ablauf.js";
import { erstelleVollbildSteuerung } from "./szenencheck-vollbild.js";
import { verdrahteAntwortWischen } from "./szenencheck-wischen.js";

const esc = x => String(x ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const titel = { pfiff: "Foul oder weiterspielen?", karte: "Welche persönliche Strafe?", wahl: "Deine Entscheidung", text: "Deine Einschätzung", pruefen: "Deine Entscheidung", video: "Szene ansehen" };
const wiederholenIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6v5h-5M20 11a8 8 0 1 0-1 7"/></svg>';
const zurueckIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg>';
const symbol = wert => `<span class="sc-zeichen sc-zeichen-${wert}" aria-hidden="true">${({ weiterspielen: "▶", foul: "✋", keine: "−" })[wert] || ""}</span>`;

// Die Startkarte und die gesamte YouTube-Bedienung stammen aus dem Wochenquiz.
export function szenenVideo(szene, optionen = {}) {
  return globalThis.SchiriQuizVideoPlayer?.baueVideoEinbettungModal(
    `https://www.youtube.com/watch?v=${encodeURIComponent(szene.youtube)}`,
    szene.start, szene.ende, true, szene.kontext || "", optionen
  );
}

export function starteSzenenSpiel({ stand, entwuerfe = new Map(), speichern, clipLaden, aktualisieren, beimSchliessen }) {
  const shell = document.createElement("section");
  shell.className = "sc-spiel";
  shell.setAttribute("role", "dialog");
  shell.setAttribute("aria-modal", "true");
  shell.setAttribute("aria-label", "Entscheiden · Szenenrunde");
  shell.tabIndex = -1;
  document.body.append(shell);
  const hintergrund = [...document.body.children].filter(e => e !== shell && e.id !== "video-gross-overlay").map(e => [e, e.inert]);
  hintergrund.forEach(([e]) => { e.inert = true; });
  document.body.classList.add("sc-spiel-offen");
  const ausloeser = document.activeElement;
  const portrait = window.matchMedia("(orientation: portrait) and (max-width: 900px) and (pointer: coarse)");
  let position = stand.szenen.findIndex(s => !stand.stimmen[s.id]);
  if (position < 0) position = 0;
  let schritt = "video", nachVideo = null, aktiv = true, busy = false, mediaGeneration = 0;
  let videoOffen = false, eigenesVideo = null, meldung = "", reloadNoetig = false, hochformatErlaubt = false;
  let entferneGesten = null, wischAnimation = null, wischKlickBlockBis = 0, wischRahmen = null;
  const videoVollbild = document.getElementById("sc-video-vollbild");
  const vollbildSteuerung = erstelleVollbildSteuerung({ beiAenderung: aktualisiereVollbild });
  let vollbildExplizit = false;
  const videoVollbildKlick = () => { vollbildExplizit = true; vollbildSteuerung.wechseln(); };
  videoVollbild?.addEventListener("click", videoVollbildKlick);
  const viewport = window.visualViewport;
  const viewportAnpassen = () => {
    // Safari kann mit sichtbarer Adress-/Tableiste wesentlich kürzer sein als
    // das Display. Auch Entscheidungen und Video müssen in dieses Fenster passen.
    if (viewport) {
      document.body.style.setProperty("--sc-hoehe", `${viewport.height}px`);
      document.body.style.setProperty("--sc-oben", `${viewport.offsetTop}px`);
      if (wischRahmen !== null) window.cancelAnimationFrame(wischRahmen);
      wischRahmen = window.requestAnimationFrame(() => { wischRahmen = null; if (aktiv) wischScrollModus(); });
    }
  };
  const szene = () => stand.szenen[position];
  const entwurf = () => {
    const id = szene().id;
    if (!entwuerfe.has(id)) entwuerfe.set(id, { ...(stand.stimmen[id] || {}) });
    return entwuerfe.get(id);
  };
  const mussDrehen = () => portrait.matches && !hochformatErlaubt && schritt !== "text" && schritt !== "fertig";
  const startSchritt = () => SCHRITTE[szene().art]?.[0] || "pruefen";

  function stoppeVideo() {
    mediaGeneration++;
    if (videoOffen) {
      videoOffen = false;
      globalThis.SchiriQuizVideoPlayer?.schliesseVideoGrossansicht();
    }
    if (eigenesVideo) {
      eigenesVideo.pause();
      eigenesVideo.removeAttribute("src");
      eigenesVideo.load();
      eigenesVideo = null;
    }
  }
  function endeVideo() {
    if (!aktiv) return;
    stoppeVideo();
    schritt = nachVideo || startSchritt();
    nachVideo = null;
    render();
  }
  function schliessen() {
    if (!aktiv) return;
    aktiv = false;
    entferneGesten?.();
    wischAnimation?.cancel();
    if (wischRahmen !== null) window.cancelAnimationFrame(wischRahmen);
    stoppeVideo();
    portrait.removeEventListener("change", drehen);
    document.removeEventListener("keydown", tastatur);
    viewport?.removeEventListener("resize", viewportAnpassen);
    viewport?.removeEventListener("scroll", viewportAnpassen);
    videoVollbild?.removeEventListener("click", videoVollbildKlick);
    if (videoVollbild) videoVollbild.hidden = true;
    vollbildSteuerung.aufraeumen();
    document.body.style.removeProperty("--sc-hoehe");
    document.body.style.removeProperty("--sc-oben");
    shell.remove();
    hintergrund.forEach(([e, vorher]) => { e.inert = vorher; });
    document.body.classList.remove("sc-spiel-offen");
    beimSchliessen?.();
    if (ausloeser?.isConnected && !ausloeser.inert) ausloeser.focus();
    else document.querySelector('[data-action="starten"]')?.focus();
  }
  function aktualisiereVollbild(zustand = vollbildSteuerung.zustand()) {
    const buttons = [...shell.querySelectorAll('[data-aktion="vollbild"]')];
    if (videoVollbild) buttons.push(videoVollbild);
    for (const b of buttons) {
      b.hidden = !zustand.verfuegbar;
      b.disabled = zustand.wartet;
      b.textContent = zustand.vollbild ? "Vollbild verlassen" : "Vollbild";
      if (b === videoVollbild) b.textContent = zustand.vollbild ? "⤡" : "⛶";
      b.setAttribute("aria-label", zustand.vollbild ? "Vollbild verlassen" : "Spielansicht im Vollbild öffnen");
      b.setAttribute("aria-pressed", String(zustand.vollbild));
      b.title = zustand.fehlgeschlagen ? "Der Browser hat Vollbild abgelehnt. Erneut versuchen." : b.getAttribute("aria-label");
    }
    const status = shell.querySelector("[data-vollbild-status]");
    if (status) {
      status.hidden = !zustand.fehlgeschlagen || !vollbildExplizit;
      status.textContent = zustand.fehlgeschlagen && vollbildExplizit ? "Vollbild hier nicht verfügbar." : "";
    }
  }
  function bildschirmAktionen() {
    return '<div class="sc-spiel-aktionen"><button data-aktion="vollbild" hidden>Vollbild</button><button data-aktion="schliessen" aria-label="Runde schließen"' + (busy ? ' disabled' : '') + '>✕</button></div>';
  }
  function drehen() {
    if (!aktiv || schritt === "text") return; // Die Bildschirmtastatur darf keine Drehsperre auslösen.
    if (schritt === "video") stoppeVideo();
    render();
    if (!mussDrehen() && schritt === "video") starteVideo();
  }
  function tastatur(e) {
    if (!aktiv || videoOffen) return;
    if (e.key === "Escape" && !busy) { e.preventDefault(); schliessen(); }
    if (e.key === "Tab") {
      const ziele = [...shell.querySelectorAll('button:not(:disabled), summary, textarea, a[href], [tabindex="0"]')].filter(el => el.getClientRects().length);
      const erstes = ziele[0], letztes = ziele.at(-1);
      if (e.shiftKey && (document.activeElement === erstes || !shell.contains(document.activeElement))) { e.preventDefault(); letztes?.focus(); }
      else if (!e.shiftKey && (document.activeElement === letztes || !shell.contains(document.activeElement))) { e.preventDefault(); erstes?.focus(); }
    }
  }

  function knopf(wert, richtung) {
    return `<button type="button" class="sc-antwort sc-richtung-${richtung}" data-wert="${wert}" aria-pressed="${entwurf()[schritt] === wert}">
      ${symbol(wert)}<span>${BESCHRIFTUNGEN[wert]}</span></button>`;
  }
  function entscheidung() {
    if (RICHTUNGEN[schritt]) {
      const richtungen = Object.entries(RICHTUNGEN[schritt]).map(([r, w]) => `${r}: ${BESCHRIFTUNGEN[w]}`).join(". ");
      return `<div class="sc-wischbereich" data-wischflaeche tabindex="0" role="group" aria-label="${titel[schritt]} Wischen oder antippen. ${richtungen}. Alternativ die Pfeiltasten verwenden.">
        <div class="sc-kompass sc-kompass-${schritt}" data-wischkarte>${Object.entries(RICHTUNGEN[schritt]).map(([r, w]) => knopf(w, r)).join("")}</div>
      </div>`;
    }
    if (schritt === "wahl") return `<div class="sc-mehrfach">${(szene().optionen || []).map((o, i) => `<button type="button" class="sc-antwort" data-option="${i}" aria-pressed="${entwurf().wahl === o}"><span>${esc(o)}</span></button>`).join("")}</div>`;
    if (schritt === "text") return `<div class="sc-schreiben"><label class="sc-sr-only" for="sc-spiel-text">Deine Einschätzung</label>
      <textarea id="sc-spiel-text" rows="4" maxlength="1200" placeholder="Schreibe deine Einschätzung …" aria-describedby="sc-text-hilfe sc-text-anzahl">${esc(entwurf().text || "")}</textarea>
      <div class="sc-schreibinfo"><span id="sc-text-hilfe" class="sc-sr-only">Freitext bleibt für andere Schiedsrichter verborgen.</span><span id="sc-text-anzahl">${(entwurf().text || "").length} / 1200</span></div></div>`;
    if (schritt === "pruefen") {
      const a = entwurf();
      return `<div class="sc-pruefen">${a.enthaltung ? '<p class="sc-gewaehlt">Nicht beurteilbar</p>' : SCHRITTE[szene().art].map(f => `<button type="button" class="sc-pruefantwort" data-bearbeiten="${f}"><span>${({ pfiff: "Pfiff", karte: "Persönliche Strafe", wahl: "Auswahl", text: "Einschätzung" })[f]}</span><strong>${esc(["pfiff", "karte"].includes(f) ? BESCHRIFTUNGEN[a[f]] : a[f])}</strong><small>Ändern</small></button>`).join("")}
      </div>`;
    }
    return '<div class="sc-spiel-video" data-spiel-video></div>';
  }
  function render() {
    if (!aktiv) return;
    viewportAnpassen();
    shell.classList.toggle("sc-textmodus", schritt === "text");
    entferneGesten?.(); entferneGesten = null;
    wischAnimation?.cancel(); wischAnimation = null;
    if (schritt === "fertig") {
      shell.innerHTML = `<header class="sc-spiel-kopf"><span>${stand.phase === "test" ? "Testvorschau" : "Vereinsrunde"}</span>${bildschirmAktionen()}</header>
        <div class="sc-abschluss"><p class="sc-spiel-meta">Rundenübersicht</p><h1 tabindex="-1">Deine Entscheidungen</h1><p>${Object.keys(stand.stimmen).length} von ${stand.szenen.length} Antworten gespeichert${stand.phase === "test" ? " · nur Teststimmen" : ""}.</p>
        <ul>${stand.szenen.map((s, i) => `<li><button data-szene="${i}"><span>${esc(s.titel)}</span><strong>${esc(antwortBeschriftung(stand.stimmen[s.id]))}</strong><small>Ansehen / ändern</small></button></li>`).join("")}</ul>
        <p>Den Gruppenvergleich gibt es nach Freigabe des Rückblicks.</p><button class="sc-weiter" data-aktion="schliessen">Zur Rundenübersicht</button></div>`;
      shell.querySelector("h1").focus();
      aktualisiereVollbild();
      return;
    }
    if (mussDrehen()) {
      shell.innerHTML = `<div class="sc-drehen"><span class="sc-dreh-symbol" aria-hidden="true">▯ ↻ ▭</span><p class="sc-spiel-meta">Entscheiden · Szene ${position + 1} / ${stand.szenen.length}</p><h1 tabindex="-1">Bitte drehe dein Handy</h1><p>Im Querformat siehst du die Szene groß und kannst bequem entscheiden.</p><p class="sc-leise">Falls nötig, deaktiviere die Ausrichtungssperre.</p><button data-aktion="vollbild" hidden>Vollbild</button><button data-aktion="hochformat">Im Hochformat fortfahren</button><button data-aktion="schliessen">Zurück zur Runde</button><span class="sc-vollbild-meldung" data-vollbild-status role="status" hidden></span></div>`;
      shell.querySelector("h1").focus();
      aktualisiereVollbild();
      return;
    }
    const schritte = SCHRITTE[szene().art] || [], nummer = schritte.indexOf(schritt);
    const ausgewaehlt = entwurf()[schritt];
    shell.innerHTML = `<header class="sc-spiel-kopf"><button data-aktion="uebersicht" aria-label="Rundenübersicht öffnen. Szene ${position + 1} von ${stand.szenen.length}">${position + 1} / ${stand.szenen.length}</button>
      <span class="sc-kopf-szene">${stand.phase === "test" ? "Test · " : ""}${esc(szene().titel)}</span>${bildschirmAktionen()}</header>
      <div class="sc-fortschritt" role="progressbar" aria-label="Gespeicherte Szenen" aria-valuemin="0" aria-valuemax="${stand.szenen.length}" aria-valuenow="${Object.keys(stand.stimmen).length}"><span style="width:${100 * Object.keys(stand.stimmen).length / stand.szenen.length}%"></span></div>
      <div class="sc-spiel-mitte"><div class="sc-fragetitel"><h1 tabindex="-1">${titel[schritt]}</h1></div>
      ${schritt === "video" && szene().kontext ? `<p class="sc-kontext">${esc(szene().kontext)}</p>` : ""}${entscheidung()}
      <p class="sc-spiel-status${meldung ? " sc-status-fehler" : " sc-sr-only"}" data-spiel-status role="status">${esc(meldung || (ausgewaehlt && schritt !== "text" ? `Gewählt: ${schritt === "wahl" ? ausgewaehlt : BESCHRIFTUNGEN[ausgewaehlt]}` : ""))}</p><span class="sc-vollbild-meldung" data-vollbild-status role="status" hidden></span></div>
      <footer class="sc-spiel-fuss"><div class="sc-werkzeuge">${schritt !== "video" ? `<button class="sc-symbolknopf" data-aktion="video" aria-label="Video erneut ansehen" title="Video erneut ansehen">${wiederholenIcon}</button>` : '<button data-aktion="antworten">Zur Entscheidung</button>'}
      ${nummer > 0 || schritt === "pruefen" ? `<button class="sc-symbolknopf" data-aktion="zurueck" aria-label="Zur vorherigen Entscheidung" title="Zurück">${zurueckIcon}</button>` : ""}
      <button data-aktion="enthalten" ${busy ? "disabled" : ""} aria-label="Szene nicht beurteilbar markieren" title="Nicht beurteilbar">Unklar</button>${kurzhilfe()}</div>
      ${reloadNoetig ? '<button class="sc-weiter" data-aktion="aktualisieren">Runde aktualisieren</button>' : schritt === "pruefen" ? `<button class="sc-weiter" data-aktion="speichern" ${busy ? "disabled" : ""}>${busy ? "Speichern …" : "Speichern"}</button>` : nummer >= 0 ? `<button class="sc-weiter" data-aktion="weiter" aria-label="${nummer < schritte.length - 1 ? "Weiter zur Karte" : "Antwort prüfen"}" ${!schrittGueltig(szene(), entwurf(), schritt) ? "disabled" : ""}>Weiter</button>` : ""}</footer>`;
    shell.querySelector("h1").focus();
    aktualisiereVollbild();
    verdrahteGesten();
  }

  function waehle(wert) {
    if (busy || !["pfiff", "karte", "wahl"].includes(schritt)) return;
    entwurf()[schritt] = wert;
    delete entwurf().enthaltung;
    meldung = "";
    render();
    // Nach dem Neuzeichnen bleibt die gewählte Tippfläche auch per Tastatur erreichbar.
    shell.querySelector('.sc-antwort[aria-pressed="true"]')?.focus();
  }
  function kurzhilfe() {
    return `<details class="sc-spiel-hilfe"><summary aria-label="Bedienung anzeigen" title="Bedienung">?</summary><div>
      <p><strong>Tippen oder wischen</strong></p><p>Pfiff: ← Weiterspielen · Foul →</p>
      <p>Karten: ← Keine · ↑ Gelb · → Gelb-Rot · ↓ Rot</p>
      <p>↻ Video erneut ansehen · Unklar: nicht beurteilbar</p></div></details>`;
  }
  function wischScrollModus() {
    const flaeche = shell.querySelector("[data-wischflaeche]");
    const mitte = shell.querySelector(".sc-spiel-mitte");
    if (!flaeche || !mitte) return;
    // Bei extrem wenig Platz muss vertikales Scrollen erreichbar bleiben.
    flaeche.style.touchAction = mitte.scrollHeight > mitte.clientHeight + 1 ? "pan-y pinch-zoom" : "pinch-zoom";
  }
  function verdrahteGesten() {
    const flaeche = shell.querySelector("[data-wischflaeche]");
    const karte = shell.querySelector("[data-wischkarte]");
    if (!flaeche || !karte) return;
    const ruhig = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const zuruecksetzen = () => {
      karte.classList.remove("sc-wischt");
      karte.style.removeProperty("transform");
      shell.querySelectorAll("[data-wert]").forEach(el => el.classList.remove("sc-wischziel"));
    };
    entferneGesten = verdrahteAntwortWischen({
      flaeche, feld: schritt, istGesperrt: () => busy || Boolean(wischAnimation),
      beiBewegung: () => { wischKlickBlockBis = Date.now() + 400; },
      beiVorschau: (wert, dx, dy) => {
        karte.classList.add("sc-wischt");
        if (!ruhig()) karte.style.transform = `translate(${Math.max(-90, Math.min(90, dx * .45))}px, ${Math.max(-60, Math.min(60, dy * .4))}px) rotate(${Math.max(-3, Math.min(3, dx / 60))}deg)`;
        shell.querySelectorAll("[data-wert]").forEach(el => el.classList.toggle("sc-wischziel", el.dataset.wert === wert));
        shell.querySelector("[data-spiel-status]").textContent = wert ? BESCHRIFTUNGEN[wert] : "";
      },
      beiAbbruch: zuruecksetzen,
      beiWahl: async (wert, dx, dy) => {
        if (!aktiv || !flaeche.isConnected) return;
        if (!ruhig() && (dx || dy) && typeof karte.animate === "function") {
          const vertikal = Math.abs(dy) > Math.abs(dx);
          const x = vertikal ? 0 : Math.sign(dx) * Math.min(flaeche.clientWidth, 380);
          const y = vertikal ? Math.sign(dy) * Math.min(flaeche.clientHeight, 240) : 0;
          const animation = karte.animate([{ transform: karte.style.transform || "none", opacity: 1 }, { transform: `translate(${x}px, ${y}px) rotate(${x / 100}deg)`, opacity: 0 }], { duration: 150, easing: "ease-out", fill: "forwards" });
          wischAnimation = animation;
          try { await animation.finished; } catch { return; }
          if (wischAnimation !== animation) return;
          wischAnimation = null;
        }
        if (aktiv && flaeche.isConnected) waehle(wert);
      },
    });
    wischScrollModus();
  }

  function zeigeMedienmeldung(text) {
    const status = shell.querySelector("[data-spiel-status]");
    status.classList.remove("sc-sr-only");
    status.classList.add("sc-status-fehler");
    status.textContent = text;
  }

  async function starteVideo() {
    if (!aktiv || mussDrehen()) return;
    const ziel = shell.querySelector("[data-spiel-video]");
    if (!ziel) return;
    const g = ++mediaGeneration;
    if (!szene().privat) {
      const player = szenenVideo(szene(), {
        beiEnde: () => { if (aktiv && g === mediaGeneration) endeVideo(); },
        beiSchliessen: () => { videoOffen = false; if (aktiv && g === mediaGeneration && schritt === "video") endeVideo(); },
      });
      if (!player) { ziel.textContent = "Der Videoplayer ist nicht verfügbar. Du kannst die Szene als nicht beurteilbar markieren."; return; }
      ziel.replaceChildren(player);
      const button = player.querySelector(".video-platzhalter");
      videoOffen = true;
      button?.click();
      return;
    }
    ziel.innerHTML = '<p role="status">Clip wird geladen …</p>';
    try {
      const url = await clipLaden(szene());
      if (!aktiv || g !== mediaGeneration) return;
      const v = document.createElement("video");
      v.playsInline = true; v.preload = "metadata"; v.muted = true;
      v.setAttribute("aria-label", "Szenenclip"); v.src = url;
      eigenesVideo = v;
      ziel.innerHTML = '<div class="sc-privat-buehne"></div><div class="sc-privat-bedienung"><button data-clip="play">Abspielen</button><button data-clip="repeat">Wiederholen</button><button data-clip="ton">Ton an</button></div>';
      ziel.querySelector(".sc-privat-buehne").append(v);
      const play = ziel.querySelector('[data-clip="play"]');
      const fehler = () => {
        if (!aktiv || g !== mediaGeneration) return;
        meldung = "Der Clip ist nicht verfügbar. Erneut laden oder als nicht beurteilbar markieren.";
        zeigeMedienmeldung(meldung);
        play.textContent = "Clip erneut laden";
        play.onclick = () => { stoppeVideo(); starteVideo(); };
      };
      const abspielen = () => v.play().catch(() => {
        if (aktiv && g === mediaGeneration) zeigeMedienmeldung("Bitte auf Abspielen tippen.");
      });
      play.onclick = () => v.paused ? abspielen() : v.pause();
      ziel.querySelector('[data-clip="repeat"]').onclick = () => { v.currentTime = 0; abspielen(); };
      ziel.querySelector('[data-clip="ton"]').onclick = e => { v.muted = !v.muted; e.currentTarget.textContent = v.muted ? "Ton an" : "Ton aus"; };
      v.addEventListener("play", () => { play.textContent = "Pause"; });
      v.addEventListener("pause", () => { play.textContent = "Abspielen"; });
      v.addEventListener("ended", endeVideo);
      v.addEventListener("error", fehler);
      abspielen();
    } catch (e) {
      if (!aktiv || g !== mediaGeneration) return;
      ziel.innerHTML = '<button data-aktion="clip-erneut">Clip erneut laden</button>';
      zeigeMedienmeldung(e.message || "Clip konnte nicht geladen werden.");
    }
  }

  async function abgeben() {
    const antwort = fertigeAntwort(szene(), entwurf());
    if (!antwort || busy || reloadNoetig) return;
    const aktuelle = szene();
    busy = true; meldung = ""; render();
    try {
      await speichern(aktuelle, antwort);
      if (!aktiv) return;
      stand.stimmen[aktuelle.id] = antwort;
      entwuerfe.set(aktuelle.id, { ...antwort });
      busy = false;
      if (position < stand.szenen.length - 1) {
        position++; schritt = "video"; nachVideo = null; render(); starteVideo();
      } else { schritt = "fertig"; render(); }
    } catch (e) {
      if (!aktiv) return;
      busy = false;
      reloadNoetig = ["geschlossen", "phase", "runde", "zugang", "warte"].includes(e.grund);
      meldung = `${e.message || "Speichern fehlgeschlagen."} Deine Auswahl bleibt hier erhalten.`;
      render();
    }
  }
  shell.addEventListener("pointerdown", () => { wischKlickBlockBis = 0; }, true);
  shell.addEventListener("click", e => {
    if (e.detail !== 0 && Date.now() < wischKlickBlockBis) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  shell.addEventListener("input", e => {
    if (e.target.id !== "sc-spiel-text") return;
    entwurf().text = e.target.value;
    delete entwurf().enthaltung;
    shell.querySelector("#sc-text-anzahl").textContent = `${e.target.value.length} / 1200`;
    shell.querySelector('[data-aktion="weiter"]').disabled = !schrittGueltig(szene(), entwurf(), "text");
  });
  shell.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b || b.disabled || busy || (wischAnimation && b.dataset.aktion !== "schliessen")) return;
    if (b.dataset.wert) { waehle(b.dataset.wert); return; }
    if (b.dataset.option !== undefined) { waehle(szene().optionen[Number(b.dataset.option)]); return; }
    if (b.dataset.bearbeiten) { schritt = b.dataset.bearbeiten; meldung = ""; render(); return; }
    if (b.dataset.szene !== undefined) {
      stoppeVideo(); position = Number(b.dataset.szene); schritt = "video"; nachVideo = null; meldung = ""; render(); starteVideo(); return;
    }
    const aktion = b.dataset.aktion;
    if (aktion === "vollbild") { videoVollbildKlick(); return; }
    if (aktion === "schliessen") { schliessen(); return; }
    if (aktion === "aktualisieren") { schliessen(); aktualisieren(); return; }
    if (aktion === "hochformat") { hochformatErlaubt = true; render(); starteVideo(); return; }
    if (aktion === "clip-erneut") { stoppeVideo(); starteVideo(); return; }
    if (aktion === "uebersicht") { stoppeVideo(); schritt = "fertig"; render(); return; }
    if (aktion === "video") { nachVideo = schritt; schritt = "video"; meldung = ""; render(); starteVideo(); return; }
    if (aktion === "antworten") { endeVideo(); return; }
    if (aktion === "enthalten") { stoppeVideo(); entwuerfe.set(szene().id, { enthaltung: true }); schritt = "pruefen"; meldung = ""; render(); return; }
    if (aktion === "speichern") { abgeben(); return; }
    if (aktion === "weiter") {
      if (!schrittGueltig(szene(), entwurf(), schritt)) return;
      const s = SCHRITTE[szene().art];
      schritt = s[s.indexOf(schritt) + 1] || "pruefen";
      meldung = ""; render();
    }
    if (aktion === "zurueck") {
      const s = SCHRITTE[szene().art];
      if (entwurf().enthaltung) delete entwurf().enthaltung;
      schritt = schritt === "pruefen" ? s.at(-1) : s[Math.max(0, s.indexOf(schritt) - 1)];
      meldung = ""; render();
    }
  });
  portrait.addEventListener("change", drehen);
  document.addEventListener("keydown", tastatur);
  viewport?.addEventListener("resize", viewportAnpassen);
  viewport?.addEventListener("scroll", viewportAnpassen);
  render(); vollbildSteuerung.anfordern();
  if (!mussDrehen()) starteVideo();
  return { schliessen };
}
