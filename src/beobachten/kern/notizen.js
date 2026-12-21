// Beobachten · Notizen als Folge von Vorgängen.
// Jeder Vorgang hat eine eigene ID (opId). Wiederholtes Anwenden desselben
// Vorgangs (z. B. nach Sync-Wiederholung) ändert nichts. Der Zustand ist reines
// JSON, damit Speicher-Adapter (Browser, Server, App) ihn ohne Umbau ablegen können.
import { rolle, szene, aspekt, einschaetzung, spielereignis } from "./katalog.js";

export const TEXT_MAX = 1000;
export const FRISCH_MS = 75_000;

export const leererZustand = () => ({ ereignisse: [], verlauf: [], angewandt: {} });

const finde = (zustand, id) => zustand.ereignisse.find((e) => e.id === id);

function grundEreignis(op) {
  return {
    id: op.id,
    art: "notiz",
    zeit: op.zeit || null,
    ursprungZeit: op.zeit || null,
    erfasstMs: op.jetztMs ?? null,
    rolle: op.rolle,
    szene: op.szene || null,
    einschaetzung: op.einschaetzung || null,
    wichtig: false,
    aspekte: [],
    details: [],
    text: "",
    ort: null,
    geloescht: false,
    rev: 1,
  };
}

const umschalten = (liste, wert, an) =>
  an ? (liste.includes(wert) ? liste : [...liste, wert]) : liste.filter((w) => w !== wert);

const gueltigerOrt = (ort) =>
  ort === null || (ort && [ort.szene, ort.schiri].every((p) =>
    p === null || p === undefined || (Array.isArray(p) && p.length === 2 && p.every((z) => Number.isFinite(z) && z >= -5 && z <= 110))));

// Gibt eine Fehlermeldung zurück oder null, wenn der Vorgang gültig ist.
export function pruefe(zustand, op) {
  if (!op || typeof op.opId !== "string" || !op.opId) return "Vorgang ohne ID";
  if (op.op === "rueckgaengig") return null;
  if (typeof op.id !== "string" || !op.id) return "Eintrag ohne ID";
  const e = finde(zustand, op.id);
  if (op.op === "markieren") {
    if (e) return "Eintrag existiert schon";
    if (!rolle(op.rolle)) return "Unbekannte Rolle";
    if (op.szene && !szene(op.rolle, op.szene)) return "Szene passt nicht zur Rolle";
    if (op.einschaetzung && !einschaetzung(op.einschaetzung)) return "Unbekannte Einschätzung";
    return null;
  }
  if (op.op === "spielereignis") {
    if (e) return "Eintrag existiert schon";
    return spielereignis(op.typ) ? null : "Unbekanntes Spielereignis";
  }
  if (!e || e.geloescht) return "Eintrag nicht gefunden";
  if ((op.op === "aspekt" || op.op === "detail") && typeof op.an !== "boolean") return "An oder aus fehlt";
  switch (op.op) {
    case "bewerten": return op.wert === null || einschaetzung(op.wert) ? null : "Unbekannte Einschätzung";
    case "wichtig": return typeof op.wert === "boolean" ? null : "Wert fehlt";
    case "szene": return op.szene === null || szene(e.rolle, op.szene) ? null : "Szene passt nicht zur Rolle";
    case "aspekt": return aspekt(e.rolle, op.aspekt) ? null : "Aspekt passt nicht zur Rolle";
    case "detail": {
      const s = szene(e.rolle, e.szene);
      return s && s.details.includes(op.detail) ? null : "Detail passt nicht zur Szene";
    }
    case "rolle": return rolle(op.rolle) ? null : "Unbekannte Rolle";
    case "text": return typeof op.text === "string" && op.text.length <= TEXT_MAX ? null : "Text zu lang";
    case "zeit": return op.zeit && typeof op.zeit.abschnitt === "string" ? null : "Zeit fehlt";
    case "ort": return gueltigerOrt(op.ort) ? null : "Ort ungültig";
    case "loeschen": return null;
    default: return "Unbekannter Vorgang";
  }
}

