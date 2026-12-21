// Beobachten · Spielformat und Phasen.
// Reiner Kern: kein DOM, kein Speicher, kein Netz. Siehe Vault „Konzept Beobachten“.

// Vorlagen, keine amtlichen Werte: Die Durchführungsbestimmungen des Kreises
// gehen vor, deshalb bleibt jede Zahl beim Anlegen änderbar.
export const VORLAGEN = Object.freeze([
  { id: "erwachsene", name: "Herren / Frauen / A-Jugend", halbzeitMin: 45 },
  { id: "b", name: "B-Jugend", halbzeitMin: 40 },
  { id: "c", name: "C-Jugend", halbzeitMin: 35 },
  { id: "d", name: "D-Jugend", halbzeitMin: 30 },
  { id: "e", name: "E-Jugend", halbzeitMin: 25 },
]);

const ganz = (wert, min, max, name) => {
  const zahl = Number(wert);
  if (!Number.isInteger(zahl) || zahl < min || zahl > max) {
    throw new RangeError(`${name} muss eine ganze Zahl von ${min} bis ${max} sein`);
  }
  return zahl;
};

// Verlängerung 0 = keine. Elfmeterschießen ist unabhängig davon (z. B. Jugendpokal
// ohne Verlängerung, direkt Elfmeterschießen).
export function erstelleFormat({ halbzeitMin = 45, verlaengerungMin = 0, elfmeter = false } = {}) {
  return Object.freeze({
    halbzeitMin: ganz(halbzeitMin, 5, 60, "Halbzeitdauer"),
    verlaengerungMin: ganz(verlaengerungMin, 0, 30, "Verlängerung"),
    elfmeter: Boolean(elfmeter),
  });
}

// Spielabschnitte mit laufender Uhr. basis = offizieller Stand bei Beginn,
// dauer = reguläre Länge; alles darüber ist Nachspielzeit des Abschnitts.
export function abschnitte(format) {
  const h = format.halbzeitMin * 60;
  const liste = [
    { id: "h1", name: "1. Halbzeit", basis: 0, dauer: h },
    { id: "h2", name: "2. Halbzeit", basis: h, dauer: h },
  ];
  if (format.verlaengerungMin > 0) {
    const v = format.verlaengerungMin * 60;
    liste.push(
      { id: "v1", name: "1. Verlängerung", basis: 2 * h, dauer: v },
      { id: "v2", name: "2. Verlängerung", basis: 2 * h + v, dauer: v },
    );
  }
  return liste;
}

export const abschnitt = (format, id) => abschnitte(format).find((a) => a.id === id) || null;

const PAUSEN_NAMEN = { pause1: "Halbzeitpause", pause2: "Pause vor Verlängerung", pause3: "Seitenwechsel Verlängerung" };

// Ablauf der Phasen. Uhr läuft nur in den Abschnitten aus abschnitte().
export function phasen(format) {
  const liste = ["vor", "h1", "pause1", "h2"];
  if (format.verlaengerungMin > 0) liste.push("pause2", "v1", "pause3", "v2");
  if (format.elfmeter) liste.push("es");
  liste.push("ende");
  return liste;
}

export function naechstePhase(format, phase) {
  const liste = phasen(format);
  const i = liste.indexOf(phase);
  return i < 0 || i === liste.length - 1 ? null : liste[i + 1];
}

export function phasenName(format, phase) {
  const a = abschnitt(format, phase);
  if (a) return a.name;
  if (PAUSEN_NAMEN[phase]) return PAUSEN_NAMEN[phase];
  return { vor: "Vor dem Spiel", es: "Elfmeterschießen", ende: "Nach dem Spiel" }[phase] || "";
}

export const uhrLaeuftIn = (format, phase) => Boolean(abschnitt(format, phase));
