// Beobachten · Diktieren (B7).
// Nutzt die Spracherkennung des Browsers, wenn es sie gibt. Gespeichert wird
// nur der erkannte Text, nie eine Aufnahme. Die Erkennung selbst läuft je nach
// Gerät über Apple oder Google; deshalb startet sie nur auf ausdrücklichen Tipp.
const Erkennung = () => globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition || null;

export const diktatMoeglich = () => Boolean(Erkennung());

// Startet eine Erkennung. beiText(text) kommt mit dem fertigen Satz,
// beiEnde(fehler|null) immer genau einmal. Gibt eine Stopp-Funktion zurück.
export function starteDiktat({ beiText, beiEnde }) {
  const K = Erkennung();
  if (!K) { beiEnde("Diktieren geht in diesem Browser nicht. Das Mikrofon der Tastatur funktioniert trotzdem."); return () => {}; }
  const e = new K();
  e.lang = "de-DE";
  e.interimResults = false;
  e.continuous = false;
  e.maxAlternatives = 1;
  let fertig = false;
  const ende = (fehler) => { if (!fertig) { fertig = true; beiEnde(fehler); } };
  e.onresult = (x) => {
    const text = [...x.results].map((r) => r[0]?.transcript || "").join(" ").trim();
    if (text) beiText(text);
  };
  e.onerror = (x) => ende(x.error === "not-allowed" ? "Mikrofon nicht erlaubt" : x.error === "no-speech" ? "Nichts gehört" : "Diktieren hat nicht geklappt");
  e.onend = () => ende(null);
  try { e.start(); } catch { ende("Diktieren hat nicht geklappt"); }
  return () => { try { e.stop(); } catch { /* schon beendet */ } };
}
