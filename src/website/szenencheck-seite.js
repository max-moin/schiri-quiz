import { DATENBANK } from "../../verein.config.js";
import { starteSzenenSpiel, szenenVideo } from "./szenencheck-spiel.js";
import { bildschirmHinweis } from "./szenencheck-vollbild.js";
import { fortschrittsBalken, gespeicherteSzenen } from "./szenencheck-ablauf.js";

const root = document.getElementById("szenencheck");
const anmeldung = globalThis.SchiriAnmeldung.erstelleAnmeldung(DATENBANK);
const login = globalThis.SchiriLoginDialog.erstelleLoginDialog({ anmeldung, maskierung: globalThis.SchiriQuizMaskedInputs });
const escape = x => String(x ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const datum = x => new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(x));
const namen = { foul: "Foul", weiterspielen: "Weiterspielen", keine: "Keine Karte", gelb: "Gelbe Karte", gelb_rot: "Gelb-Rote Karte", rot: "Rote Karte" };
const fehler = { zugang: "Zugang nicht möglich. Prüfe deine Vereinsanmeldung.", backend: "Die Rundenverwaltung ist gerade nicht verfügbar.", warte: "Zu viele Versuche. Bitte warte 15 Minuten.", geschlossen: "Die Abstimmung ist beendet oder pausiert. Lade die Runde neu.", phase: "Die Rundenphase hat gewechselt. Lade die Runde neu; deine Stimme wurde nicht übernommen.", runde: "Diese Runde ist nicht mehr verfügbar.", clip: "Das Video ist gerade nicht verfügbar.", antwort: "Bitte vervollständige deine Antwort." };
const altzugang = new URL(globalThis.location?.href || "https://example.invalid/").searchParams.get("pilot") === "1";
let person, code = "", pilot = false, stand, archivRunde, position = 0, generation = 0, busy = false;
let spiel = null;
const entwuerfe = new Map();

