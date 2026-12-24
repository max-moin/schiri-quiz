// Regelfrage (24.12.2026): eine spontane Frage ohne Lösung. Sie liegt im
// selben Eingang wie die Fragenvorschläge. In der Liste erkennt man sie
// daran, dass Begründung und Beleg fehlen; das erlaubt die Datenbank bei
// Wochenquiz-Vorschlägen nur für Regelfragen (Szenen tragen den Link als Beleg).
export const REGELFRAGE_MIN = 10;

export function istRegelfrage(zeile) {
  const leer = (wert) => !String(wert ?? "").trim();
  return zeile?.medium === "text" && leer(zeile.begruendung) && leer(zeile.beleg);
}

/** "Angenommen" passt nicht zu einer Frage: beantwortet oder im Wochenquiz. */
export function regelfrageStatus(zeile) {
  if (zeile.status !== "angenommen") return zeile.status;
  return zeile.uebernommene_frage_id ? "im_quiz" : "beantwortet";
}
