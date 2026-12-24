// Persönlicher Rekord im Stellungsspiel (24.12.2026): die beste Runde aus
// fünf Szenen. Er bleibt in diesem Browser, getrennt nach Konto. Ändert sich
// der Regelstand der Bewertung, beginnt er neu, weil die Punkte dann nicht
// mehr vergleichbar sind.
const schluessel = (konto) => `schiriStellungRekord.v1:${konto}`;

export function leseRekord(speicher, konto, regelstand) {
  if (!konto) return null;
  try {
    const wert = JSON.parse(speicher.getItem(schluessel(konto)));
    return wert?.regelstand === regelstand && Number.isInteger(wert.punkte) && wert.punkte >= 0 && wert.punkte <= 500
      ? wert.punkte : null;
  } catch { return null; }
}

/** Merkt eine fertige Runde. "neu" gilt nur, wenn ein alter Rekord fällt. */
export function merkeRunde(speicher, konto, regelstand, punkte) {
  const vorher = leseRekord(speicher, konto, regelstand);
  const rekord = Math.max(vorher ?? 0, punkte);
  if (konto && (vorher === null || punkte > vorher)) {
    try { speicher.setItem(schluessel(konto), JSON.stringify({ regelstand, punkte })); } catch { /* privater Modus */ }
  }
  return { vorher, rekord, neu: vorher !== null && punkte > vorher };
}

export function rekordText(punkte, { vorher, rekord, neu }) {
  if (vorher === null) return "Das ist dein erster Rekord. Schaffst du mehr?";
  if (neu) return `Neuer Rekord! Vorher waren es ${vorher} Punkte.`;
  if (punkte === rekord) return "Rekord eingestellt. Ein Punkt mehr und er fällt.";
  const fehlt = rekord - punkte;
  return `Dein Rekord steht bei ${rekord}. ${fehlt === 1 ? "Es fehlte 1 Punkt" : `Es fehlten ${fehlt} Punkte`}.`;
}