function aendere(e, op) {
  if ((op.op === "aspekt" || op.op === "detail") && typeof op.an !== "boolean") return "An oder aus fehlt";
  switch (op.op) {
    case "bewerten": return { ...e, einschaetzung: op.wert };
    case "wichtig": return { ...e, wichtig: op.wert };
    // Neue Szene: Details der alten Szene passen nicht mehr.
    case "szene": return { ...e, szene: op.szene, details: op.szene === e.szene ? e.details : [] };
    case "aspekt": return { ...e, aspekte: umschalten(e.aspekte, op.aspekt, op.an) };
    case "detail": return { ...e, details: umschalten(e.details, op.detail, op.an) };
    // Rollenwechsel: Szene und Aspekte gehören zum Profil der alten Rolle.
    case "rolle": {
      const bleibt = szene(op.rolle, e.szene);
      return { ...e, rolle: op.rolle, szene: bleibt ? e.szene : null, details: bleibt ? e.details : [], aspekte: e.aspekte.filter((a) => aspekt(op.rolle, a)) };
    }
    case "text": return { ...e, text: op.text.trim() };
    case "zeit": return { ...e, zeit: op.zeit };
    case "ort": return { ...e, ort: op.ort };
    case "loeschen": return { ...e, geloescht: true };
    default: return e;
  }
}

// Wendet einen Vorgang an. Ungültige oder bereits angewandte Vorgänge lassen
// den Zustand unverändert (Fehler vorher mit pruefe() anzeigen).
export function wende(zustand, op) {
  if (zustand.angewandt[op?.opId] || pruefe(zustand, op)) return zustand;
  const angewandt = { ...zustand.angewandt, [op.opId]: true };

  if (op.op === "rueckgaengig") {
    const letzter = zustand.verlauf.at(-1);
    if (!letzter) return { ...zustand, angewandt };
    const ereignisse = letzter.vorher
      ? zustand.ereignisse.map((e) => (e.id === letzter.id ? { ...letzter.vorher, rev: e.rev + 1 } : e))
      : zustand.ereignisse.filter((e) => e.id !== letzter.id);
    return { ereignisse, verlauf: zustand.verlauf.slice(0, -1), angewandt };
  }

  if (op.op === "markieren" || op.op === "spielereignis") {
    const neu = op.op === "markieren"
      ? grundEreignis(op)
      : { ...grundEreignis({ ...op, rolle: null }), art: "spiel", typ: op.typ };
    return {
      ereignisse: [...zustand.ereignisse, neu],
      verlauf: [...zustand.verlauf, { opId: op.opId, id: op.id, vorher: null }].slice(-50),
      angewandt,
    };
  }

  const alt = finde(zustand, op.id);
  const neu = { ...aendere(alt, op), rev: alt.rev + 1 };
  return {
    ereignisse: zustand.ereignisse.map((e) => (e.id === op.id ? neu : e)),
    verlauf: [...zustand.verlauf, { opId: op.opId, id: op.id, vorher: alt }].slice(-50),
    angewandt,
  };
}

export const wendeAlle = (zustand, ops) => ops.reduce(wende, zustand);

export const sichtbar = (zustand) => zustand.ereignisse.filter((e) => !e.geloescht);

// Die aktive Zeile bezieht sich nur kurz auf den letzten Eintrag. Danach
// braucht eine Bewertung einen bewussten Tipp auf die Zeile, damit nicht
// versehentlich eine Szene von vor sieben Minuten bewertet wird.
export function istFrisch(ereignis, jetztMs, grenzeMs = FRISCH_MS) {
  return Boolean(ereignis && ereignis.erfasstMs !== null && jetztMs - ereignis.erfasstMs <= grenzeMs);
}

export function alterText(ereignis, jetztMs) {
  if (!ereignis || ereignis.erfasstMs === null) return "";
  const sek = Math.max(0, Math.round((jetztMs - ereignis.erfasstMs) / 1000));
  if (sek < 10) return "gerade eben";
  if (sek < 60) return `vor ${sek} s`;
  return `vor ${Math.floor(sek / 60)} min`;
}

// Alle Einträge eines Abschnitts um delta Sekunden verschieben (nach Rückfrage).
// Liefert Vorgänge, damit Rückgängig und Sync wie gewohnt funktionieren.
export function verschiebeAbschnitt(zustand, abschnittId, deltaSek, neueOpId) {
  return sichtbar(zustand)
    .filter((e) => e.zeit?.abschnitt === abschnittId && e.zeit.sek !== null)
    .map((e) => ({ op: "zeit", opId: neueOpId(), id: e.id, zeit: { abschnitt: abschnittId, sek: Math.max(0, e.zeit.sek + deltaSek) } }));
}
