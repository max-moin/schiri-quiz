// ============================================================
//  Testphase: Stellungsspiel und Blickfeld (21.12.2026)
// ------------------------------------------------------------
//  Versteckte Seite für die Testphase mit den Schiris. Nur mit
//  Anmeldung, weil jede Rückmeldung und jeder Blickfeld-Wert mit der
//  Person gespeichert wird (Migration testphase_trainingsspiele).
//
//  Diese Datei ist nur der Kleber zur Vereinsseite: Anmeldung, Datenbank,
//  Studienstand. Die beiden Spiele sind eigenständige Bausteine
//  (stellungsspiel-ansicht.js, blickfeld.js) und kennen davon nichts.
// ============================================================
import { DATENBANK } from "../../verein.config.js";
import { REGELSTAND } from "./stellungsspiel-logik.js";
import { erstelleStellungsspiel } from "./stellungsspiel-ansicht.js";
import { erstelleBlickfeld } from "./blickfeld.js";
import { studienstand, studienText } from "./blickfeld-studie.js";

const anmeldung = globalThis.SchiriSeitenAnmeldung?.anmeldung
  || globalThis.SchiriAnmeldung.erstelleAnmeldung({
    adresse: DATENBANK.adresse,
    oeffentlicherSchluessel: DATENBANK.oeffentlicherSchluessel,
  });
const loginDialog = globalThis.SchiriSeitenAnmeldung?.loginDialog || null;
const rpc = globalThis.SchiriRpc.erstelleRpc({
  adresse: DATENBANK.adresse,
  oeffentlicherSchluessel: DATENBANK.oeffentlicherSchluessel,
});
const $ = (id) => document.getElementById(id);
const NS = "http://www.w3.org/2000/svg";
const TEILNAMEN = {1: "Mitte", 2: "Mitte und Rand", 3: "Mit Störern"};

let stellung = null, blickfeld = null, teilVorgewaehlt = false;

// ---------- Speichern ----------
async function rueckmeldungSpeichern(d) {
  const person = anmeldung.lesen();
  if (!person) return false;
  const { error } = await rpc.rpc("schiri_stellung_rueckmelden", {
    p_schiedsrichter_id: person.id, p_pin: person.pin,
    p_szene: d.szene, p_art: d.art, p_regelstand: REGELSTAND,
    p_x: Math.round(d.x * 10) / 10, p_y: Math.round(d.y * 10) / 10,
    p_punkte: d.punkte, p_urteil: d.urteil, p_kommentar: d.kommentar,
  });
  return !error;
}

async function blickfeldSpeichern(wert) {
  const person = anmeldung.lesen();
  if (!person) return false;
  const { error } = await rpc.rpc("schiri_blickfeld_speichern", {
    p_schiedsrichter_id: person.id, p_pin: person.pin,
    p_teil: wert.teil, p_wert_ms: wert.wertMs, p_treffer: wert.treffer, p_durchgaenge: wert.durchgaenge,
  });
  if (!error) await verlaufLaden();
  return !error;
}

// ---------- Studienstand und Verlauf ----------
function zeigeStudie(zeilen) {
  const stand = studienstand(zeilen), text = studienText(stand);
  const reihenfolge = ["ausgang", "training", "abschluss", "fertig"];
  const jetzt = reihenfolge.indexOf(stand.phase);
  for (const li of document.querySelectorAll("[data-studie]")) {
    const i = reihenfolge.indexOf(li.dataset.studie);
    li.dataset.zustand = i < jetzt ? "fertig" : i === jetzt ? "jetzt" : "offen";
    if (i === jetzt) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
  }
  $("bf-studie-titel").textContent = text.titel;
  $("bf-studie-text").textContent = text.text;
  $("bf-studie").hidden = false;
  // Einmal pro Besuch den Teil vorwählen, der laut Plan dran ist.
  if (!teilVorgewaehlt && blickfeld) {
    teilVorgewaehlt = true;
    const teil = stand.phase === "training" ? 3 : stand.heuteOffen?.[0];
    if (teil) blickfeld.waehleTeil(teil);
  }
}

