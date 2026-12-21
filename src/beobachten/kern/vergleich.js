// Beobachten · Mehrere Beobachter nebeneinander (B5).
// Jede Person stellt ihre Uhr selbst, deshalb laufen die Zeiten auseinander.
// Gemeinsame Tore und Karten sind Zeitanker: Je Abschnitt wird der mittlere
// Unterschied (Median) zur ersten Person als Versatz genommen. Danach werden
// Notizen, die innerhalb eines kurzen Fensters liegen, zu einem Moment
// zusammengefasst. Rein: kein DOM, kein Netz.
import { phasen } from "./spielformat.js";
import { minute } from "./uhr.js";

export const ANKER_TYPEN = Object.freeze(["tor_heim", "tor_gast", "gelb", "gelbrot", "rot"]);
export const FENSTER_SEK = 30;   // so nah beieinander gilt als derselbe Moment
export const ANKER_MAX_SEK = 300; // größere Unterschiede sind wohl verschiedene Ereignisse

const median = (werte) => {
  const s = [...werte].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

const mitSekunde = (e) => e.zeit && Number.isFinite(e.zeit.sek);

// Anker-Paare zwischen Bezug und Vergleich: je Abschnitt und Art in Reihenfolge.
export function ankerPaare(bezug, andere) {
  const paare = [];
  const liste = (ereignisse, typ, abschnitt) => ereignisse
    .filter((e) => e.art === "spiel" && e.typ === typ && mitSekunde(e) && e.zeit.abschnitt === abschnitt)
    .sort((a, b) => a.zeit.sek - b.zeit.sek);
  const abschnitte = new Set(bezug.filter(mitSekunde).map((e) => e.zeit.abschnitt));
  for (const abschnitt of abschnitte) {
    for (const typ of ANKER_TYPEN) {
      const a = liste(bezug, typ, abschnitt), b = liste(andere, typ, abschnitt);
      for (let i = 0; i < Math.min(a.length, b.length); i++) {
        const delta = a[i].zeit.sek - b[i].zeit.sek;
        if (Math.abs(delta) <= ANKER_MAX_SEK) paare.push({ abschnitt, typ, delta });
      }
    }
  }
  return paare;
}

// Versatz je Abschnitt in Sekunden (wird zur Zeit der anderen Person addiert).
// Jede Halbzeit startet beim Anpfiff neu; Abschnitte ohne eigenen Anker
// bleiben deshalb wie notiert (Versatz 0), statt einen anderen zu erben.
export function versatz(bezug, andere) {
  const paare = ankerPaare(bezug, andere);
  if (!paare.length) return { ausgerichtet: false, anker: 0, je: {} };
  const je = {};
  for (const abschnitt of new Set(paare.map((p) => p.abschnitt))) {
    je[abschnitt] = median(paare.filter((p) => p.abschnitt === abschnitt).map((p) => p.delta));
  }
  return { ausgerichtet: true, anker: paare.length, je };
}

const verschoben = (zeit, v) => {
  if (!zeit || !Number.isFinite(zeit.sek)) return zeit;
  const d = v.je[zeit.abschnitt] ?? 0;
  return { ...zeit, sek: Math.max(0, zeit.sek + d) };
};

// quellen: [{ id, person, format, ereignisse }]; die erste ist der Bezug.
// Ergebnis: { personen: [{id, person, ausgerichtet, anker, je}], momente: [...] }
// Ein Moment: { zeit, minute, spiel: [Spielereignisse des Bezugs], je: {quelleId: [notizen]},
//   mehrere: bool, unterschiedlich: bool }
export function vergleiche(quellen) {
  if (!quellen.length) return { personen: [], momente: [] };
  const bezug = quellen[0];
  const reihe = phasen(bezug.format);
  const personen = quellen.map((q, i) => ({ id: q.id, person: q.person, ...(i === 0 ? { ausgerichtet: true, anker: 0, je: {}, bezug: true } : versatz(bezug.ereignisse, q.ereignisse)) }));
  const eintraege = [];
  quellen.forEach((q, i) => {
    for (const e of q.ereignisse) {
      if (e.art === "spiel" && i > 0) continue; // Spielereignisse nur einmal, vom Bezug
      eintraege.push({ quelle: q.id, e: { ...e, zeit: i === 0 ? e.zeit : verschoben(e.zeit, personen[i]) } });
    }
  });
  const rang = ({ e }) => (e.zeit ? reihe.indexOf(e.zeit.abschnitt) : reihe.length) * 1e6 + (mitSekunde(e) ? e.zeit.sek : 999_999);
  eintraege.sort((a, b) => rang(a) - rang(b));

  const momente = [];
  for (const x of eintraege) {
    const letzter = momente.at(-1);
    const passt = letzter && mitSekunde(x.e) && letzter.start !== null
      && letzter.zeit.abschnitt === x.e.zeit.abschnitt && x.e.zeit.sek - letzter.start <= FENSTER_SEK;
    const moment = passt ? letzter : { zeit: x.e.zeit, start: mitSekunde(x.e) ? x.e.zeit.sek : null, spiel: [], je: {} };
    if (!passt) momente.push(moment);
    if (x.e.art === "spiel") moment.spiel.push(x.e);
    else (moment.je[x.quelle] ||= []).push(x.e);
  }
  for (const m of momente) {
    const personenMitNotiz = Object.keys(m.je);
    m.minute = minute(bezug.format, m.zeit).text;
    m.mehrere = personenMitNotiz.length > 1;
    const urteile = new Set(personenMitNotiz.flatMap((id) => m.je[id].map((e) => e.einschaetzung).filter(Boolean)));
    m.unterschiedlich = m.mehrere && urteile.size > 1;
    delete m.start;
  }
  return { personen, momente };
}

// Passt die Auswahl zu einem Spiel? Nur ein Hinweis, Schreibweisen der Teams können abweichen.
export function gleichesSpiel(spiele) {
  const schluessel = (s) => [s?.datum, String(s?.heim || "").trim().toLowerCase(), String(s?.gast || "").trim().toLowerCase()].join("|");
  return new Set(spiele.map(schluessel)).size <= 1;
}
