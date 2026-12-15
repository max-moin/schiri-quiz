export function titelTeile(partie, stichwort) {
  return [partie, stichwort].map(x => String(x ?? "").trim().replace(/\s+/gu, " "));
}

export function szenenTitel(partie, stichwort) {
  return titelTeile(partie, stichwort).filter(Boolean).join(": ");
}

export function szenenVorschlag({ partie, stichwort, link, ausschnitt, notiz }) {
  const [spiel, frage] = titelTeile(partie, stichwort);
  if (spiel.length < 3 || spiel.length > 62) return { feld: "szene-partie", fehler: "Bitte gib die Partie an." };
  if (frage.length < 3 || frage.length > 56 || szenenTitel(spiel, frage).length < 10) {
    return { feld: "szene-stichwort", fehler: "Bitte beschreibe knapp, was entschieden werden soll." };
  }
  const adresse = link.trim();
  if (adresse.length > 2000 || !/^https:\/\/[a-z\d][a-z\d.-]*(?::\d+)?(?:[/?#][^\s]*)?$/i.test(adresse)) {
    return { feld: "szene-link", fehler: "Bitte gib einen gültigen HTTPS-Videolink an." };
  }
  try { new URL(adresse); } catch { return { feld: "szene-link", fehler: "Dieser Videolink ist ungültig." }; }
  return { p_partie: spiel, p_stichwort: frage, p_video_url: adresse, p_ausschnitt: ausschnitt.trim(), p_notiz: notiz.trim() };
}
