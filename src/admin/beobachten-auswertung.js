// ============================================================
//  Obmann: Beobachten (Bauplan B5 und B6, 21.12.2026)
// ------------------------------------------------------------
//  1. Geteilte Beobachtungen: nur die Momentaufnahmen, die Schiris selbst
//     zum Teilen angekreuzt haben (obmann_beobachtungen_geteilt).
//  2. Nachbesprechungen: Entwurf aus geteilten Notizen, bearbeiten,
//     gezielt für eine Person freigeben, drucken.
//  3. Werkzeug im Spiel: nur Zählwerte der Bedienung und freiwillige
//     Rückmeldungen (obmann_beobachten_nutzung), keine privaten Notizen.
//  Passwort wie bei der Testphase (obmann-passwort.js).
// ============================================================
import { erstellePasswortSchloss } from "./obmann-passwort.js";
import { alsCsv } from "./testphase-auswertung.js";
import { chronologisch, kurzzeile, spielTitel } from "../beobachten/kern/belegliste.js";
import { vergleiche, gleichesSpiel } from "../beobachten/kern/vergleich.js";
import { quelle, sprungLink, videoSekunde, videozeitText } from "../beobachten/kern/video.js";
import { BEDIENUNG, INHALT_FELDER, entwurf, nutzungZusammenfassen, pruefeInhalt } from "../beobachten/kern/nachbesprechung.js";

const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const datum = (iso) => (iso ? iso.slice(0, 10).split("-").reverse().join(".") : "");
const zeitpunkt = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const prozent = (w) => (w == null ? "–" : `${w} %`);
const PHASE = { vor: "Nicht begonnen", ende: "Beendet" };

/** Videostelle einer Notiz, verlinkt nur bei Diensten mit Zeitparameter. */
function videoStelle(spiel, e) {
  const sek = videoSekunde(spiel, e.zeit);
  if (sek === null) return "";
  const link = sprungLink(spiel.videoLink, sek);
  return link && link !== spiel.videoLink
    ? ` · <a href="${esc(link)}" target="_blank" rel="noopener noreferrer">Video ${videozeitText(sek)}</a>`
    : ` · Video ${videozeitText(sek)}`;
}

/** Zählt die Einschätzungen einer geteilten Momentaufnahme. */
export function zaehleGeteilt(alle) {
  const ereignisse = alle.filter((e) => e.art !== "spiel");
  const n = (id) => ereignisse.filter((e) => e.einschaetzung === id).length;
  return { gesamt: ereignisse.length, stark: n("stark"), lernpunkt: n("lernpunkt"), unklar: n("unklar") };
}

/** Person für die Nachbesprechung nur vorschlagen, wenn der Name eindeutig ist. */
export function personVorschlag(personen, namen) {
  const eindeutig = [...new Set(namen)];
  if (eindeutig.length !== 1) return null;
  const treffer = personen.filter((p) => p.name === eindeutig[0]);
  return treffer.length === 1 ? treffer[0].id : null;
}

