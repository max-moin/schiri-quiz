// Beobachten · Live-Baustein.
// Eigenständig: bekommt Wurzel-Element, Beobachtung und Rückrufe. Kein Login,
// kein Speicher, kein Netz, keine IDs der Vereinsseite. Der Host speichert in
// beiAenderung() und meldet true/false (oder ein Promise darauf).
import { uhrLaeuftIn, naechstePhase, phasenName, abschnitt } from "../kern/spielformat.js";
import { starteAbschnitt, zeitpunkt, minute, uhrText, stelleUhr, leseZeiteingabe, istAngehalten, halteAn, laufWeiter } from "../kern/uhr.js";
import { amVideo } from "../kern/video.js";
import { erstelleMinikarte } from "./minikarte.js";
import { diktatMoeglich, starteDiktat } from "./diktat.js";
import { EINSCHAETZUNGEN, SPIELEREIGNISSE, profilFuer, rolle as rolleVon, szene as szeneVon, spielereignis } from "../kern/katalog.js";
import { wende, pruefe, sichtbar, istFrisch, alterText, TEXT_MAX } from "../kern/notizen.js";
import { chronologisch, kurzzeile, arbeitsstand, alsText, alsJson, spielTitel } from "../kern/belegliste.js";

const h = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const knopf = (aktion, inhalt, { wert = "", klasse = "", extra = "" } = {}) =>
  `<button type="button" class="${klasse}" data-bo-aktion="${aktion}" data-bo-wert="${h(wert)}" ${extra}>${inhalt}</button>`;

const GERUEST = `
  <header class="bo-kopf">
    <div class="bo-zeitblock"><span class="bo-uhr" data-bo="uhr"></span><span class="bo-phase" data-bo="phase"></span></div>
    <span class="bo-status" data-bo="status" role="status" aria-live="polite"></span>
    ${knopf("anhalten", "Anhalten", { klasse: "bo-kopfknopf", extra: 'data-bo="anhalten" hidden' })}
    ${knopf("menue", "Menü", { klasse: "bo-kopfknopf" })}
  </header>
  <div class="bo-rollen" data-bo="rollen" role="group" aria-label="Beobachtete Person"></div>
  <div class="bo-mitte" data-bo="mitte"></div>
  ${knopf("moment", "Moment merken", { klasse: "bo-moment" })}
  <nav class="bo-leiste" aria-label="Beobachtung">
    ${knopf("rueckgaengig", "Rückgängig", { klasse: "bo-leistenknopf" })}
    ${knopf("ereignisse", "Tor, Karte", { klasse: "bo-leistenknopf" })}
    ${knopf("liste", "Notizen", { klasse: "bo-leistenknopf", extra: 'data-bo="zahl"' })}
  </nav>`;

