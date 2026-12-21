// Beobachten · Nachbereitung nach dem Spiel (B5).
// Notizen nach Bereich, Auswahl zum Teilen mit dem Obmann, Druck/PDF und
// eine kurze Rückmeldung zum Werkzeug. Alles Seitenspezifische kommt über
// Rückrufe herein: beiTeilen(ereignisse) -> { ok, geteilt?, fehler? },
// beiRueckmeldung(r) -> boolean, beiSpiel(spiel) -> boolean (Video-Angaben),
// beiDrucken(), beiZurueck().
import { arbeitsstand, kurzzeile, nachBereich, spielTitel } from "../kern/belegliste.js";
import { aspekt } from "../kern/katalog.js";
import { amVideo, anpfiffAbschnitte, leseVideozeit, pruefeLink, sprungLink, videoSekunde, videozeitText, LINK_MAX } from "../kern/video.js";
import { BEDIENUNG, RUECKMELDUNG_TEXT_MAX, pruefeRueckmeldung, teilFassung, teilenVeraltet, vorauswahl } from "../kern/nachbesprechung.js";

const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const zeitpunkt = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function erstelleNachbereitung({ wurzel, beobachtung, beiTeilen, beiRueckmeldung, beiSpiel = async () => false, beiDrucken, beiZurueck }) {
  const b = beobachtung;
  const gewaehlt = new Set(b.geteilt?.ids?.length ? b.geteilt.ids : vorauswahl(b.zustand));
  let beschaeftigt = false;
  const aus = new AbortController();
  const nur = { signal: aus.signal };

  function zusatz(e) {
    const teile = [...(e.details || []), ...(e.aspekte || []).map((a) => aspekt(e.rolle, a)?.wort).filter(Boolean)];
    return [teile.join(", "), e.ort ? "Ort auf der Karte" : "", e.text ? `„${e.text}“` : ""].filter(Boolean).join(" · ");
  }

  function videoStelle(e) {
    const sek = videoSekunde(b.spiel, e.zeit);
    if (sek === null) return "";
    const link = sprungLink(b.spiel.videoLink, sek);
    const text = `Video ${videozeitText(sek)}`;
    return link && link !== b.spiel.videoLink
      ? ` <a class="bo-video" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${text}</a>`
      : ` <span class="bo-video">${text}</span>`;
  }

  function videoHtml() {
    if (!amVideo(b.spiel)) return "";
    const anpfiff = b.spiel.anpfiff || {};
    return `<form class="b-karte bo-formular bo-nur-bildschirm" data-bn="video">
      <h3>Videostellen</h3>
      <p>Trag die Videozeit beim Anpfiff jeder Halbzeit ein, dann steht an jeder Notiz die passende Stelle im Video.</p>
      <label class="bo-feld">Link zum Video<input name="link" type="url" inputmode="url" maxlength="${LINK_MAX}" value="${esc(b.spiel.videoLink || "")}" placeholder="https://"></label>
      <div class="bo-paar">${anpfiffAbschnitte(b.format).map((a) => `<label class="bo-feld">Anpfiff ${esc(a.name || a.id)}<input name="anpfiff-${a.id}" inputmode="numeric" placeholder="z. B. 12:30" value="${Number.isFinite(anpfiff[a.id]) ? videozeitText(anpfiff[a.id]) : ""}"></label>`).join("")}</div>
      <div class="b-knopfreihe"><button type="submit" class="b-knopf-neben">Videostellen speichern</button>
        ${b.spiel.videoLink ? `<a href="${esc(b.spiel.videoLink)}" target="_blank" rel="noopener noreferrer">Video öffnen</a>` : ""}
        <span class="bo-stand" role="status" data-bn="videostatus"></span></div>
    </form>`;
  }

  function teilStatus() {
    if (!b.geteilt) return "Noch nicht geteilt. Nur du siehst deine Notizen.";
    const notizIds = new Set(b.zustand.ereignisse.filter((e) => e.art === "notiz").map((e) => e.id));
    const n = (b.geteilt.ids || []).filter((id) => notizIds.has(id)).length;
    const text = `Geteilt am ${zeitpunkt.format(new Date(b.geteilt.am))} · ${n} ${n === 1 ? "Notiz" : "Notizen"}.`;
    return teilenVeraltet(b) ? `${text} Seit dem Teilen geändert, bitte erneut teilen.` : text;
  }

  function zeichne() {
    const stand = arbeitsstand(b.zustand);
    const gruppen = nachBereich(b.format, b.zustand);
    const r = b.rueckmeldung || {};
    wurzel.innerHTML = `
      <div class="bo-nur-bildschirm"><button type="button" class="b-knopf-leise" data-bn="zurueck">Zur Übersicht</button></div>
      <header class="bo-nach-kopf">
        <h2>Nachbereitung</h2>
        <p><strong>${esc(spielTitel(b.spiel))}</strong>${b.spiel?.datum ? ` · ${esc(b.spiel.datum.split("-").reverse().join("."))}` : ""}</p>
        <p class="bo-stand">${stand.notizen} Notizen · ${stand.stark} Stark · ${stand.lernpunkt} Lernpunkt · ${stand.unklar} Unklar · ${stand.offen} offen</p>
        <p class="bo-nur-druck">Persönliche Notizen, keine Bewertung und keine vollständige Spielerfassung.</p>
      </header>
      ${gruppen.length ? gruppen.map((g) => `
        <section class="bo-nach-bereich">
          <h3>${esc(g.wort)}</h3>
          <ul class="bo-nach-liste">${g.ereignisse.map((e) => `
            <li><label class="bo-nach-notiz${e.einschaetzung ? "" : " bo-offen"}">
              <input type="checkbox" data-bn-id="${esc(e.id)}"${gewaehlt.has(e.id) ? " checked" : ""}>
              <span><strong>${esc(kurzzeile(b.format, e))}</strong>${zusatz(e) || videoStelle(e) ? `<small>${esc(zusatz(e))}${zusatz(e) && videoStelle(e) ? " ·" : ""}${videoStelle(e)}</small>` : ""}</span>
            </label></li>`).join("")}
          </ul>
        </section>`).join("") : `<p class="bo-leer">Noch keine Notizen.</p>`}

      ${videoHtml()}

      <section class="b-karte bo-teilen bo-nur-bildschirm">
        <h3>Mit dem Obmann teilen</h3>
        <p>Angekreuzte Notizen sieht der Obmann für eure Nachbesprechung, dazu Tore und Karten als Zeitanker. Alles andere bleibt privat.</p>
        <p class="bo-stand" role="status" data-bn="teilstatus">${esc(teilStatus())}</p>
        <div class="b-knopfreihe">
          <button type="button" class="b-knopf" data-bn="teilen"${gewaehlt.size ? "" : " disabled"}>${teilenText()}</button>
          ${b.geteilt ? `<button type="button" class="b-knopf-leise" data-bn="zuruecknehmen">Teilen zurücknehmen</button>` : ""}
        </div>
      </section>

      <form class="b-karte bo-formular bo-nur-bildschirm" data-bn="rueckmeldung">
        <h3>Wie ging das Werkzeug im Spiel?</h3>
        <fieldset class="bo-gruppe"><legend>Bedienung</legend>
          ${BEDIENUNG.map((x) => `<label class="bo-haken"><input type="radio" name="bedienung" value="${x.id}"${r.bedienung === x.id ? " checked" : ""}> ${esc(x.wort)}</label>`).join("")}
        </fieldset>
        <label class="bo-feld">Was hat gefehlt oder gestört?
          <textarea name="text" rows="3" maxlength="${RUECKMELDUNG_TEXT_MAX}">${esc(r.text || "")}</textarea>
        </label>
        <div class="b-knopfreihe">
          <button type="submit" class="b-knopf-neben">Rückmeldung speichern</button>
          <span class="bo-stand" role="status" data-bn="rmstatus"></span>
        </div>
      </form>

      <div class="b-knopfreihe bo-nur-bildschirm"><button type="button" class="b-knopf-neben" data-bn="drucken">Drucken oder als PDF sichern</button></div>`;
  }

  function teilenText() {
    const n = gewaehlt.size;
    return n ? `${n} ${n === 1 ? "Notiz" : "Notizen"} teilen` : "Erst Notizen ankreuzen";
  }

  async function teilen(ids) {
    if (beschaeftigt) return;
    beschaeftigt = true;
    const status = wurzel.querySelector('[data-bn="teilstatus"]');
    status.textContent = ids.length ? "Teilt …" : "Nimmt zurück …";
    wurzel.querySelectorAll("[data-bn=teilen], [data-bn=zuruecknehmen]").forEach((k) => { k.disabled = true; });
    try {
      const antwort = await beiTeilen(teilFassung(b.zustand, ids));
      if (antwort?.ok) {
        b.geteilt = antwort.geteilt ?? null;
        zeichne();
      } else {
        status.textContent = antwort?.fehler || "Teilen hat nicht geklappt. Deine Auswahl bleibt.";
        wurzel.querySelectorAll("[data-bn=teilen], [data-bn=zuruecknehmen]").forEach((k) => { k.disabled = false; });
      }
    } finally { beschaeftigt = false; }
  }

  wurzel.addEventListener("change", (e) => {
    const id = e.target.dataset?.bnId;
    if (!id) return;
    if (e.target.checked) gewaehlt.add(id); else gewaehlt.delete(id);
    const knopf = wurzel.querySelector('[data-bn="teilen"]');
    knopf.textContent = teilenText();
    knopf.disabled = !gewaehlt.size;
  }, nur);

  wurzel.addEventListener("click", (e) => {
    const was = e.target.closest("button")?.dataset.bn;
    if (was === "zurueck") beiZurueck();
    else if (was === "drucken") beiDrucken();
    else if (was === "teilen") void teilen([...gewaehlt]);
    else if (was === "zuruecknehmen") void teilen([]);
  }, nur);

  wurzel.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    if (form.dataset.bn === "video") { await videoSpeichern(form); return; }
    const status = form.querySelector('[data-bn="rmstatus"]');
    const r = pruefeRueckmeldung({ bedienung: form.elements.bedienung.value, text: form.elements.text.value });
    status.textContent = "Speichert …";
    const ok = await beiRueckmeldung(r);
    if (ok) b.rueckmeldung = r;
    status.textContent = ok ? "Gespeichert" : "Nicht gespeichert, bitte noch einmal.";
  }, nur);

  async function videoSpeichern(form) {
    const status = form.querySelector('[data-bn="videostatus"]');
    form.querySelectorAll("[aria-invalid]").forEach((x) => x.removeAttribute("aria-invalid"));
    const link = pruefeLink(form.elements.link.value);
    if (link.fehler) { form.elements.link.setAttribute("aria-invalid", "true"); status.textContent = link.fehler; return; }
    const anpfiff = {};
    for (const a of anpfiffAbschnitte(b.format)) {
      const feld = form.elements[`anpfiff-${a.id}`];
      if (!feld.value.trim()) continue;
      const sek = leseVideozeit(feld.value);
      if (sek === null) { feld.setAttribute("aria-invalid", "true"); status.textContent = "Zeit bitte als 12:30 oder 1:02:30"; return; }
      anpfiff[a.id] = sek;
    }
    const spiel = { ...b.spiel, anpfiff };
    if (link.link) spiel.videoLink = link.link; else delete spiel.videoLink;
    status.textContent = "Speichert …";
    if (await beiSpiel(spiel)) { b.spiel = spiel; zeichne(); wurzel.querySelector('[data-bn="videostatus"]').textContent = "Gespeichert"; }
    else status.textContent = "Nicht gespeichert, bitte noch einmal.";
  }

  zeichne();
  return { zerstoeren: () => { aus.abort(); wurzel.replaceChildren(); } };
}
