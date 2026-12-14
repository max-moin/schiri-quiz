// Derselbe Antwortvertrag für Tippflächen, Gesten und gespeicherte Stimmen.
export const SCHRITTE = Object.freeze({
  pfiff: ["pfiff"], karte: ["karte"], detail: ["pfiff", "karte"],
  multipleChoice: ["wahl"], freitext: ["text"],
});
export const BESCHRIFTUNGEN = Object.freeze({
  weiterspielen: "Weiterspielen", foul: "Foul", keine: "Keine Karte",
  gelb: "Gelb", gelb_rot: "Gelb-Rot", rot: "Rot",
});
export const RICHTUNGEN = Object.freeze({
  pfiff: { links: "weiterspielen", rechts: "foul" },
  karte: { links: "keine", oben: "gelb", rechts: "gelb_rot", unten: "rot" },
});

export function wischWahl(dx, dy, feld) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  const x = Math.abs(dx), y = Math.abs(dy);
  if (Math.max(x, y) < 38) return null;
  // Diagonale Bewegungen und das Zurückziehen in die Mitte wählen nichts.
  const richtung = x > y * 1.35 ? (dx < 0 ? "links" : "rechts")
    : y > x * 1.35 ? (dy < 0 ? "oben" : "unten") : null;
  return RICHTUNGEN[feld]?.[richtung] || null;
}

export function schrittGueltig(szene, antwort, feld) {
  if (feld === "text") return typeof antwort.text === "string" && antwort.text.trim().length > 0 && antwort.text.length <= 1200;
  if (feld === "wahl") return (szene.optionen || []).includes(antwort.wahl);
  return Object.values(RICHTUNGEN[feld] || {}).includes(antwort[feld]);
}

export function fertigeAntwort(szene, entwurf) {
  if (entwurf.enthaltung === true) return { enthaltung: true };
  const felder = SCHRITTE[szene.art];
  if (!felder?.every(feld => schrittGueltig(szene, entwurf, feld))) return null;
  return Object.fromEntries(felder.map(feld => [feld, feld === "text" ? entwurf[feld].trim() : entwurf[feld]]));
}

export function antwortBeschriftung(antwort) {
  if (!antwort) return "Noch nicht gespeichert";
  if (antwort.enthaltung) return "Nicht beurteilbar";
  return antwort.text || antwort.wahl || [antwort.pfiff, antwort.karte].map(x => BESCHRIFTUNGEN[x]).filter(Boolean).join(" · ");
}

export function gespeicherteSzenen(stand) {
  return stand.szenen.filter(s => stand.stimmen[s.id]).length;
}

export function fortschrittsBalken(stand) {
  return `<progress class="sc-fortschritt" aria-label="Gespeicherte Szenen" value="${gespeicherteSzenen(stand)}" max="${stand.szenen.length}"></progress>`;
}