export function erstelleBeobachtung({
  wurzel,
  beobachtung,
  jetzt = () => Date.now(),
  neueId = () => globalThis.crypto.randomUUID(),
  beiAenderung = () => true,
  beiVerlassen = () => {},
  beiNachbereiten = null,
}) {
  let b = { aktiveRolle: beobachtung.rollen[0], phasenVerlauf: [], thema: "hell", ...beobachtung };
  let modus = "live";
  let aktiv = null; // { id, seitMs }
  let entwurf = null; // Textentwurf im Detailbereich
  let nurOffene = false;
  let wachSperre = null;
  let meldung = "";

  wurzel.classList.add("bo-live");
  wurzel.innerHTML = GERUEST;
  const teil = (name) => wurzel.querySelector(`[data-bo="${name}"]`);

  // ---------- Speichern und Status ----------
  function status(text, art = "") {
    const el = teil("status");
    el.textContent = text;
    el.dataset.art = art;
  }

  // op = der eben angewandte Vorgang; null bei Kopfdaten (Phase, Uhr, Anzeige).
  function speichern(op = null) {
    status("Sichert …");
    Promise.resolve()
      .then(() => beiAenderung(b, op))
      .then((ok) => status(ok === false ? "Nicht gespeichert" : "Gespeichert", ok === false ? "fehler" : "ok"))
      .catch(() => status("Nicht gespeichert", "fehler"));
  }

  function tue(op) {
    const fehler = pruefe(b.zustand, op);
    if (fehler) { status(fehler, "fehler"); return false; }
    b = { ...b, zustand: wende(b.zustand, op) };
    speichern(op);
    return true;
  }

  const ereignis = (id) => sichtbar(b.zustand).find((e) => e.id === id) || null;
  const jetztZeit = () => zeitpunkt(b.format, b.phase, b.anker, jetzt());
  const laeuft = () => uhrLaeuftIn(b.format, b.phase);
  const frisch = () => aktiv && istFrisch({ erfasstMs: aktiv.seitMs }, jetzt());

  // ---------- Erfassen ----------
  function textUebernehmen() {
    const e = aktiv && ereignis(aktiv.id);
    if (e && entwurf !== null && entwurf.trim() !== e.text) tue({ op: "text", opId: neueId(), id: e.id, text: entwurf.slice(0, TEXT_MAX) });
    entwurf = null;
  }

  function markieren(szene = null) {
    textUebernehmen();
    const id = neueId();
    const ok = tue({ op: "markieren", opId: neueId(), id, rolle: b.aktiveRolle, szene, zeit: jetztZeit(), jetztMs: jetzt() });
    if (ok) aktiv = { id, seitMs: jetzt() };
    meldung = "";
    modus = "live";
    zeichnen();
  }

  function bewerten(wert) {
    const e = aktiv && ereignis(aktiv.id);
    if (!e) { meldung = "Erst einen Moment merken"; zeichnen(); return; }
    if (!frisch()) { meldung = "Zum Bewerten erst die Zeile antippen"; zeichnen(); return; }
    tue({ op: "bewerten", opId: neueId(), id: e.id, wert: e.einschaetzung === wert ? null : wert });
    meldung = "";
    zeichnen();
  }

  // ---------- Phasen und Uhr ----------
  function phaseSetzen(ziel) {
    b = { ...b, phasenVerlauf: [...b.phasenVerlauf, { phase: b.phase, anker: b.anker }].slice(-10), phase: ziel, anker: uhrLaeuftIn(b.format, ziel) ? starteAbschnitt(ziel, jetzt()) : null };
    speichern();
    modus = ziel === "ende" ? "liste" : "live";
    wachHalten(b.wach && laeuft());
    zeichnen();
  }

  function phaseZurueck() {
    const vorher = b.phasenVerlauf.at(-1);
    if (!vorher) return;
    b = { ...b, phase: vorher.phase, anker: vorher.anker, phasenVerlauf: b.phasenVerlauf.slice(0, -1) };
    speichern();
    modus = "live";
    zeichnen();
  }

  const startText = (phase) => (phase === "ende" ? "Spiel beenden" : abschnitt(b.format, phase) ? `${phasenName(b.format, phase)} starten` : `${phasenName(b.format, b.phase)} beenden`);

  async function wachHalten(an) {
    try {
      if (an && !wachSperre && globalThis.navigator?.wakeLock) wachSperre = await globalThis.navigator.wakeLock.request("screen");
      if (!an && wachSperre) { await wachSperre.release(); wachSperre = null; }
    } catch { wachSperre = null; }
  }

  // ---------- Zeichnen ----------
  function zeichneKopf() {
    const zp = jetztZeit();
    wurzel.dataset.laeuft = laeuft() ? "ja" : "nein";
    wurzel.dataset.thema = b.thema;
    // Ohne laufende Uhr steht die Phase groß in der Mitte; der Kopf nennt nur das Spiel.
    teil("uhr").textContent = laeuft() ? uhrText(b.format, zp) : spielTitel(b.spiel);
    const steht = laeuft() && istAngehalten(b.anker);
    teil("phase").textContent = laeuft() ? `${minute(b.format, zp).text} · ${steht ? "angehalten" : phasenName(b.format, b.phase)}` : phasenName(b.format, b.phase);
    const halt = teil("anhalten");
    halt.hidden = !(amVideo(b.spiel) && laeuft() && b.anker);
    halt.textContent = steht ? "Weiter" : "Anhalten";
    wurzel.dataset.angehalten = steht ? "ja" : "nein";
    wurzel.dataset.video = halt.hidden ? "nein" : "ja";
    const stand = arbeitsstand(b.zustand);
    teil("zahl").textContent = stand.offen ? `Notizen ${stand.notizen} · ${stand.offen} offen` : `Notizen ${stand.notizen}`;
    const zeile = wurzel.querySelector('[data-bo="alter"]');
    const e = aktiv && ereignis(aktiv.id);
    if (zeile && e) zeile.textContent = alterText({ erfasstMs: e.erfasstMs }, jetzt());
    const aktivBlock = wurzel.querySelector(".bo-aktiv");
    if (aktivBlock) aktivBlock.dataset.frisch = frisch() ? "ja" : "nein";
  }

  function zeichneRollen() {
    const el = teil("rollen");
    el.hidden = b.rollen.length < 2 || modus !== "live";
    el.innerHTML = b.rollen.map((id) =>
      knopf("rolle", h(rolleVon(id).kurz), { wert: id, klasse: "bo-rolle", extra: `aria-pressed="${id === b.aktiveRolle}"` })).join("");
  }

  function aktivHtml() {
    const e = aktiv && ereignis(aktiv.id);
    if (!laeuft() && b.phase !== "es") {
      const ziel = naechstePhase(b.format, b.phase);
      const titel = b.phase === "ende" ? "Spiel beendet" : phasenName(b.format, b.phase);
      const offen = arbeitsstand(b.zustand).offen;
      const listenKnopf = ziel && offen ? knopf("liste", `${offen} offene Notizen ansehen`, { klasse: "bo-knopf-leise" }) : "";
      return `<section class="bo-phasenbalken"><strong>${h(titel)}</strong>${ziel ? knopf("phase", h(startText(ziel)), { wert: ziel, klasse: "bo-start" }) : knopf("liste", "Notizen ansehen", { klasse: "bo-start" })}${listenKnopf}</section>`;
    }
    const zeile = e
      ? `<span class="bo-zeilentext">${h(kurzzeile(b.format, e))}</span><span class="bo-alter" data-bo="alter">${h(alterText(e, jetzt()))}</span>`
      : `<span class="bo-zeilentext">Noch kein Moment gemerkt</span>`;
    const urteile = EINSCHAETZUNGEN.map((u) =>
      knopf("bewerten", `<span aria-hidden="true">${u.zeichen}</span> ${u.wort}`, { wert: u.id, klasse: `bo-urteil bo-urteil-${u.id}`, extra: `aria-pressed="${e?.einschaetzung === u.id}"` })).join("");
    return `<section class="bo-aktiv" data-frisch="${frisch() ? "ja" : "nein"}" aria-label="Aktuelle Notiz">
      <div class="bo-zeile">
        ${knopf("zeile", zeile, { klasse: "bo-zeilenknopf" })}
        ${e ? knopf("wichtig", "★ Wichtig", { klasse: "bo-klein", extra: `aria-pressed="${e.wichtig}"` }) + knopf("details", "Mehr", { klasse: "bo-klein" }) : ""}
      </div>
      <div class="bo-urteile">${urteile}</div>
      ${meldung ? `<p class="bo-meldung">${h(meldung)}</p>` : ""}
    </section>`;
  }

  function rasterHtml() {
    const profil = profilFuer(b.aktiveRolle);
    return `<div class="bo-raster">${profil.szenen.map((s) => knopf("szene", h(s.wort), { wert: s.id, klasse: "bo-szene" })).join("")}</div>`;
  }

  function chips(aktion, liste, gewaehlt, wortVon = (x) => x, idVon = (x) => x) {
    return `<div class="bo-chips">${liste.map((x) =>
      knopf(aktion, h(wortVon(x)), { wert: idVon(x), klasse: "bo-chip", extra: `aria-pressed="${gewaehlt.includes(idVon(x))}"` })).join("")}</div>`;
  }

  function detailsHtml() {
    const e = aktiv && ereignis(aktiv.id);
    if (!e) { modus = "live"; return aktivHtml() + rasterHtml(); }
    const profil = profilFuer(e.rolle);
    const s = szeneVon(e.rolle, e.szene);
    const text = entwurf ?? e.text;
    return `<section class="bo-blatt" aria-label="Notiz bearbeiten">
      <div class="bo-blattkopf"><h2>${h(kurzzeile(b.format, e))}</h2>${knopf("fertig", "Fertig", { klasse: "bo-fertig" })}</div>
      <h3>Einschätzung</h3>
      ${chips("bewerten-fest", EINSCHAETZUNGEN, [e.einschaetzung], (u) => u.wort, (u) => u.id)}
      <h3>Szene</h3>
      ${chips("szene-aendern", profil.szenen, [e.szene], (x) => x.wort, (x) => x.id)}
      ${s ? `<h3>Was genau</h3>${chips("detail", s.details, e.details)}` : ""}
      <h3>Bezieht sich auf</h3>
      ${chips("aspekt", profil.aspekte, e.aspekte, (x) => x.wort, (x) => x.id)}
      ${b.rollen.length > 1 ? `<h3>Person</h3>${chips("rolle-aendern", b.rollen, [e.rolle], (id) => rolleVon(id).kurz)}` : ""}
      <label class="bo-feld"><span>Notiz</span><textarea data-bo="text" rows="3" maxlength="${TEXT_MAX}">${h(text)}</textarea></label>
      <div class="bo-blattfuss">
        ${knopf("text", "Notiz speichern", { klasse: "bo-knopf" })}
        ${diktatMoeglich() ? knopf("diktat", diktatStopp ? "Diktat beenden" : "Diktieren", { klasse: "bo-knopf-leise", extra: 'data-bo="diktat"' }) : ""}
      </div>
      <details class="bo-ort"${e.ort ? " open" : ""}><summary>Ort auf dem Feld${e.ort ? " · gesetzt" : ""}</summary><div data-bo="minikarte"></div></details>
      <div class="bo-blattfuss">${knopf("loeschen", "Eintrag löschen", { klasse: "bo-knopf-leise" })}</div>
    </section>`;
  }

  // ---------- Minikarte und Diktat (B7) ----------
  let minikarte = null;
  let diktatStopp = null;
  function bausteineEinhaengen() {
    minikarte?.zerstoeren();
    minikarte = null;
    const platz = wurzel.querySelector('[data-bo="minikarte"]');
    const e = aktiv && ereignis(aktiv.id);
    if (!platz || !e) return;
    minikarte = erstelleMinikarte({ wurzel: platz, ort: e.ort, beiAenderung: (ort) => tue({ op: "ort", opId: neueId(), id: e.id, ort }) });
  }

  function diktieren() {
    if (diktatStopp) { diktatStopp(); return; }
    const e = aktiv && ereignis(aktiv.id);
    if (!e) return;
    status("Hört zu …");
    diktatStopp = starteDiktat({
      beiText: (text) => {
        const feld = wurzel.querySelector('[data-bo="text"]');
        const alt = (feld ? feld.value : entwurf ?? e.text).trim();
        entwurf = `${alt}${alt ? " " : ""}${text}`.slice(0, TEXT_MAX);
        if (feld) feld.value = entwurf;
      },
      beiEnde: (fehler) => {
        diktatStopp = null;
        status(fehler || "Diktat übernommen, bitte prüfen", fehler ? "fehler" : "ok");
        const k = wurzel.querySelector('[data-bo="diktat"]');
        if (k) k.textContent = "Diktieren";
      },
    });
    const k = wurzel.querySelector('[data-bo="diktat"]');
    if (k) k.textContent = "Diktat beenden";
  }

  function ereignisseHtml() {
    return `<section class="bo-blatt" aria-label="Spielereignis notieren">
      <div class="bo-blattkopf"><h2>Spielereignis</h2>${knopf("fertig", "Abbrechen", { klasse: "bo-fertig" })}</div>
      <div class="bo-ereignisse">${SPIELEREIGNISSE.map((x) => knopf("spielereignis", h(x.wort), { wert: x.id, klasse: "bo-szene" })).join("")}</div>
    </section>`;
  }

  function menueHtml() {
    const ziel = naechstePhase(b.format, b.phase);
    const vorher = b.phasenVerlauf.at(-1);
    return `<section class="bo-blatt" aria-label="Menü">
      <div class="bo-blattkopf"><h2>${h(phasenName(b.format, b.phase))}</h2>${knopf("fertig", "Fertig", { klasse: "bo-fertig" })}</div>
      <div class="bo-blattfuss">
        ${ziel ? knopf("phase", h(startText(ziel)), { wert: ziel, klasse: "bo-knopf" }) : ""}
        ${ziel && ziel !== "ende" && b.phase !== "vor" ? knopf("phase", "Spiel beenden", { wert: "ende", klasse: "bo-knopf-leise" }) : ""}
        ${vorher ? knopf("phase-zurueck", `Zurück zu: ${h(phasenName(b.format, vorher.phase))}`, { klasse: "bo-knopf-leise" }) : ""}
      </div>
      ${laeuft() ? `<h3>Uhr einstellen</h3>
      <form class="bo-uhrform" data-bo="uhrform">
        <label class="bo-feld"><span>Spielzeit, z. B. 27:18 oder 45+2</span><input data-bo="uhreingabe" inputmode="text" autocomplete="off" value="${h(uhrText(b.format, jetztZeit()))}" /></label>
        <button type="submit" class="bo-knopf-leise">Uhr stellen</button>
      </form>` : ""}
      ${meldung ? `<p class="bo-meldung">${h(meldung)}</p>` : ""}
      <h3>Anzeige</h3>
      <div class="bo-chips">
        ${knopf("thema", "Dunkel für Flutlicht", { klasse: "bo-chip", extra: `aria-pressed="${b.thema === "dunkel"}"` })}
        ${globalThis.navigator?.wakeLock ? knopf("wach", "Bildschirm anlassen", { klasse: "bo-chip", extra: `aria-pressed="${Boolean(b.wach)}"` }) : ""}
      </div>
      <div class="bo-blattfuss">${knopf("verlassen", "Zur Übersicht", { klasse: "bo-knopf-leise" })}</div>
    </section>`;
  }

  function listeHtml() {
    const alle = chronologisch(b.format, sichtbar(b.zustand));
    const liste = nurOffene ? alle.filter((e) => e.art === "notiz" && !e.einschaetzung) : alle;
    const stand = arbeitsstand(b.zustand);
    const zeilen = liste.map((e) => `<li>${e.art === "notiz"
      ? knopf("oeffnen", `<span>${h(kurzzeile(b.format, e))}</span>${e.text ? `<small>${h(e.text)}</small>` : ""}`, { wert: e.id, klasse: `bo-listeneintrag${e.einschaetzung ? "" : " bo-offen"}` })
      : `<span class="bo-listeneintrag bo-spielereignis">${h(kurzzeile(b.format, e))}</span>`}</li>`).join("");
    return `<section class="bo-blatt" aria-label="Notizen">
      <div class="bo-blattkopf"><h2>${h(spielTitel(b.spiel))}</h2>${knopf("fertig", b.phase === "ende" ? "Zurück" : "Fertig", { klasse: "bo-fertig" })}</div>
      <p class="bo-stand">${stand.notizen} Notizen: ${stand.stark} Stark, ${stand.lernpunkt} Lernpunkt, ${stand.unklar} Unklar, ${stand.offen} offen</p>
      <div class="bo-chips">${knopf("nur-offene", "Nur offene", { klasse: "bo-chip", extra: `aria-pressed="${nurOffene}"` })}</div>
      ${zeilen ? `<ol class="bo-liste">${zeilen}</ol>` : `<p class="bo-leer">Noch keine Einträge.</p>`}
      <div class="bo-blattfuss">
        ${nachbereitbar() ? knopf("nachbereiten", "Zur Nachbereitung", { klasse: "bo-knopf" }) : ""}
        ${knopf("teilen", "Als Text teilen", { klasse: nachbereitbar() ? "bo-knopf-leise" : "bo-knopf" })}
        ${knopf("datei", "Datei sichern", { klasse: "bo-knopf-leise" })}
      </div>
    </section>`;
  }

  const nachbereitbar = () => b.phase === "ende" && typeof beiNachbereiten === "function";

  function zeichnen() {
    const mitte = teil("mitte");
    const inhalt = { live: () => aktivHtml() + rasterHtml(), details: detailsHtml, ereignisse: ereignisseHtml, menue: menueHtml, liste: listeHtml }[modus]();
    diktatStopp?.();
    mitte.innerHTML = inhalt;
    wurzel.dataset.modus = modus;
    bausteineEinhaengen();
    zeichneRollen();
    zeichneKopf();
  }

  // ---------- Ausgabe ----------
  async function teilen() {
    const text = alsText(b);
    try {
      if (globalThis.navigator?.share) { await globalThis.navigator.share({ title: spielTitel(b.spiel), text }); return; }
      await globalThis.navigator.clipboard.writeText(text);
      status("Text kopiert", "ok");
    } catch (fehler) {
      if (fehler?.name !== "AbortError") status("Teilen nicht möglich", "fehler");
    }
  }

  function dateiSichern() {
    const doc = wurzel.ownerDocument;
    const url = URL.createObjectURL(new Blob([alsJson(b)], { type: "application/json" }));
    const a = Object.assign(doc.createElement("a"), { href: url, download: `beobachtung-${b.spiel?.datum || "spiel"}.json` });
    doc.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------- Bedienung ----------
  const AKTIONEN = {
    moment: () => markieren(null),
    szene: (wert) => markieren(wert),
    bewerten,
    zeile: () => { if (aktiv) aktiv = { ...aktiv, seitMs: jetzt() }; else { const letzte = sichtbar(b.zustand).filter((e) => e.art === "notiz").at(-1); if (letzte) aktiv = { id: letzte.id, seitMs: jetzt() }; } meldung = ""; zeichnen(); },
    wichtig: () => { const e = ereignis(aktiv?.id); if (e) tue({ op: "wichtig", opId: neueId(), id: e.id, wert: !e.wichtig }); zeichnen(); },
    details: () => { modus = "details"; entwurf = null; zeichnen(); },
    "bewerten-fest": (wert) => { const e = ereignis(aktiv?.id); if (e) tue({ op: "bewerten", opId: neueId(), id: e.id, wert: e.einschaetzung === wert ? null : wert }); zeichnen(); },
    "szene-aendern": (wert) => { const e = ereignis(aktiv?.id); if (e) tue({ op: "szene", opId: neueId(), id: e.id, szene: e.szene === wert ? null : wert }); zeichnen(); },
    detail: (wert) => { const e = ereignis(aktiv?.id); if (e) tue({ op: "detail", opId: neueId(), id: e.id, detail: wert, an: !e.details.includes(wert) }); zeichnen(); },
    aspekt: (wert) => { const e = ereignis(aktiv?.id); if (e) tue({ op: "aspekt", opId: neueId(), id: e.id, aspekt: wert, an: !e.aspekte.includes(wert) }); zeichnen(); },
    "rolle-aendern": (wert) => { const e = ereignis(aktiv?.id); if (e && e.rolle !== wert) tue({ op: "rolle", opId: neueId(), id: e.id, rolle: wert }); zeichnen(); },
    text: () => { textUebernehmen(); status("Notiz gespeichert", "ok"); zeichnen(); },
    loeschen: () => { const e = ereignis(aktiv?.id); if (e && tue({ op: "loeschen", opId: neueId(), id: e.id })) { aktiv = null; modus = "live"; status("Gelöscht. Rückgängig holt ihn zurück.", "ok"); } zeichnen(); },
    fertig: () => { textUebernehmen(); modus = b.phase === "ende" && modus === "details" ? "liste" : "live"; meldung = ""; zeichnen(); },
    rueckgaengig: () => {
      if (!b.zustand.verlauf.length) { status("Nichts zum Rückgängigmachen"); return; }
      tue({ op: "rueckgaengig", opId: neueId() });
      if (aktiv && !ereignis(aktiv.id)) aktiv = null;
      zeichnen();
    },
    ereignisse: () => { textUebernehmen(); modus = "ereignisse"; zeichnen(); },
    spielereignis: (wert) => {
      const zeit = jetztZeit();
      if (tue({ op: "spielereignis", opId: neueId(), id: neueId(), typ: wert, zeit, jetztMs: jetzt() })) status(`${spielereignis(wert).wort} · ${minute(b.format, zeit).text}`, "ok");
      modus = "live"; zeichnen();
    },
    liste: () => { textUebernehmen(); modus = "liste"; zeichnen(); },
    "nur-offene": () => { nurOffene = !nurOffene; zeichnen(); },
    oeffnen: (wert) => { aktiv = { id: wert, seitMs: jetzt() }; modus = "details"; entwurf = null; zeichnen(); },
    menue: () => { textUebernehmen(); meldung = ""; modus = modus === "menue" ? "live" : "menue"; zeichnen(); },
    phase: (wert) => phaseSetzen(wert),
    "phase-zurueck": phaseZurueck,
    rolle: (wert) => { b = { ...b, aktiveRolle: wert }; speichern(); zeichnen(); },
    thema: () => { b = { ...b, thema: b.thema === "dunkel" ? "hell" : "dunkel" }; speichern(); zeichnen(); },
    wach: () => { b = { ...b, wach: !b.wach }; wachHalten(b.wach); speichern(); zeichnen(); },
    teilen,
    datei: dateiSichern,
    verlassen: () => { textUebernehmen(); wachHalten(false); beiVerlassen(b); },
    anhalten: () => {
      b = { ...b, anker: istAngehalten(b.anker) ? laufWeiter(b.anker, jetzt()) : halteAn(b.anker, jetzt()) };
      speichern();
      zeichneKopf();
    },
    diktat: diktieren,
    nachbereiten: () => { textUebernehmen(); wachHalten(false); beiNachbereiten(b); },
  };

  function beiKlick(ereignisObjekt) {
    const k = ereignisObjekt.target.closest("[data-bo-aktion]");
    if (!k || !wurzel.contains(k)) return;
    AKTIONEN[k.dataset.boAktion]?.(k.dataset.boWert);
  }

  function beiEingabe(ereignisObjekt) {
    if (ereignisObjekt.target.matches('[data-bo="text"]')) entwurf = ereignisObjekt.target.value;
  }

  function beiAbsenden(ereignisObjekt) {
    if (!ereignisObjekt.target.matches('[data-bo="uhrform"]')) return;
    ereignisObjekt.preventDefault();
    const sek = leseZeiteingabe(teil("uhreingabe").value);
    try {
      if (sek === null) throw new RangeError("Bitte so eingeben: 27:18, 27 oder 45+2");
      b = { ...b, anker: stelleUhr(b.format, b.phase, sek, jetzt()) };
      speichern();
      meldung = "";
      modus = "live";
    } catch (fehler) {
      meldung = fehler.message;
    }
    zeichnen();
  }

  function beiSichtbarkeit() {
    if (wurzel.ownerDocument.visibilityState === "visible") { zeichneKopf(); if (b.wach && laeuft()) { wachSperre = null; wachHalten(true); } }
  }

  wurzel.addEventListener("click", beiKlick);
  wurzel.addEventListener("input", beiEingabe);
  wurzel.addEventListener("submit", beiAbsenden);
  wurzel.ownerDocument.addEventListener("visibilitychange", beiSichtbarkeit);
  const takt = setInterval(zeichneKopf, 1000);
  zeichnen();
  status("Bereit");

  return {
    beobachtung: () => b,
    // Der Host meldet hier z. B. den Stand des Server-Abgleichs.
    setzeStatus: status,
    zerstoeren() {
      clearInterval(takt);
      wachHalten(false);
      wurzel.removeEventListener("click", beiKlick);
      diktatStopp?.();
      minikarte?.zerstoeren();
      wurzel.removeEventListener("input", beiEingabe);
      wurzel.removeEventListener("submit", beiAbsenden);
      wurzel.ownerDocument.removeEventListener("visibilitychange", beiSichtbarkeit);
      wurzel.innerHTML = "";
      wurzel.classList.remove("bo-live");
    },
  };
}

