import { RICHTUNGEN, wischWahl } from "./szenencheck-ablauf.js";

// Die komplette Antwortfläche ist ein Startpunkt. Pointer Capture bleibt beim
// ursprünglichen Ziel, damit ein einfacher Tap auf eine Antwort ein Tap bleibt.
export function verdrahteAntwortWischen({ flaeche, feld, istGesperrt = () => false, beiVorschau, beiWahl, beiAbbruch, beiBewegung }) {
  let zug = null, aktiv = true;
  const listener = [];
  const an = (name, fn) => { flaeche.addEventListener(name, fn); listener.push([name, fn]); };
  function loeseCapture(g) {
    if (g?.ziel?.hasPointerCapture?.(g.id)) g.ziel.releasePointerCapture(g.id);
  }
  function abbrechen() {
    const alt = zug;
    zug = null;
    loeseCapture(alt);
    if (alt?.bewegt) beiBewegung?.();
    beiAbbruch?.();
  }
  an("pointerdown", e => {
    if (!aktiv || istGesperrt()) return;
    if (!e.isPrimary) { abbrechen(); return; }
    if (e.button !== 0) return;
    if (zug) abbrechen();
    zug = { id: e.pointerId, x: e.clientX, y: e.clientY, ziel: e.target, bewegt: false };
    e.target.setPointerCapture?.(e.pointerId);
  });
  an("pointermove", e => {
    if (e.pointerId !== zug?.id) return;
    const dx = e.clientX - zug.x, dy = e.clientY - zug.y;
    if (!zug.bewegt && Math.hypot(dx, dy) < 8) return;
    zug.bewegt = true;
    beiBewegung?.();
    beiVorschau?.(wischWahl(dx, dy, feld), dx, dy);
  });
  an("pointerup", e => {
    if (e.pointerId !== zug?.id) return;
    const alt = zug;
    zug = null;
    loeseCapture(alt);
    const dx = e.clientX - alt.x, dy = e.clientY - alt.y;
    if (!alt.bewegt && Math.hypot(dx, dy) < 8) return;
    beiBewegung?.(); // Den synthetischen Klick nach dem Wischen unterdrücken.
    const wert = wischWahl(dx, dy, feld);
    if (wert) beiWahl?.(wert, dx, dy);
    else beiAbbruch?.();
  });
  for (const name of ["pointercancel", "lostpointercapture"]) an(name, e => {
    if (e.pointerId === zug?.id) abbrechen();
  });
  an("keydown", e => {
    if (e.target !== flaeche || istGesperrt()) return;
    const richtung = { ArrowLeft: "links", ArrowRight: "rechts", ArrowUp: "oben", ArrowDown: "unten" }[e.key];
    const wert = RICHTUNGEN[feld]?.[richtung];
    if (wert) { e.preventDefault(); beiWahl?.(wert, 0, 0); }
  });
  return () => {
    aktiv = false;
    const alt = zug; zug = null;
    loeseCapture(alt);
    listener.forEach(([name, fn]) => flaeche.removeEventListener(name, fn));
  };
}
