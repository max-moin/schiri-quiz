// ============================================================
//  Testphase: Stellungsspiel und Blickfeld (21.12.2026)
// ------------------------------------------------------------
//  Versteckte Seite für die Testphase mit den Schiris. Nur mit
//  Anmeldung, weil jede Rückmeldung und jeder Blickfeld-Wert mit der
//  Person gespeichert wird (Supabase-Migration testphase_trainingsspiele).
//  Auswerten kann der Obmann über obmann_stellung_rueckmeldungen und
//  obmann_blickfeld_ergebnisse.
// ============================================================
import { DATENBANK } from "../../verein.config.js";
import { REGELSTAND } from "./stellungsspiel-logik.js";
import { erstelleStellungsspiel } from "./stellungsspiel-ansicht.js";
import { erstelleBlickfeld } from "./blickfeld.js";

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
const datum = new Intl.DateTimeFormat("de-DE", {day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"});

let stellung = null, blickfeld = null, letzteSzene = null;

// ---------- Rückmeldung zum Stellungsspiel ----------
function rueckmeldungZuruecksetzen(ergebnis) {
  letzteSzene = ergebnis;
  for (const feld of document.querySelectorAll('input[name="st-urteil"]')) feld.checked = false;
  $("st-urteil-gruppe").removeAttribute("aria-invalid");
  $("st-kommentar").value = "";
  $("st-speichern").disabled = false;
  $("st-speichern").textContent = "Rückmeldung speichern";
  $("st-meldung").textContent = "";
}

async function rueckmeldungSpeichern() {
  const person = anmeldung.lesen();
  const gewaehlt = document.querySelector('input[name="st-urteil"]:checked');
  if (!gewaehlt) {
    $("st-urteil-gruppe").setAttribute("aria-invalid", "true");
    $("st-meldung").textContent = "Bitte wähle zuerst „Passt“ oder „Passt nicht“.";
    document.querySelector('input[name="st-urteil"]').focus();
    return;
  }
  if (!person || !letzteSzene) return;
  $("st-speichern").disabled = true;
  $("st-speichern").textContent = "Speichert …";
  const { error } = await rpc.rpc("schiri_stellung_rueckmelden", {
    p_schiedsrichter_id: person.id, p_pin: person.pin,
    p_szene: letzteSzene.szene, p_art: letzteSzene.art, p_regelstand: REGELSTAND,
    p_x: Math.round(letzteSzene.x * 10) / 10, p_y: Math.round(letzteSzene.y * 10) / 10,
    p_punkte: letzteSzene.punkte, p_urteil: gewaehlt.value, p_kommentar: $("st-kommentar").value.trim(),
  });
  if (error) {
    $("st-speichern").disabled = false;
    $("st-speichern").textContent = "Rückmeldung speichern";
    $("st-meldung").textContent = "Konnte nicht gespeichert werden. Deine Eingabe bleibt stehen, versuch es gleich noch einmal.";
    return;
  }
  $("st-speichern").textContent = "Gespeichert";
  $("st-meldung").textContent = "Danke. Weiter mit der nächsten Szene.";
}

// ---------- Blickfeld: speichern und Verlauf ----------
async function blickfeldSpeichern(wert) {
  const person = anmeldung.lesen();
  if (!person) return;
  $("bf-gespeichert").textContent = "Speichert …";
  const { error } = await rpc.rpc("schiri_blickfeld_speichern", {
    p_schiedsrichter_id: person.id, p_pin: person.pin,
    p_teil: wert.teil, p_wert_ms: wert.wertMs, p_treffer: wert.treffer, p_durchgaenge: wert.durchgaenge,
  });
  $("bf-gespeichert").textContent = error ? "Der Wert konnte nicht gespeichert werden." : "In deinem Verlauf gespeichert.";
  if (!error) await verlaufLaden();
}

async function verlaufLaden() {
  const person = anmeldung.lesen();
  if (!person) return;
  const { data, error } = await rpc.rpc("schiri_blickfeld_verlauf", { p_schiedsrichter_id: person.id, p_pin: person.pin });
  const ziel = $("bf-verlauf");
  if (error) { ziel.textContent = "Dein Verlauf konnte gerade nicht geladen werden."; return; }
  const zeilen = Array.isArray(data) ? data : [];
  if (!zeilen.length) { ziel.textContent = "Noch kein Durchlauf gespeichert."; return; }
  const schnitt = (l) => Math.round(l.reduce((a, e) => a + Number(e.wert_ms), 0) / l.length);
  const liste = document.createElement("ul");
  liste.className = "b-zeilen";
  for (const teil of [1, 2, 3]) {
    const l = zeilen.filter((e) => Number(e.teil) === teil);
    if (!l.length) continue;
    const li = document.createElement("li");
    li.className = "b-zeile";
    const text = document.createElement("div");
    text.className = "b-zeile-text";
    const titel = document.createElement("strong");
    const unter = document.createElement("small");
    if (l.length >= 6) {
      titel.textContent = `Teil ${teil}: ${schnitt(l.slice(0, 3))} → ${schnitt(l.slice(-3))} ms`;
      unter.textContent = `Erste drei gegen letzte drei von ${l.length} Durchläufen, zuletzt ${datum.format(new Date(l.at(-1).erstellt_am))}`;
    } else {
      titel.textContent = `Teil ${teil}: ${schnitt(l)} ms im Schnitt`;
      unter.textContent = `${l.length} ${l.length === 1 ? "Durchlauf" : "Durchläufe"}, ab sechs siehst du den Vergleich Anfang gegen jetzt`;
    }
    text.append(titel, unter);
    li.append(text);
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
  if (!stellung) stellung = erstelleStellungsspiel({ $, beiGeprueft: rueckmeldungZuruecksetzen });
  if (!blickfeld) blickfeld = erstelleBlickfeld({ $, beiFertig: blickfeldSpeichern });
  zeigeBereich($("bf-bereich").hidden ? "stellung" : "blickfeld");
}

for (const b of document.querySelectorAll("[data-bereich]")) b.addEventListener("click", () => zeigeBereich(b.dataset.bereich));
$("st-speichern").addEventListener("click", rueckmeldungSpeichern);
for (const feld of document.querySelectorAll('input[name="st-urteil"]')) feld.addEventListener("change", () => {
  $("st-urteil-gruppe").removeAttribute("aria-invalid");
  $("st-meldung").textContent = "";
});
$("tp-anmelden")?.addEventListener("click", async () => {
  if (!loginDialog) return;
  const ergebnis = await loginDialog.oeffne({ grund: "Melde dich an, um an der Testphase teilzunehmen." });
  if (ergebnis.status === "angemeldet") starte();
});

anmeldung.abonniere(starte);