export function erstelleBeobachtenAuswertung({ wurzel, client }) {
  if (!wurzel) return;
  let geteilt = [], gespraeche = [], nutzung = [], personen = [], busy = false, version = 0;
  let bearbeitet = null; // { id|null, beobachtungen: [] }
  let vergleich = null; // [beobachtung_id, …], erste = Bezug
  let nurMehrere = false;

  wurzel.innerHTML = `<h2>Beobachten</h2>
  <p>Von Schiris geteilte Spielbeobachtungen, eure Nachbesprechungen und wie das Werkzeug im Spiel funktioniert.</p>
  <p data-bo-status role="status"></p>
  <form data-bo-login class="admin-panel"><label>Obmann-Passwort<input name="passwort" type="password" required autocomplete="off"></label><button class="knopf" type="submit">Beobachtungen laden</button></form>
  <div data-bo-inhalt hidden></div>
  <div class="druckblatt" data-bo-druck aria-hidden="true"></div>`;
  const $ = (s) => wurzel.querySelector(s), status = $("[data-bo-status]");
  const rpc = async (name, p) => { const r = await client.rpc(name, p); if (r.error) throw new Error(r.error.message); return r.data ?? []; };
  const laden = async (p) => {
    const [a, b, c, d] = await Promise.all([
      rpc("obmann_beobachtungen_geteilt", { p_passwort: p }),
      rpc("obmann_nachbesprechungen", { p_passwort: p }),
      rpc("obmann_beobachten_nutzung", { p_passwort: p }),
      rpc("obmann_beobachten_personen", { p_passwort: p }),
    ]);
    geteilt = a; gespraeche = b; nutzung = c; personen = d;
  };
  const schloss = erstellePasswortSchloss({ pruefe: laden });

  function geteiltHtml() {
    if (!geteilt.length) return "<p>Noch hat niemand Notizen geteilt.</p>";
    return `<table class="admin-tabelle"><thead><tr><th>Auswahl</th><th>Spiel</th><th>Person</th><th>Notizen</th></tr></thead><tbody>
      ${geteilt.map((g) => {
        const z = zaehleGeteilt(g.ereignisse);
        return `<tr><td><label class="admin-bo-wahl"><input type="checkbox" data-bo-wahl="${esc(g.beobachtung_id)}"> Auswählen</label></td>
          <td><strong>${esc(spielTitel(g.spiel))}</strong><br><small>${esc(datum(g.spiel?.datum))} · ${esc(quelle(g.spiel).wort)} · geteilt ${esc(zeitpunkt.format(new Date(g.geteilt_am)))}</small>
            <details class="admin-bo-notizen"><summary>Notizen ansehen</summary><ol>${chronologisch(g.format, g.ereignisse).map((e) =>
              `<li>${esc(kurzzeile(g.format, e))}${videoStelle(g.spiel, e)}${e.text ? `<br><small>„${esc(e.text)}“</small>` : ""}</li>`).join("")}</ol></details></td>
          <td>${esc(g.person)}</td>
          <td>${z.gesamt} geteilt<br><small>${z.stark} Stark · ${z.lernpunkt} Lernpunkt · ${z.unklar} Unklar</small></td></tr>`;
      }).join("")}</tbody></table>
      <div class="admin-aktionsleiste"><button class="knopf" type="button" data-bo-vergleich disabled>Nebeneinander vergleichen</button><button class="knopf" type="button" data-bo-entwurf disabled>Nachbesprechung aus Auswahl</button></div>`;
  }

  function gespraecheHtml() {
    if (!gespraeche.length) return "<p>Noch keine Nachbesprechung angelegt.</p>";
    return `<table class="admin-tabelle"><thead><tr><th>Titel</th><th>Für</th><th>Stand</th><th>Aktionen</th></tr></thead><tbody>
      ${gespraeche.map((n) => `<tr><td><strong>${esc(n.titel)}</strong><br><small>${esc(datum(n.datum))}</small></td>
        <td>${esc(n.ziel_name) || "<small>noch offen</small>"}</td>
        <td>${n.freigegeben_am ? `Freigegeben ${esc(zeitpunkt.format(new Date(n.freigegeben_am)))}` : "Entwurf, nur für dich"}<br><small>Fassung ${n.fassung}</small></td>
        <td><button class="knopf" type="button" data-bo-bearbeiten="${esc(n.id)}">Bearbeiten</button>
          <button class="knopf" type="button" data-bo-loeschen="${esc(n.id)}">Löschen</button></td></tr>`).join("")}</tbody></table>`;
  }

  function nutzungHtml() {
    const s = nutzungZusammenfassen(nutzung);
    if (!s.beobachtungen) return "<p>Noch keine Beobachtung online gesichert.</p>";
    return `<p>${s.beobachtungen} Beobachtungen von ${s.personen} ${s.personen === 1 ? "Person" : "Personen"}, davon ${s.beendet} bis zum Ende erfasst und ${s.geteilt} geteilt.
      Im Schnitt ${s.notizenSchnitt} Notizen; eingeordnet ${prozent(s.eingeordnet)}, mit Szene ${prozent(s.mitSzene)}, Zeit korrigiert ${prozent(s.zeitKorrigiert)}, Rückgängig ${prozent(s.rueckgaengig)} aller Bedienschritte.</p>
      <p>Beobachtet: ${Object.entries(s.quellen).map(([w, n]) => `${esc(w)} ${n}`).join(" · ")}</p>
      <p>Bedienung laut Rückmeldung: ${BEDIENUNG.map((b) => `${esc(b.wort)} ${s.bedienung[b.id]}`).join(" · ")}</p>
      <table class="admin-tabelle"><thead><tr><th>Person</th><th>Spiel</th><th>Notizen</th><th>Bedienschritte</th><th>Rückmeldung</th></tr></thead><tbody>
      ${nutzung.map((z) => {
        const schritte = Object.entries(z.vorgaenge || {}).sort((a, b) => b[1] - a[1]).map(([art, n]) => `${esc(art)} ${n}`).join(", ");
        const bed = BEDIENUNG.find((b) => b.id === z.rueckmeldung?.bedienung)?.wort;
        return `<tr><td>${esc(z.person)}</td><td>${esc(spielTitel(z.spiel))}<br><small>${esc(PHASE[z.phase] || "Läuft oder unterbrochen")}${z.geteilt ? " · geteilt" : ""}</small></td>
          <td>${z.notizen} Notizen<br><small>${z.bewertet} eingeordnet · ${z.mit_szene} mit Szene · ${z.spielereignisse} Spielereignisse</small></td>
          <td><small>${schritte || "keine"}</small></td>
          <td>${bed ? esc(bed) : "<small>keine</small>"}${z.rueckmeldung?.text ? `<br><small>„${esc(z.rueckmeldung.text)}“</small>` : ""}</td></tr>`;
      }).join("")}</tbody></table>`;
  }

  const ohneMinute = (format, e) => kurzzeile(format, e).split(" · ").slice(1).join(" · ");
  const versatzText = (p) => {
    if (p.bezug) return "Bezug für die Zeiten";
    if (!p.ausgerichtet) return "Nicht ausgerichtet: keine gemeinsamen Tore oder Karten, Zeiten wie notiert";
    const teile = Object.entries(p.je).map(([a, d]) => `${a === "h1" ? "1. HZ" : a === "h2" ? "2. HZ" : a} ${d >= 0 ? "+" : "−"}${Math.abs(d)} s`);
    return `Ausgerichtet über ${p.anker} ${p.anker === 1 ? "Tor oder Karte" : "Tore und Karten"} (${teile.join(", ")}; übrige Abschnitte wie notiert)`;
  };

  function vergleichHtml() {
    if (!vergleich) return "";
    const quellen = vergleich.map((id) => geteilt.find((g) => g.beobachtung_id === id)).filter(Boolean);
    const v = vergleiche(quellen.map((g) => ({ id: g.beobachtung_id, person: g.person, format: g.format, ereignisse: g.ereignisse })));
    const bezug = quellen[0];
    const momente = v.momente.filter((m) => !nurMehrere || m.mehrere);
    const zahl = v.momente.filter((m) => m.mehrere).length, streit = v.momente.filter((m) => m.unterschiedlich).length;
    return `<section class="admin-panel admin-tp-block" data-bo-vergleichsblock>
      <h3>Nebeneinander: ${esc(spielTitel(bezug.spiel))}</h3>
      ${gleichesSpiel(quellen.map((q) => q.spiel)) ? "" : "<p><strong>Achtung:</strong> Die Auswahl sieht nach verschiedenen Spielen aus (Datum oder Mannschaften weichen ab).</p>"}
      <ul>${v.personen.map((p) => `<li><strong>${esc(p.person)}</strong>: ${esc(versatzText(p))}</li>`).join("")}</ul>
      <p>${zahl} ${zahl === 1 ? "Moment" : "Momente"} von mehreren notiert, davon ${streit} unterschiedlich eingeschätzt.</p>
      <div class="admin-aktionsleiste"><button class="knopf" type="button" data-bo-nurmehrere aria-pressed="${nurMehrere}">${nurMehrere ? "Alle Momente zeigen" : "Nur gemeinsame Momente"}</button></div>
      <div class="admin-bo-vergleich"><table class="admin-tabelle"><thead><tr><th>Minute</th>${quellen.map((q) => `<th>${esc(q.person)}</th>`).join("")}</tr></thead><tbody>
      ${momente.map((m) => m.spiel.length && !Object.keys(m.je).length
        ? `<tr class="admin-bo-spielzeile"><td>${esc(m.minute)}</td><td colspan="${quellen.length}">${esc(m.spiel.map((e) => ohneMinute(bezug.format, e)).join(", "))}</td></tr>`
        : `<tr><td><strong>${esc(m.minute)}</strong>${m.unterschiedlich ? "<br><small>Unterschiedlich eingeschätzt</small>" : ""}${m.spiel.length ? `<br><small>${esc(m.spiel.map((e) => ohneMinute(bezug.format, e)).join(", "))}</small>` : ""}</td>
          ${quellen.map((q) => `<td>${(m.je[q.beobachtung_id] || []).map((e) => `${esc(ohneMinute(q.format, e))}${e.text ? `<br><small>„${esc(e.text)}“</small>` : ""}`).join("<hr>") || "<small>nichts notiert</small>"}</td>`).join("")}</tr>`).join("")}
      </tbody></table></div>
      <div class="admin-aktionsleiste">
        <button class="knopf" type="button" data-bo-entwurf-vergleich>Nachbesprechung aus diesem Vergleich</button>
        <button class="knopf" type="button" data-bo-vergleich-zu>Vergleich schließen</button>
      </div></section>`;
  }

  function editorHtml() {
    if (!bearbeitet) return "";
    const n = bearbeitet;
    return `<form class="admin-panel admin-tp-block admin-bo-editor" data-bo-editor>
      <h3>${n.id ? "Nachbesprechung bearbeiten" : "Neue Nachbesprechung"}</h3>
      <div class="admin-bo-kopf">
        <label class="admin-feld">Titel<input name="titel" required maxlength="160" value="${esc(n.titel)}"></label>
        <label class="admin-feld">Datum<input name="datum" type="date" value="${esc(n.datum || "")}"></label>
        <label class="admin-feld">Für<select name="ziel"><option value="">Noch offen</option>${personen.map((p) => `<option value="${esc(p.id)}"${p.id === n.ziel ? " selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>
      </div>
      ${INHALT_FELDER.map((f) => `<label class="admin-feld">${esc(f.wort)}<textarea name="${f.id}" rows="${f.id === "lernziel" ? 2 : 5}">${esc(n.inhalt?.[f.id] || "")}</textarea></label>`).join("")}
      <p data-bo-editor-status role="status">${n.freigegeben ? "Freigegeben: die Person sieht jede gespeicherte Änderung sofort." : "Entwurf: nur du siehst ihn."}</p>
      <div class="admin-aktionsleiste">
        <button class="knopf" type="submit">Speichern</button>
        <button class="knopf" type="button" data-bo-freigabe>${n.freigegeben ? "Freigabe zurücknehmen" : "Speichern und freigeben"}</button>
        <button class="knopf" type="button" data-bo-drucken>Drucken</button>
        <button class="knopf" type="button" data-bo-abbrechen>Schließen</button>
      </div></form>`;
  }

  function zeichne() {
    const r = $("[data-bo-inhalt]");
    r.hidden = false;
    r.innerHTML = `${editorHtml()}${vergleichHtml()}
    <section class="admin-panel admin-tp-block"><h3>Geteilte Beobachtungen</h3>${geteiltHtml()}</section>
    <section class="admin-panel admin-tp-block"><h3>Nachbesprechungen</h3>${gespraecheHtml()}</section>
    <section class="admin-panel admin-tp-block"><h3>Werkzeug im Spiel</h3>
      <p>Wie gut lässt sich das Werkzeug neben dem Spiel bedienen? Zählwerte der Bedienung, keine Inhalte privater Notizen und keine Bewertung der Beobachteten.</p>${nutzungHtml()}</section>
    <div class="admin-aktionsleiste">
      <button class="knopf" type="button" data-bo-laden>Stand aktualisieren</button>
      <button class="knopf" type="button" data-bo-csv${nutzung.length ? "" : " disabled"}>Werkzeug-Werte als CSV</button>
      <button class="knopf" type="button" data-bo-schliessen>Passwort und Daten vergessen</button>
    </div>`;
  }

  const ausgewaehlt = () => [...wurzel.querySelectorAll("[data-bo-wahl]:checked")].map((k) => k.dataset.boWahl);

  function neuAusAuswahl(ids = ausgewaehlt()) {
    const quellen = geteilt.filter((g) => ids.includes(g.beobachtung_id));
    if (!quellen.length) return;
    const erste = quellen[0];
    bearbeitet = {
      id: null, titel: `Nachbesprechung ${spielTitel(erste.spiel)}`.slice(0, 160), datum: erste.spiel?.datum || "",
      // Empfänger ist die beobachtete Person. Nur bei Selbstbeobachtung ist das die teilende Person.
      ziel: quellen.every((q) => quelle(q.spiel).id === "selbst") ? personVorschlag(personen, quellen.map((q) => q.person)) : null,
      beobachtungen: ids,
      inhalt: entwurf(quellen.map((q) => ({ format: q.format, ereignisse: q.ereignisse, person: q.person }))), freigegeben: false,
    };
    zeichne();
    $("[data-bo-editor]").scrollIntoView({ block: "start" });
  }

  function formularStand() {
    const f = $("[data-bo-editor]");
    const inhalt = Object.fromEntries(INHALT_FELDER.map((x) => [x.id, f.elements[x.id].value]));
    return { titel: f.elements.titel.value.trim(), datum: f.elements.datum.value || null, ziel: f.elements.ziel.value || null, inhalt };
  }

  async function speichern(freigabe) {
    if (busy) return;
    const stand = formularStand();
    const editorStatus = $("[data-bo-editor-status]");
    const geprueft = pruefeInhalt(stand.inhalt);
    if (!stand.titel) { editorStatus.textContent = "Bitte einen Titel eingeben."; return; }
    if (geprueft.fehler) { editorStatus.textContent = geprueft.fehler; return; }
    if (freigabe === true && !stand.ziel) { editorStatus.textContent = "Erst festlegen, für wen die Nachbesprechung ist."; return; }
    busy = true;
    editorStatus.textContent = "Speichert …";
    const n = version;
    try {
      const id = await rpc("obmann_nachbesprechung_speichern", {
        p_passwort: schloss.wert(), p_id: bearbeitet.id, p_titel: stand.titel, p_datum: stand.datum, p_ziel: stand.ziel,
        p_beobachtungen: bearbeitet.beobachtungen, p_inhalt: geprueft.inhalt,
      });
      bearbeitet.id = id; // schlägt die Freigabe fehl, legt erneutes Speichern kein Doppel an
      if (freigabe !== undefined) await rpc("obmann_nachbesprechung_freigeben", { p_passwort: schloss.wert(), p_id: id, p_freigeben: freigabe });
      if (n !== version) return;
      await laden(schloss.wert());
      const neu = gespraeche.find((g) => g.id === id);
      bearbeitet = neu ? ausGespraech(neu) : null;
      zeichne();
      $("[data-bo-editor-status]").textContent = freigabe === true ? "Gespeichert und freigegeben." : freigabe === false ? "Gespeichert, Freigabe zurückgenommen." : "Gespeichert";
    } catch (err) {
      if (n === version) editorStatus.textContent = `Nicht gespeichert: ${err.message}. Deine Eingaben bleiben stehen.`;
    } finally { busy = false; }
  }

  const ausGespraech = (g) => ({ id: g.id, titel: g.titel, datum: g.datum || "", ziel: g.ziel_schiedsrichter_id, beobachtungen: g.beobachtungen || [], inhalt: g.inhalt || {}, freigegeben: Boolean(g.freigegeben_am) });

  function drucken() {
    const stand = formularStand();
    const person = personen.find((p) => p.id === stand.ziel)?.name || "";
    const blatt = $("[data-bo-druck]");
    blatt.innerHTML = `<header class="dr-kopf"><div><h1>${esc(stand.titel)}</h1><p>${esc(person)}</p></div><p class="dr-datum">${esc(datum(stand.datum || ""))}</p></header>
      ${INHALT_FELDER.filter((f) => stand.inhalt[f.id].trim()).map((f) => `<h2>${esc(f.wort)}</h2><p class="admin-bo-mehrzeilig">${esc(stand.inhalt[f.id].trim())}</p>`).join("")}
      <p class="dr-fuss">Nachbesprechung auf Grundlage geteilter Beobachtungsnotizen. Keine Bewertung im Sinne eines Beobachtungsbogens.</p>`;
    addEventListener("afterprint", () => blatt.replaceChildren(), { once: true });
    print();
  }

  function herunterladen() {
    const zeilen = nutzung.map((z) => ({
      erstellt_am: z.erstellt_am, person: z.person, spiel: spielTitel(z.spiel), phase: z.phase, notizen: z.notizen, bewertet: z.bewertet,
      mit_szene: z.mit_szene, spielereignisse: z.spielereignisse, geteilt: z.geteilt ? "ja" : "nein",
      vorgaenge: Object.entries(z.vorgaenge || {}).map(([a, n]) => `${a}:${n}`).join(" "),
      bedienung: z.rueckmeldung?.bedienung || "", rueckmeldung: z.rueckmeldung?.text || "",
    }));
    const url = URL.createObjectURL(new Blob([alsCsv(zeilen, Object.keys(zeilen[0]))], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = "beobachten-werkzeug.csv";
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  $("[data-bo-login]").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    busy = true;
    const n = ++version, form = e.currentTarget;
    try {
      await schloss.oeffnen(form.elements.passwort.value);
      if (n !== version) return;
      form.reset(); form.hidden = true; zeichne();
      status.textContent = "Nur Daten deines Vereins.";
    } catch (err) { status.textContent = err.message; } finally { busy = false; }
  });

  wurzel.addEventListener("change", (e) => {
    if (!e.target.matches("[data-bo-wahl]")) return;
    const n = ausgewaehlt().length;
    if ($("[data-bo-entwurf]")) $("[data-bo-entwurf]").disabled = !n;
    if ($("[data-bo-vergleich]")) $("[data-bo-vergleich]").disabled = n < 2;
  });

  wurzel.addEventListener("submit", (e) => {
    if (!e.target.matches("[data-bo-editor]")) return;
    e.preventDefault();
    void speichern(undefined);
  });

  wurzel.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b || b.type === "submit") return;
    if (b.hasAttribute("data-bo-schliessen")) {
      version++; schloss.schliessen(); geteilt = []; gespraeche = []; nutzung = []; personen = []; bearbeitet = null; vergleich = null;
      $("[data-bo-inhalt]").replaceChildren(); $("[data-bo-inhalt]").hidden = true; $("[data-bo-login]").hidden = false;
      status.textContent = "Passwort und geladene Daten vergessen.";
      return;
    }
    if (b.hasAttribute("data-bo-entwurf")) return neuAusAuswahl();
    if (b.hasAttribute("data-bo-vergleich")) {
      const ids = ausgewaehlt();
      vergleich = geteilt.filter((g) => ids.includes(g.beobachtung_id)).map((g) => g.beobachtung_id);
      nurMehrere = false; zeichne(); $("[data-bo-vergleichsblock]").scrollIntoView({ block: "start" });
      return;
    }
    if (b.hasAttribute("data-bo-nurmehrere")) { nurMehrere = !nurMehrere; zeichne(); $("[data-bo-vergleichsblock]").scrollIntoView({ block: "start" }); return; }
    if (b.hasAttribute("data-bo-vergleich-zu")) { vergleich = null; zeichne(); return; }
    if (b.hasAttribute("data-bo-entwurf-vergleich")) return neuAusAuswahl(vergleich);
    if (b.hasAttribute("data-bo-abbrechen")) { bearbeitet = null; zeichne(); return; }
    if (b.hasAttribute("data-bo-drucken")) return drucken();
    if (b.hasAttribute("data-bo-csv")) return herunterladen();
    if (b.hasAttribute("data-bo-freigabe")) return speichern(!bearbeitet.freigegeben);
    if (b.dataset.boBearbeiten) {
      const g = gespraeche.find((x) => x.id === b.dataset.boBearbeiten);
      if (g) { bearbeitet = ausGespraech(g); zeichne(); $("[data-bo-editor]").scrollIntoView({ block: "start" }); }
      return;
    }
    if (b.dataset.boLoeschen) {
      const g = gespraeche.find((x) => x.id === b.dataset.boLoeschen);
      if (!g || !confirm(`„${g.titel}“ endgültig löschen?${g.freigegeben_am ? " Die Person sieht sie danach nicht mehr." : ""}`)) return;
      try {
        await rpc("obmann_nachbesprechung_loeschen", { p_passwort: schloss.wert(), p_id: g.id });
        if (bearbeitet?.id === g.id) bearbeitet = null;
        await laden(schloss.wert()); zeichne();
        status.textContent = "Nachbesprechung gelöscht.";
      } catch (err) { status.textContent = err.message; }
      return;
    }
    if (!b.matches("[data-bo-laden]") || busy) return;
    busy = true; b.disabled = true;
    const n = version;
    try {
      await laden(schloss.wert());
      if (n !== version) return;
      zeichne();
      status.textContent = "Aktueller Stand geladen.";
    } catch (err) { if (n === version) status.textContent = err.message; } finally { busy = false; b.disabled = false; }
  });
}
