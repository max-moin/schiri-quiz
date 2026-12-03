// Fähigkeiten erkennen, nicht Browsernamen raten. Echtes Element-Vollbild
// hält Video UND eigene Bedienelemente zusammen; natives Video-Vollbild nicht.
export function istWebApp(fenster = window) {
  return Boolean(fenster.navigator?.standalone || fenster.matchMedia?.("(display-mode: standalone)").matches);
}

export function erstelleVollbildSteuerung({ dokument = document, fenster = window, beiAenderung = () => {} } = {}) {
  const ziel = dokument.documentElement;
  let beendet = false, wartet = false, selbstGeoeffnet = false, fehlgeschlagen = false;
  const element = () => dokument.fullscreenElement || dokument.webkitFullscreenElement;
  const methode = () => {
    if (typeof ziel.requestFullscreen === "function" && dokument.fullscreenEnabled !== false) return "requestFullscreen";
    if (typeof ziel.webkitRequestFullscreen === "function" && dokument.webkitFullscreenEnabled !== false) return "webkitRequestFullscreen";
    return null;
  };
  const zustand = () => ({ verfuegbar: Boolean(methode()), vollbild: Boolean(element()), installiert: istWebApp(fenster), wartet, fehlgeschlagen });
  const melden = () => { if (!beendet) beiAenderung(zustand()); };
  const verlassen = async () => {
    const fn = dokument.exitFullscreen || dokument.webkitExitFullscreen;
    if (typeof fn === "function" && element()) await fn.call(dokument);
  };
  async function anfordern() {
    // Direkt im Klickhandler aufrufen: vor der Browser-Anfrage kein await.
    if (beendet || wartet || !methode()) return false;
    if (element()) return true;
    wartet = true; fehlgeschlagen = false; melden();
    try {
      const name = methode();
      const ergebnis = name === "requestFullscreen"
        ? ziel[name]({ navigationUI: "hide" }) : ziel[name]();
      await ergebnis;
      selbstGeoeffnet = true;
      if (beendet && element() === ziel) await verlassen();
      return !beendet;
    } catch {
      fehlgeschlagen = true;
      return false;
    } finally { wartet = false; melden(); }
  }
  async function wechseln() {
    if (beendet || wartet) return;
    if (!element()) { await anfordern(); return; }
    try { await verlassen(); } catch { fehlgeschlagen = true; }
    melden();
  }
  function aufraeumen() {
    beendet = true;
    dokument.removeEventListener("fullscreenchange", melden);
    dokument.removeEventListener("webkitfullscreenchange", melden);
    // Ein schon vor der Runde bestehendes Vollbild gehört nicht diesem Controller.
    if (selbstGeoeffnet && element() === ziel) verlassen().catch(() => {});
  }
  dokument.addEventListener("fullscreenchange", melden);
  dokument.addEventListener("webkitfullscreenchange", melden);
  return { zustand, anfordern, wechseln, aufraeumen };
}

export function bildschirmHinweis(fenster = window) {
  if (istWebApp(fenster)) return '<p class="sc-app-hinweis">Als Web-App geöffnet · ohne Browser-Adressleiste.</p>';
  return `<details class="sc-bildschirm-hilfe"><summary>Mehr Platz auf dem Handy</summary>
    <p>Unterstützt dein Browser Vollbild, öffnet „Runde starten“ die gesamte Spielansicht ohne Browserleisten. Mit „Vollbild“ kannst du es erneut aktivieren.</p>
    <p>Am iPhone: „Teilen“ → „Zum Home-Bildschirm“ → „Als Web-App öffnen“ eingeschaltet lassen. Danach über das neue App-Symbol starten. Auf Android im Browsermenü „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen.</p>
    <p>Ein normaler Browsertab kann seine Leisten nicht in jedem Browser ausblenden. Die Spielansicht passt sich dann an den verfügbaren Platz an.</p>
    <a href="installieren.html">Anleitung für dein Gerät</a></details>`;
}
