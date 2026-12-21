// Beobachten · Formular „Neue Beobachtung“.
// Ohne Klarnamen: Das Spiel wird über die Mannschaften beschrieben.
import { VORLAGEN, erstelleFormat } from "../kern/spielformat.js";
import { ROLLEN } from "../kern/katalog.js";
import { QUELLEN, pruefeLink, LINK_MAX } from "../kern/video.js";

const h = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const WETTBEWERBE = ["Punktspiel", "Pokal", "Freundschaftsspiel", "Turnier"];

export function erstelleAnlegen({ wurzel, heute, beiAnlegen }) {
  wurzel.classList.add("bo-anlegen");
  wurzel.innerHTML = `
    <form class="bo-formular" novalidate>
      <div class="bo-paar">
        <label class="bo-feld"><span>Heim</span><input name="heim" autocomplete="off" maxlength="60" required /></label>
        <label class="bo-feld"><span>Gast</span><input name="gast" autocomplete="off" maxlength="60" required /></label>
      </div>
      <div class="bo-paar">
        <label class="bo-feld"><span>Altersklasse</span>
          <select name="vorlage">${VORLAGEN.map((v) => `<option value="${v.id}">${h(v.name)}</option>`).join("")}<option value="eigen">Andere</option></select>
        </label>
        <label class="bo-feld"><span>Minuten pro Halbzeit</span><input name="halbzeit" type="number" inputmode="numeric" min="5" max="60" value="45" required /></label>
      </div>
      <div class="bo-paar">
        <label class="bo-feld"><span>Wettbewerb</span>
          <select name="wettbewerb">${WETTBEWERBE.map((w) => `<option>${w}</option>`).join("")}</select>
        </label>
        <label class="bo-feld"><span>Datum</span><input name="datum" type="date" value="${h(heute)}" required /></label>
      </div>
      <label class="bo-feld"><span>Wo beobachtest du?</span>
        <select name="quelle">${QUELLEN.map((q) => `<option value="${q.id}">${h(q.wort)}</option>`).join("")}</select>
      </label>
      <label class="bo-feld" data-bo="video" hidden><span>Link zum Video (optional)</span><input name="link" type="url" inputmode="url" autocomplete="off" maxlength="${LINK_MAX}" placeholder="https://" /></label>
      <fieldset class="bo-gruppe" data-bo="pokal" hidden>
        <legend>Bei Gleichstand</legend>
        <label class="bo-feld"><span>Verlängerung, Minuten je Hälfte (0 = keine)</span><input name="verlaengerung" type="number" inputmode="numeric" min="0" max="30" value="15" /></label>
        <label class="bo-haken"><input name="elfmeter" type="checkbox" checked /> Elfmeterschießen</label>
      </fieldset>
      <fieldset class="bo-gruppe">
        <legend>Wen beobachtest du?</legend>
        ${ROLLEN.map((r, i) => `<label class="bo-haken"><input name="rolle" type="checkbox" value="${r.id}" ${i === 0 ? "checked" : ""} /> ${h(r.wort)}</label>`).join("")}
      </fieldset>
      <p class="bo-meldung" data-bo="fehler" role="alert" hidden></p>
      <button type="submit" class="bo-knopf">Beobachtung anlegen</button>
    </form>`;

  const form = wurzel.querySelector("form");
  const feld = (name) => form.elements[name];

  form.addEventListener("change", (e) => {
    if (e.target.name === "vorlage") {
      const v = VORLAGEN.find((x) => x.id === e.target.value);
      if (v) feld("halbzeit").value = v.halbzeitMin;
    }
    if (e.target.name === "quelle") wurzel.querySelector('[data-bo="video"]').hidden = e.target.value === "platz";
    if (e.target.name === "wettbewerb") wurzel.querySelector('[data-bo="pokal"]').hidden = e.target.value !== "Pokal";
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const fehler = wurzel.querySelector('[data-bo="fehler"]');
    form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
    const fehlt = ["heim", "gast", "halbzeit", "datum"].find((n) => !String(feld(n).value).trim());
    const rollen = [...form.querySelectorAll('input[name="rolle"]:checked')].map((el) => el.value);
    try {
      if (fehlt) { feld(fehlt).setAttribute("aria-invalid", "true"); feld(fehlt).focus(); throw new Error("Bitte alle Felder ausfüllen"); }
      if (!rollen.length) throw new Error("Mindestens eine Person auswählen");
      const pokal = feld("wettbewerb").value === "Pokal";
      const format = erstelleFormat({
        halbzeitMin: Number(feld("halbzeit").value),
        verlaengerungMin: pokal ? Number(feld("verlaengerung").value || 0) : 0,
        elfmeter: pokal && feld("elfmeter").checked,
      });
      const vorlage = VORLAGEN.find((v) => v.id === feld("vorlage").value);
      const quelle = feld("quelle").value;
      const geprueft = quelle === "platz" ? { link: "" } : pruefeLink(feld("link").value);
      if (geprueft.fehler) { feld("link").setAttribute("aria-invalid", "true"); feld("link").focus(); throw new Error(geprueft.fehler); }
      fehler.hidden = true;
      beiAnlegen({
        spiel: {
          heim: feld("heim").value.trim(),
          gast: feld("gast").value.trim(),
          altersklasse: vorlage ? vorlage.name : "",
          wettbewerb: feld("wettbewerb").value,
          datum: feld("datum").value,
          quelle,
          ...(geprueft.link ? { videoLink: geprueft.link } : {}),
        },
        format,
        rollen,
      });
    } catch (fehlerObjekt) {
      fehler.textContent = fehlerObjekt.message;
      fehler.hidden = false;
    }
  });

  return { zerstoeren() { wurzel.innerHTML = ""; wurzel.classList.remove("bo-anlegen"); } };
}
