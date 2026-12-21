// Beobachten · Teilen, Nachbesprechung und Auswertung des Werkzeugs (B5, B6).
// Rein: kein DOM, kein Speicher, kein Netz.
import { sichtbar } from "./notizen.js";
import { chronologisch, langzeilen } from "./belegliste.js";
import { QUELLEN, quelle } from "./video.js";

export const LERNPUNKTE_MAX = 3;
export const RUECKMELDUNG_TEXT_MAX = 500;

// Felder einer Nachbesprechung, in dieser Reihenfolge angezeigt und gedruckt.
export const INHALT_FELDER = Object.freeze([
  { id: "staerken", wort: "Was gut war" },
  { id: "lernpunkte", wort: "Lernpunkte (höchstens drei)" },
  { id: "fragen", wort: "Offene Fragen" },
  { id: "weitere", wort: "Weitere Beobachtungen" },
  { id: "lernziel", wort: "Lernziel bis zum nächsten Mal" },
]);

export const BEDIENUNG = Object.freeze([
  { id: "leicht", wort: "Ging leicht nebenbei" },
  { id: "ging", wort: "Ging, kostete etwas Blick" },
  { id: "zu_langsam", wort: "Zu langsam im Spiel" },
]);

const teilbar = (zustand) => sichtbar(zustand).filter((e) => e.art === "notiz");

// Vorauswahl beim Teilen: alles, was schon eingeordnet ist. Offene Momente
// bleiben privat, bis man sie selbst ankreuzt.
export const vorauswahl = (zustand) => teilbar(zustand).filter((e) => e.einschaetzung).map((e) => e.id);

// Momentaufnahme für den Obmann: nur fachliche Felder, keine Bedienspuren.
// Neutrale Spielereignisse (Tore, Karten, Spieltemperatur) gehen mit, sobald
// überhaupt etwas geteilt wird: Sie sind Zeitanker, wenn mehrere Personen
// dasselbe Spiel beobachten, und bewerten niemanden.
export function teilFassung(zustand, ids) {
  const gewaehlt = new Set(ids);
  const notizen = teilbar(zustand)
    .filter((e) => gewaehlt.has(e.id))
    .map(({ id, art, zeit, rolle, szene, einschaetzung, wichtig, aspekte, details, text }) =>
      ({ id, art, zeit, rolle, szene, einschaetzung: einschaetzung || null, wichtig: Boolean(wichtig), aspekte: aspekte || [], details: details || [], text: text || "" }));
  if (!notizen.length) return [];
  const anker = sichtbar(zustand).filter((e) => e.art === "spiel").map(({ id, art, typ, zeit }) => ({ id, art, typ, zeit }));
  return [...notizen, ...anker];
}

export const nurNotizen = (ereignisse) => (ereignisse || []).filter((e) => e.art === "notiz");

// Wurde nach dem Teilen noch etwas geändert? Dann sieht der Obmann einen älteren Stand.
export function teilenVeraltet(beobachtung) {
  const am = Date.parse(beobachtung?.geteilt?.am || "");
  return Number.isFinite(am) && (beobachtung.geaendertMs || 0) > am + 1000;
}

// Entwurf für den Obmann aus geteilten Notizen mehrerer Beobachtungen.
// Wichtige Lernpunkte zuerst; höchstens drei, damit das Gespräch fokussiert bleibt.
export function entwurf(quellen) {
  const mehrere = new Set(quellen.map((q) => q.person).filter(Boolean)).size > 1;
  const zeilen = (art) => quellen.flatMap(({ format, ereignisse, person }) =>
    chronologisch(format, ereignisse.filter((e) => e.einschaetzung === art))
      .map((e) => ({ wichtig: Boolean(e.wichtig), text: langzeilen(format, e).map((z) => z.trim()).join(" – ") + (mehrere ? ` (${person})` : "") })));
  const lern = zeilen("lernpunkt").sort((a, b) => Number(b.wichtig) - Number(a.wichtig));
  return {
    staerken: zeilen("stark").map((z) => z.text).join("\n"),
    lernpunkte: lern.slice(0, LERNPUNKTE_MAX).map((z) => z.text).join("\n"),
    fragen: zeilen("unklar").map((z) => z.text).join("\n"),
    weitere: lern.slice(LERNPUNKTE_MAX).map((z) => z.text).join("\n"),
    lernziel: "",
  };
}

export function pruefeInhalt(inhalt) {
  const felder = INHALT_FELDER.map((f) => f.id);
  const sauber = Object.fromEntries(felder.map((f) => [f, String(inhalt?.[f] ?? "").trim()]));
  if (felder.some((f) => sauber[f].length > 8000)) return { fehler: "Ein Feld ist zu lang" };
  if (!felder.some((f) => sauber[f])) return { fehler: "Die Nachbesprechung ist noch leer" };
  return { inhalt: sauber };
}

export function pruefeRueckmeldung(r) {
  if (!r) return null;
  const bedienung = BEDIENUNG.some((b) => b.id === r.bedienung) ? r.bedienung : null;
  const text = String(r.text ?? "").trim().slice(0, RUECKMELDUNG_TEXT_MAX);
  return bedienung || text ? { bedienung, text } : null;
}

// B6: Zählwerte je Beobachtung zu einer Übersicht. Bewertet die Bedienung,
// nie die beobachtete Person.
export function nutzungZusammenfassen(zeilen) {
  const summe = (f) => zeilen.reduce((s, z) => s + (Number(f(z)) || 0), 0);
  const anteil = (a, b) => (b ? Math.round((a / b) * 100) : null);
  const notizen = summe((z) => z.notizen);
  const vorgaenge = summe((z) => Object.values(z.vorgaenge || {}).reduce((s, n) => s + n, 0));
  const zaehle = (art) => summe((z) => z.vorgaenge?.[art]);
  const bedienung = Object.fromEntries(BEDIENUNG.map((b) => [b.id, zeilen.filter((z) => z.rueckmeldung?.bedienung === b.id).length]));
  return {
    beobachtungen: zeilen.length,
    personen: new Set(zeilen.map((z) => z.person)).size,
    beendet: zeilen.filter((z) => z.phase === "ende").length,
    notizenSchnitt: zeilen.length ? Math.round(notizen / zeilen.length) : null,
    eingeordnet: anteil(summe((z) => z.bewertet), notizen),
    mitSzene: anteil(summe((z) => z.mit_szene), notizen),
    rueckgaengig: anteil(zaehle("rueckgaengig"), vorgaenge),
    zeitKorrigiert: anteil(zaehle("zeit"), notizen),
    geteilt: zeilen.filter((z) => z.geteilt).length,
    quellen: Object.fromEntries(QUELLEN.map((q) => [q.wort, zeilen.filter((z) => quelle(z.spiel).id === q.id).length])),
    bedienung,
    stimmen: zeilen.filter((z) => z.rueckmeldung?.text).map((z) => ({ person: z.person, text: z.rueckmeldung.text, bedienung: z.rueckmeldung.bedienung })),
  };
}
