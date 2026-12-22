import { DATENBANK } from "../../verein.config.js";
import { starteSzenenSpiel, szenenVideo } from "./szenencheck-spiel.js";
import { bildschirmHinweis } from "./szenencheck-vollbild.js";
import { fortschrittsBalken, gespeicherteSzenen } from "./szenencheck-ablauf.js";
import { anteil, antwortText, auswertungsdaten } from "./szenencheck-auswertung.js";

const root = document.getElementById("szenencheck");
const anmeldung = globalThis.SchiriAnmeldung.erstelleAnmeldung(DATENBANK);
const login = globalThis.SchiriLoginDialog.erstelleLoginDialog({ anmeldung, maskierung: globalThis.SchiriQuizMaskedInputs });
const escape = x => String(x ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const datum = x => new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(x));
const fehler = { zugang: "Zugang nicht möglich. Prüfe deine Vereinsanmeldung.", backend: "Die Rundenverwaltung ist gerade nicht verfügbar.", warte: "Zu viele Versuche. Bitte warte 15 Minuten.", geschlossen: "Die Abstimmung ist beendet oder pausiert. Lade die Runde neu.", phase: "Die Rundenphase hat gewechselt. Lade die Runde neu; deine Stimme wurde nicht übernommen.", runde: "Diese Runde ist nicht mehr verfügbar.", clip: "Das Video ist gerade nicht verfügbar.", antwort: "Bitte vervollständige deine Antwort." };
const altzugang = new URL(globalThis.location?.href || "https://example.invalid/").searchParams.get("pilot") === "1";
let person, code = "", pilot = false, stand, archivRunde, position = 0, generation = 0, busy = false;
let phasenTimer;
let spiel = null;
let rueckblickDetail = false;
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
function szene() { return stand?.szenen?.[position]; }
function quellenlink(link) {
  try {
    const url = new URL(link);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}
function archiv() {
  const optionen = (stand.archiv || []).map(r => ({...r,label:r.titel}));
  optionen.push(...(stand.vorschauen || []).map(r => ({...r,label:`Testvorschau · ${r.titel}`})));
  return optionen.length ? `<form id="sc-archiv" class="sc-archiv"><label for="sc-runde">Runde auswählen</label><div><select id="sc-runde" name="runde"><option value="">Aktuelle Runde</option>
    ${optionen.map(r => `<option value="${escape(r.id)}"${r.id === archivRunde ? " selected" : ""}>${escape(r.label)}</option>`).join("")}</select><button>Öffnen</button></div></form>` : "";
}
function auswertungsKopf(label, titel, sub) {
  return `<header class="sc-rueckblick-kopf"><p class="sc-meta">${label}</p><h1 tabindex="-1">${escape(titel)}</h1>${sub ? `<p class="sc-rueckblick-sub">${sub}</p>` : ""}</header>`;
}
function rundenUebersicht(nachricht) {
  const daten = stand.szenen.map(s => auswertungsdaten(stand.recap?.[s.id]));
  const gesamt = daten.reduce((n, d) => n + d.gesamt, 0), mine = gespeicherteSzenen(stand);
  const frist = stand.auswertung_bis ? `Bis ${datum(stand.auswertung_bis)} Uhr` : "";
  const szenen = stand.szenen.map((s, i) => {
    const d = daten[i];
    const segmente = (d.gruppen[0]?.[1] || []).map(k => `<i data-farbe="${k.farbe}" style="flex:${k.n}"></i>`).join("");
    const mehrheit = d.gruppen[0]?.[1][0];
    const kurz = mehrheit ? `${escape(mehrheit.label)} · ${anteil(mehrheit.n,d.gesamt)} %` : "Keine Abgaben";
    return `<li><button type="button" class="sc-szene-karte" data-action="szene" data-position="${i}"><span class="sc-szene-nr">${String(i+1).padStart(2,"0")}</span>
      <span class="sc-szene-info"><strong>${escape(s.titel)}</strong><small>${kurz}</small><span class="sc-verteilung" aria-hidden="true">${segmente}</span></span>
      <span class="sc-szene-stimmen">${d.gesamt} <span>Abg.</span> <b aria-hidden="true">›</b></span></button></li>`;
  }).join("");
  return `<div class="sc-auswertungsseite">${auswertungsKopf("Auswertung · Rundenübersicht",stand.titel,frist)}
    <dl class="sc-rundenwerte"><div><dt>Szenen</dt><dd>${daten.length}</dd></div><div><dt>Abgaben gesamt</dt><dd>${gesamt}</dd></div><div><dt>Deine Abgaben</dt><dd>${mine} / ${daten.length}</dd></div></dl>
    <h2 class="sc-ergebnis-titel">Szenen</h2><ol class="sc-rundenliste">${szenen}</ol>
    <div class="sc-rueckblick-aktionen">${archiv()}<button type="button" class="sc-ruhig" data-action="aktuell">Aktualisieren</button>${pilot ? '<button data-action="neueste">Reguläre Vereinsrunde</button>' : ""}</div>${nachricht}</div>`;
}
function szenenAuswertung(sc, nachricht) {
  const eigene = stand.stimmen?.[sc.id];
  const daten = auswertungsdaten(stand.recap?.[sc.id], eigene);
  const quelle = quellenlink(sc.quelle);
  const einzel = stand.namen_anzeigen === true ? (stand.einzelantworten || []).filter(r => r.szene === sc.id) : [];
  const gruppen = daten.gruppen.map(([titel, kacheln]) =>
    `${titel ? `<h3>${titel}</h3>` : ""}<ul class="sc-ergebniskacheln">${kacheln.map(k => {
      const prozent = anteil(k.n,daten.gesamt);
      return `<li class="sc-ergebniskachel" data-farbe="${k.farbe}"><span class="sc-kachel-label"><i aria-hidden="true"></i>${escape(k.label)}</span>
        <strong>${prozent}<small> %</small></strong><span class="sc-kachel-anzahl">${k.n} von ${daten.gesamt}${k.eigen ? ' · <b class="sc-eigene-marke">Deine Wahl</b>' : ""}</span>
        <span class="sc-kachel-balken" aria-hidden="true"><i style="width:${prozent}%"></i></span></li>`;
    }).join("")}</ul>`).join("");
  return `<div class="sc-auswertungsseite"><button type="button" class="sc-ruhig" data-action="rundenuebersicht">‹ Rundenübersicht</button>
    ${auswertungsKopf(`Szene ${position+1} / ${stand.szenen.length}`,sc.titel,escape(stand.titel))}
    <div class="sc-detailraster"><div class="sc-detailclip">
      <div class="sc-video" data-video><button type="button" data-action="video">${sc.privat ? "▶ Clip ansehen" : "▶ YouTube-Clip laden"}</button></div>
      ${sc.privat ? "" : `<p class="sc-rueckblick-sub">${formatZeit(sc.start)}–${formatZeit(sc.ende)} · YouTube</p>`}
      ${sc.kontext || sc.feld || quelle ? `<details class="sc-rueckblick-detail"><summary>Einordnung</summary>${sc.kontext ? `<p>${escape(sc.kontext)}</p>` : ""}${sc.feld ? `<p>${escape(sc.feld)}</p>` : ""}${quelle ? `<p><a href="${escape(quelle)}" target="_blank" rel="noopener noreferrer">Quelle ↗</a></p>` : ""}</details>` : ""}
    </div><section class="sc-ergebnis"><header><h2 class="sc-ergebnis-titel">Abstimmung</h2><span>${daten.gesamt} ${daten.gesamt === 1 ? "Abgabe" : "Abgaben"}</span></header>
      ${gruppen || '<p class="sc-rueckblick-sub">Keine Abgaben.</p>'}
      <p class="sc-eigene-antwort"><span>Deine Antwort</span><strong>${escape(antwortText(eigene))}</strong></p>
      ${einzel.length ? `<details class="sc-rueckblick-detail"><summary>Namen · eigener Verein</summary><ul>${einzel.map(row => `<li><strong>${escape(row.name)}</strong><span>${escape(antwortText({...row.antwort,text:undefined}))}</span></li>`).join("")}</ul></details>` : ""}
    </section></div>
    <nav class="sc-zeile sc-szenenschritte" aria-label="Szenen wechseln"><button type="button" data-action="zurueck"${position===0?" disabled":""}>‹ Vorherige</button><button type="button" data-action="weiter"${position>=stand.szenen.length-1?" disabled":""}>Nächste ›</button></nav>${nachricht}</div>`;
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
  } else if (!sc || (!offen && stand.phase !== "recap")) {
    const info = { geplant:()=>`Die nächste Runde startet am ${datum(stand.beginn)} Uhr.`,
      pausiert:()=>"Diese Runde pausiert. Bis zur Fortsetzung sind Clips und Abstimmung nicht verfügbar.",
      beendet:()=>"Das Auswertungsfenster dieser Runde ist beendet.",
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
      <p>Ohne Punkte. Gruppenvergleich im Rückblick. Freitext bleibt für andere Schiedsrichter verborgen.</p>${bildschirmHinweis()}</details>
      ${stand.namen_anzeigen ? '<p class="sc-meta">Im Rückblick erscheinen deine Entscheidungen mit Namen für Schiris deines Vereins. Freitext bleibt privat gegenüber anderen Schiris.</p>' : ""}${nachricht}${archiv()}`;
  } else {
    root.innerHTML = rueckblickDetail ? szenenAuswertung(sc, nachricht) : rundenUebersicht(nachricht);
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
    if (!alt && data.phase === "recap" && Date.parse(data.auswertung_bis) <= Date.now()) {
      data = {phase:"beendet", archiv:(data.archiv || []).filter(r => r.id !== data.id), vorschauen:data.vorschauen};
    }
    if (data.id !== stand?.id || data.phase !== stand?.phase) { position = 0; rueckblickDetail = false; entwuerfe.clear(); }
    pilot = alt;
    stand = data.phase === "pilot" ? { phase:"leer" } : data;
    archivRunde = runde; render(); planePhasenwechsel();
  };
}
function planePhasenwechsel() {
  clearTimeout(phasenTimer);
  if (!stand || pilot) return;
  const grenze = {geplant:stand.beginn, offen:stand.schluss, pausiert:stand.schluss,
    geschlossen:stand.aufloesung, recap:stand.auswertung_bis}[stand.phase];
  const rest = Date.parse(grenze) - Date.now();
  if (!Number.isFinite(rest) || rest < 0 || rest > 2147483000) return;
  const basis = stand;
  const aktualisieren = () => {
    if (stand !== basis) return;
    if (basis.phase === "recap") {
      stand = {phase:"beendet", archiv:(basis.archiv || []).filter(r => r.id !== basis.id), vorschauen:basis.vorschauen};
      rueckblickDetail = false;
      render();
    }
    if (busy && basis.phase !== "recap") { phasenTimer = setTimeout(aktualisieren, 250); return; }
    // Ein laufendes Antwortfenster erst beim nächsten Laden umzeichnen.
    // Der Server lehnt verspätete Stimmen unabhängig davon ab.
    if (!spiel) void ausfuehren(lade);
  };
  phasenTimer = setTimeout(aktualisieren, rest + 100);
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
      root.querySelector("[data-video]")?.replaceChildren(v);
    };
  }
  return () => {
    const player = szenenVideo(sc);
    if (player) {
      root.querySelector("[data-video]")?.replaceChildren(player);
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
  if (stand?.phase !== "recap") return;
  if (action === "rundenuebersicht") {
    rueckblickDetail = false; render(); root.querySelector(`[data-position="${position}"]`)?.focus();
  }
  if (action === "szene" || action === "weiter" || action === "zurueck") {
    const ziel = action === "szene" ? Number(b.dataset.position) : position + (action === "weiter" ? 1 : -1);
    if (!Number.isInteger(ziel) || !stand.szenen[ziel]) return;
    position = ziel; rueckblickDetail = true; render(); root.querySelector("h1")?.focus();
  }
});
function archiveReset() { clearTimeout(phasenTimer); code=""; stand=null; archivRunde=undefined; position=0; rueckblickDetail=false; }
anmeldung.abonniere(p => { generation++; spiel?.schliessen(); entwuerfe.clear(); person = p; pilot=altzugang; archiveReset(); generation++; busy=false; render(); if (p && !pilot) ausfuehren(lade); });
