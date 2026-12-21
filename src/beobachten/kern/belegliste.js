// Beobachten · Belegliste, Nachbesprechung und Austauschformat.
import { phasen } from "./spielformat.js";
import { minute } from "./uhr.js";
import { rolle, szene, aspekt, einschaetzung, spielereignis, BEREICHE, KATALOG_VERSION } from "./katalog.js";
import { sichtbar } from "./notizen.js";

export const SCHEMA_VERSION = 1;

// Chronologisch: zuerst nach Phase, dann nach Sekunde; ohne Sekunde ans Ende der Phase.
export function chronologisch(format, ereignisse) {
  const reihe = phasen(format);
  const rang = (e) => (e.zeit ? reihe.indexOf(e.zeit.abschnitt) : reihe.length);
  return [...ereignisse].sort((a, b) =>
    rang(a) - rang(b) ||
    (a.zeit?.sek ?? Infinity) - (b.zeit?.sek ?? Infinity) ||
    (a.erfasstMs ?? 0) - (b.erfasstMs ?? 0));
}

// Kurzzeile aus tatsächlich gewählten Feldern, nie ergänzt oder erfunden.
export function kurzzeile(format, e) {
  const teile = [minute(format, e.zeit).text];
  if (e.art === "spiel") {
    teile.push(spielereignis(e.typ)?.wort || e.typ);
    return teile.join(" · ");
  }
  teile.push(rolle(e.rolle)?.kurz || "");
  teile.push(szene(e.rolle, e.szene)?.wort || "Moment");
  if (e.einschaetzung) teile.push(einschaetzung(e.einschaetzung).wort);
  if (e.wichtig) teile.push("★ wichtig");
  return teile.filter(Boolean).join(" · ");
}

export function langzeilen(format, e) {
  const zeilen = [kurzzeile(format, e)];
  const zusatz = [
    ...e.details,
    ...e.aspekte.map((a) => aspekt(e.rolle, a)?.wort).filter(Boolean),
  ];
  if (zusatz.length) zeilen.push(`  ${zusatz.join(", ")}`);
  if (e.text) zeilen.push(`  „${e.text}“`);
  return zeilen;
}

export const offene = (zustand) => sichtbar(zustand).filter((e) => e.art === "notiz" && !e.einschaetzung);

// Für die Nachbesprechung: nach Abschnitt des Beobachtungsbogens, darin chronologisch.
// Ohne Szene: über den ersten Aspekt, sonst „Ohne Zuordnung“.
export function nachBereich(format, zustand) {
  const notizen = chronologisch(format, sichtbar(zustand).filter((e) => e.art === "notiz"));
  const bereichVon = (e) => szene(e.rolle, e.szene)?.bereich || aspekt(e.rolle, e.aspekte[0])?.bereich || null;
  const gruppen = BEREICHE.map((b) => ({ ...b, ereignisse: notizen.filter((e) => bereichVon(e) === b.id) }));
  gruppen.push({ id: "ohne", wort: "Ohne Zuordnung", ereignisse: notizen.filter((e) => !bereichVon(e)) });
  return gruppen.filter((g) => g.ereignisse.length);
}

// Zählung nur als Arbeitsstand, ausdrücklich keine Leistungsbewertung.
export function arbeitsstand(zustand) {
  const notizen = sichtbar(zustand).filter((e) => e.art === "notiz");
  const anzahl = (id) => notizen.filter((e) => e.einschaetzung === id).length;
  return { notizen: notizen.length, stark: anzahl("stark"), lernpunkt: anzahl("lernpunkt"), unklar: anzahl("unklar"), offen: anzahl(null), wichtig: notizen.filter((e) => e.wichtig).length };
}

export function spielTitel(spiel) {
  const paarung = [spiel?.heim, spiel?.gast].filter(Boolean).join(" – ") || "Spiel ohne Paarung";
  return [paarung, spiel?.altersklasse, spiel?.wettbewerb].filter(Boolean).join(" · ");
}

// Lesbare Belegliste (Teilen, Druck/PDF). Ausdrücklich keine Bewertung.
export function alsText(beobachtung) {
  const { format, spiel, zustand } = beobachtung;
  const kopf = [
    `Beobachtungsnotizen: ${spielTitel(spiel)}`,
    spiel?.datum ? `Datum: ${spiel.datum}` : null,
    "Persönliche Notizen, keine Bewertung und keine vollständige Spielerfassung.",
    "",
  ].filter((z) => z !== null);
  const zeilen = chronologisch(format, sichtbar(zustand)).flatMap((e) => langzeilen(format, e));
  return [...kopf, ...(zeilen.length ? zeilen : ["Keine Einträge."])].join("\n");
}

// Verlustfreies Austauschformat. Nur der fachliche Inhalt, keine Zugangsdaten.
export function alsJson(beobachtung) {
  return JSON.stringify({
    schemaVersion: SCHEMA_VERSION,
    katalogVersion: KATALOG_VERSION,
    id: beobachtung.id,
    spiel: beobachtung.spiel,
    format: beobachtung.format,
    rollen: beobachtung.rollen,
    ereignisse: beobachtung.zustand.ereignisse,
  }, null, 2);
}

// Import prüfen, bevor etwas übernommen wird. Gibt { daten } oder { fehler } zurück.
export function pruefeImport(text, maxBytes = 512_000) {
  if (typeof text !== "string" || text.length > maxBytes) return { fehler: "Datei zu groß oder leer" };
  let roh;
  try { roh = JSON.parse(text); } catch { return { fehler: "Keine gültige Beobachtungsdatei" }; }
  if (roh?.schemaVersion !== SCHEMA_VERSION) return { fehler: "Unbekannte Version der Datei" };
  if (!Array.isArray(roh.ereignisse) || roh.ereignisse.length > 2000) return { fehler: "Einträge fehlen oder zu viele" };
  const gueltigeAbschnitte = new Set(phasen(roh.format || {}));
  for (const e of roh.ereignisse) {
    if (typeof e?.id !== "string" || !["notiz", "spiel"].includes(e.art)) return { fehler: "Eintrag ohne gültige Art" };
    if (e.zeit && !gueltigeAbschnitte.has(e.zeit.abschnitt)) return { fehler: "Eintrag mit unbekannter Phase" };
    if (typeof e.text === "string" && e.text.length > 1000) return { fehler: "Text zu lang" };
  }
  return { daten: roh };
}