async function api(aktion, zusatz = {}) {
  const res = await fetch(`${DATENBANK.adresse}/functions/v1/szenencheck`, {
    method: "POST", cache: "no-store", credentials: "omit",
    headers: { "content-type": "application/json", apikey: DATENBANK.oeffentlicherSchluessel },
    body: JSON.stringify({ aktion, person: person?.id, pin: person?.pin, ...(aktion.startsWith("v2-") ? {} : {code}), ...zusatz }),
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(fehler[data.fehler] || "Der Szenencheck ist gerade nicht erreichbar."), { grund: data.fehler, http:res.status });
  return data;
}

function status(text, istFehler = false) {
  const el = root.querySelector("[data-status]");
  if (el) { el.textContent = text; el.classList.toggle("sc-fehler", istFehler); }
}
function antwortText(a) {
  if (!a) return "Keine Antwort abgegeben";
  if (a.enthaltung) return "Nicht beurteilbar";
  if (a.text) return a.text;
  return a.wahl || [namen[a.pfiff], namen[a.karte]].filter(Boolean).join(" · ") || "Freitext abgegeben";
}
function szene() { return stand?.szenen?.[position]; }
function quellenlink(link) {
  try {
    const url = new URL(link);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}
function statistik() {
  const gesamt = stand.szenen.map(s => (stand.recap?.[s.id] || []).reduce((sum,r) => sum+Number(r.anzahl || 0),0));
  const maximum = Math.max(1,...gesamt);
  return `<details class="sc-statistik"><summary>Rundenstatistik ansehen</summary><p>Abgegebene Antworten pro Szene. Teststimmen und Namen werden nicht angezeigt.</p>
    <ul>${gesamt.map((n,i)=>`<li><label><span>${i+1}. ${escape(stand.szenen[i].titel)} · <strong>${n}</strong></span><meter min="0" max="${maximum}" value="${n}">${n}</meter></label></li>`).join("")}</ul></details>`;
}
function archiv() {
  const optionen = (stand.archiv || []).map(r => ({...r,label:r.titel}));
  optionen.push(...(stand.vorschauen || []).map(r => ({...r,label:`Testvorschau · ${r.titel}`})));
  return optionen.length ? `<form id="sc-archiv" class="sc-archiv"><label for="sc-runde">Runde auswählen</label><div><select id="sc-runde" name="runde"><option value="">Aktuelle Runde</option>
    ${optionen.map(r => `<option value="${escape(r.id)}"${r.id === archivRunde ? " selected" : ""}>${escape(r.label)}</option>`).join("")}</select><button>Öffnen</button></div></form>` : "";
}
function render() {
  const sc = szene(), test = stand?.phase === "test", offen = test || stand?.phase === "offen";
  const beschreibung = '<p>Szene ansehen, selbst entscheiden und später die Einschätzungen vergleichen. Ohne Punkte und ohne KI-Bewertung.</p>';
  const nachricht = '<p class="sc-status" data-status role="status"></p>';
  if (!person) {
    root.innerHTML = `<p class="sc-meta">Szenencheck</p><h1>Entscheiden</h1>${beschreibung}<button class="sc-primaer" data-action="login">Mit Vereinskennung anmelden</button>${nachricht}`;
  } else if (!stand && pilot) {
    root.innerHTML = `<p class="sc-meta">Vereinsinterner Pilot</p><h1>Entscheiden</h1>${beschreibung}<form id="sc-code"><label for="sc-pin">Pilotcode</label><input id="sc-pin" name="code" type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]{4}" maxlength="4" required><button class="sc-primaer">Entsperren</button></form><p><button data-action="neueste">Reguläre Runde prüfen</button></p>${nachricht}`;
  } else if (!stand) {
    root.innerHTML = `<p class="sc-meta">Szenencheck</p><h1>Entscheiden</h1>${beschreibung}<button data-action="neueste">Vereinsrunde laden</button>${nachricht}`;
  } else if (!sc) {
    const info = { geplant:()=>`Die nächste Runde startet am ${datum(stand.beginn)} Uhr.`,
      pausiert:()=>"Diese Runde pausiert. Bis zur Fortsetzung sind Clips und Abstimmung nicht verfügbar.",
      geschlossen:()=>stand.aufloesung ? `Die Abstimmung ist beendet. Rückblick ab ${datum(stand.aufloesung)} Uhr.` : "Die Abstimmung ist beendet. Der Rückblick folgt nach Freigabe." };
    root.innerHTML = `<p class="sc-meta">Szenencheck</p><h1>Entscheiden</h1><p>${info[stand.phase]?.() || "Es wurde noch keine Runde angesetzt."}</p><button data-action="neueste">Aktualisieren</button>${archiv()}${nachricht}`;
  } else if (offen) {
    const beantwortet = gespeicherteSzenen(stand), gesamt = stand.szenen.length;
    root.innerHTML = `<p class="sc-rundenstatus">${test ? "Testvorschau" : "Abstimmung offen"}</p><h1>${escape(stand.titel)}</h1>
      <div class="sc-einstieg-fortschritt"><div><strong>${beantwortet} / ${gesamt}</strong> beantwortet</div>${fortschrittsBalken(stand)}</div>
      <p class="sc-frist">Änderbar bis ${datum(stand.schluss)} Uhr</p>
      ${test ? '<p>Testvorschau · Deine Stimme zählt nicht zur Vereinsabstimmung.</p>' : ""}
      <button class="sc-primaer" data-action="starten">${beantwortet === gesamt ? "Deine Entscheidungen" : beantwortet || entwuerfe.size ? "Runde fortsetzen" : "Runde starten"}</button>
      <button class="sc-aktualisieren" data-action="aktuell" aria-label="Runde aktualisieren" title="Aktualisieren">↻</button>
      <details class="sc-einstieg-details"><summary>Bedienung & Hinweise</summary>
      <p>Antworten antippen oder auf der Antwortfläche wischen.</p>
      <ul class="sc-einstieg-hilfe"><li>Pfiff: ← Weiterspielen · Foul →</li><li>Karten: ← Keine · ↑ Gelb · → Gelb-Rot · ↓ Rot</li></ul>
      <p>Ohne Punkte. Gruppenvergleich im Rückblick. Freitext bleibt für andere Schiedsrichter verborgen.</p>${bildschirmHinweis()}</details>${nachricht}${archiv()}`;
  } else {
    const beantwortet = Object.keys(stand.stimmen).length;
    const zahlen = stand.recap[sc.id] || [];
    const quelle = quellenlink(sc.quelle);
    const antwort = `<section class="sc-recap"><h3>Gruppenvergleich</h3><p>Deine Antwort: ${escape(antwortText(stand.stimmen[sc.id]))}</p>
        ${zahlen.length ? `<ul>${zahlen.map(row => `<li>${escape(antwortText(row.antwort))}: <strong>${Number(row.anzahl)}</strong></li>`).join("")}</ul>` : "<p>Keine Stimmen abgegeben.</p>"}
        ${sc.feld ? `<p><strong>Entscheidung auf dem Feld / Einordnung:</strong> ${escape(sc.feld)}</p>` : ""}${quelle ? `<p><a href="${escape(quelle)}" target="_blank" rel="noopener noreferrer">Quelle zur Einordnung ↗</a></p>` : ""}<p>Die Abstimmung zeigt Einschätzungen, keine Musterlösung.</p></section>`;
    root.innerHTML = `<p class="sc-meta">Rückblick · ${beantwortet} von ${stand.szenen.length} beantwortet</p><h1>${escape(stand.titel)}</h1>
      <p>Abstimmung beendet · Stimmen ohne Namen</p>
      <p class="sc-meta">Szene ${position + 1} / ${stand.szenen.length}</p><h2 tabindex="-1">${escape(sc.titel)}</h2>
      <div class="sc-video" data-video><button data-action="video">${sc.privat ? "Clip laden" : "YouTube-Clip laden"}</button></div>
      ${sc.privat ? "" : `<p><small>Ausschnitt: ${formatZeit(sc.start)}–${formatZeit(sc.ende)} · lädt Inhalte von YouTube.</small></p>`}
      ${sc.kontext ? `<p>${escape(sc.kontext)}</p>` : ""}${antwort}${nachricht}
      <nav class="sc-zeile" aria-label="Szenen wechseln"><button data-action="zurueck"${position === 0 ? " disabled" : ""}>Zurück</button><button data-action="aktuell">Aktualisieren</button><button data-action="weiter"${position >= stand.szenen.length - 1 ? " disabled" : ""}>Weiter</button></nav>
      ${!pilot && stand.phase==="recap" ? statistik() : ""}${archiv()}${pilot ? '<p><button data-action="neueste">Zur regulären Vereinsrunde</button></p>' : ""}`;
  }
}
function formatZeit(x) { return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, "0")}`; }
async function lade(runde = archivRunde, alt = pilot) {
  let data;
  try { data = await api(alt ? "laden" : "v2-laden", runde ? { runde } : {}); }
  catch (e) {
    if (alt || runde || e.http !== 400 || e.grund !== "anfrage") throw e;
    data = {phase:"leer"}; // Kein alter Pilotcode im Standardzugang.
  }
  return () => {
    if (data.id !== stand?.id || data.phase !== stand?.phase) { position = 0; entwuerfe.clear(); }
    pilot = alt;
    stand = data.phase === "pilot" ? { phase:"leer" } : data;
    archivRunde = runde; render();
  };
}
function starteSpiel() {
  const g = generation, runde = stand, istPilot = pilot;
  spiel = starteSzenenSpiel({
    stand: runde, entwuerfe,
    speichern: async (sc, antwort) => {
      await api(istPilot ? "stimme" : "v2-stimme", { runde: runde.id, szene: sc.id, antwort,
        ...(istPilot ? {} : { test: runde.phase === "test" }) });
    },
    clipLaden: async sc => {
      const data = await api(istPilot ? "video" : "v2-video", { runde: runde.id, szene: sc.id });
      const url = new URL(data.url);
      if (url.origin !== new URL(DATENBANK.adresse).origin || !url.pathname.startsWith("/storage/v1/object/sign/szenencheck-clips/")) throw new Error(fehler.clip);
      return url.href;
    },
    aktualisieren: () => { if (g === generation) ausfuehren(lade); },
    beimSchliessen: () => { spiel = null; if (g === generation) render(); },
  });
}
async function video() {
  const sc = szene();
  if (sc.privat) {
    const data = await api(pilot ? "video" : "v2-video", { runde: stand.id, szene: sc.id });
    const url = new URL(data.url);
    if (url.origin !== new URL(DATENBANK.adresse).origin || !url.pathname.startsWith("/storage/v1/object/sign/szenencheck-clips/")) throw new Error(fehler.clip);
    return () => {
      const v = document.createElement("video");
      v.controls = true; v.playsInline = true; v.preload = "metadata"; v.src = url.href;
      v.addEventListener("error", () => {
        if (!v.isConnected) return;
        const b = document.createElement("button"); b.dataset.action = "video"; b.textContent = "Clip neu laden"; v.replaceWith(b);
        status("Der Clip konnte nicht geladen werden.", true);
      }, { once: true });
      root.querySelector("[data-video]").replaceChildren(v);
    };
  }
  return () => {
    const player = szenenVideo(sc);
    if (player) {
      root.querySelector("[data-video]").replaceChildren(player);
      player.querySelector(".video-platzhalter")?.click();
    } else status("Der Videoplayer ist gerade nicht verfügbar.", true);
  };
}
async function ausfuehren(task, button) {
  if (busy) return;
  busy = true;
  const g = generation;
  if (button) button.disabled = true;
  try { const fertig = await task(); if (g === generation) fertig?.(); }
  catch (e) {
    if (g !== generation) return;
    if (e.grund === "zugang" || e.grund === "warte") { stand = null; code = ""; archivRunde = undefined; render(); }
    if (e.grund === "runde") { archivRunde = undefined; }
    status(e.message, true);
  } finally {
    if (g === generation) { busy = false; if (button?.isConnected) button.disabled = false; }
  }
}
root.addEventListener("submit", e => {
  e.preventDefault();
  if (busy) return;
  const f = new FormData(e.target);
  if (e.target.id === "sc-code") { code = String(f.get("code")); ausfuehren(lade, e.submitter); }
  if (e.target.id === "sc-archiv") ausfuehren(() => lade(String(f.get("runde"))), e.submitter);

});
root.addEventListener("click", async e => {
  const b = e.target.closest("[data-action]");
  if (!b || busy) return;
  const action = b.dataset.action;
  if (action === "login") { await login.oeffne({ grund: "Melde dich für den vereinsinternen Szenencheck an.", gastErlaubt: false }); }
  if (action === "aktuell") ausfuehren(lade, b);
  if (action === "neueste") ausfuehren(() => lade("",false), b);
  if (action === "video") ausfuehren(video, b);
  if (action === "starten") starteSpiel();
  if (action === "weiter" || action === "zurueck") { position += action === "weiter" ? 1 : -1; render(); root.querySelector("h2").focus(); }
});
function archiveReset() { code=""; stand=null; archivRunde=undefined; position=0; }
anmeldung.abonniere(p => { generation++; spiel?.schliessen(); entwuerfe.clear(); person = p; pilot=altzugang; archiveReset(); generation++; busy=false; render(); if (p && !pilot) ausfuehren(lade); });