function kurve(werte) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 100 32");
  svg.setAttribute("class", "tp-kurve");
  svg.setAttribute("aria-hidden", "true");
  const l = werte.slice(-12), max = Math.max(...l), min = Math.min(...l), spanne = Math.max(1, max - min);
  const punkte = l.map((w, i) => [l.length === 1 ? 50 : 4 + i * 92 / (l.length - 1), 4 + (w - min) / spanne * 24]);
  const linie = document.createElementNS(NS, "polyline");
  linie.setAttribute("points", punkte.map((p) => p.join(",")).join(" "));
  svg.append(linie);
  const [x, y] = punkte.at(-1);
  const punkt = document.createElementNS(NS, "circle");
  punkt.setAttribute("cx", x); punkt.setAttribute("cy", y); punkt.setAttribute("r", "2.6");
  svg.append(punkt);
  return svg;
}

function leiseZeile(text) {
  const p = document.createElement("p");
  p.className = "tp-leise";
  p.textContent = text;
  return p;
}

async function verlaufLaden() {
  const person = anmeldung.lesen();
  if (!person) return;
  const { data, error } = await rpc.rpc("schiri_blickfeld_verlauf", { p_schiedsrichter_id: person.id, p_pin: person.pin });
  const ziel = $("bf-verlauf");
  if (error) { ziel.replaceChildren(leiseZeile("Dein Verlauf konnte gerade nicht geladen werden.")); return; }
  const zeilen = Array.isArray(data) ? data : [];
  zeigeStudie(zeilen);
  if (!zeilen.length) { ziel.replaceChildren(leiseZeile("Noch kein Durchlauf gespeichert. Nach dem ersten Teil siehst du hier deine Werte.")); return; }
  const schnitt = (l) => Math.round(l.reduce((a, b) => a + b, 0) / l.length);
  const liste = document.createElement("ul");
  liste.className = "tp-verlaufliste";
  for (const teil of [1, 2, 3]) {
    const werte = zeilen.filter((e) => Number(e.teil) === teil).map((e) => Number(e.wert_ms));
    if (!werte.length) continue;
    const li = document.createElement("li");
    const kopf = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = `Teil ${teil}: ${TEILNAMEN[teil]}`;
    const unter = document.createElement("small");
    unter.textContent = werte.length >= 6
      ? `Anfang ${schnitt(werte.slice(0, 3))} ms, jetzt ${schnitt(werte.slice(-3))} ms`
      : `${werte.length} ${werte.length === 1 ? "Durchlauf" : "Durchläufe"}`;
    kopf.append(name, unter);
    const zahl = document.createElement("p");
    zahl.className = "tp-verlauf-zahl";
    const z = document.createElement("strong");
    z.textContent = werte.at(-1);
    zahl.append(z, " ms");
    li.append(kopf, kurve(werte), zahl);
    liste.append(li);
  }
  ziel.replaceChildren(liste);
}

// ---------- Umschalten und Anmeldung ----------
function zeigeBereich(name) {
  $("st-bereich").hidden = name !== "stellung";
  $("bf-bereich").hidden = name !== "blickfeld";
  for (const b of document.querySelectorAll("[data-bereich]")) b.setAttribute("aria-pressed", String(b.dataset.bereich === name));
  if (name === "blickfeld") { blickfeld?.zeigen(); void verlaufLaden(); }
}

function starte() {
  const person = anmeldung.lesen();
  $("tp-zugang").hidden = !!person;
  $("tp-inhalt").hidden = !person;
  if (!person) return;
  if (!stellung) stellung = erstelleStellungsspiel({ wurzel: $("st-wurzel"), beiRueckmeldung: rueckmeldungSpeichern });
  if (!blickfeld) blickfeld = erstelleBlickfeld({ wurzel: $("bf-wurzel"), beiFertig: blickfeldSpeichern });
  zeigeBereich($("bf-bereich").hidden ? "stellung" : "blickfeld");
}

for (const b of document.querySelectorAll("[data-bereich]")) b.addEventListener("click", () => zeigeBereich(b.dataset.bereich));
$("tp-anmelden")?.addEventListener("click", async () => {
  if (!loginDialog) return;
  const ergebnis = await loginDialog.oeffne({ grund: "Melde dich an, um an der Testphase teilzunehmen." });
  if (ergebnis.status === "angemeldet") starte();
});

anmeldung.abonniere(starte);
