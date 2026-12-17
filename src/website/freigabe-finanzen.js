import { euro } from "./freigabe-zugriff.js";

export const TOPF = Object.freeze({
  budget: "Persönliches Budget",
  verein: "Vereinsbestand",
  assistenz: "Sondertopf · Assistentenfahnen",
  anwaerter: "Anwärter · Erstausstattung / Lehrgang",
  sonder: "Sondertopf · Sonstiges",
});

export function sichererText(wert) {
  const zeichen = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(wert ?? "").replace(/[&<>"']/g, z => zeichen[z]);
}

export function kostenstelle(vorschlag, id, { verein = false, direkt = false, kategorie = null } = {}) {
  const fest = !verein && (vorschlag === "anwaerter" || (kategorie === "schiedsrichterfahnen" && vorschlag === "assistenz"));
  const optionen = Object.entries(TOPF).filter(([k]) => fest ? k === vorschlag : k !== "anwaerter" && (!verein || k !== "budget"));
  const topf = optionen.some(([k]) => k === vorschlag) ? vorschlag : optionen[0][0];
  return `<div class="fg-kosten">
    ${direkt ? "" : `<span class="fg-topf fg-topf-${topf}">Vorschlag: ${TOPF[topf]}</span>`}
    <label>${direkt ? "Belastung" : "Kostenstelle"} <select data-kosten-id="${sichererText(id)}"${fest ? " disabled" : ""}>
      ${optionen.map(([k, t]) => `<option value="${k}"${k === topf ? " selected" : ""}>${t}</option>`).join("")}
    </select></label>
  </div>`;
}

export function summenProTopf(zeilen = []) {
  const topf = new Map();
  for (const z of zeilen) {
    const alt = topf.get(z.topf) || { topf: z.topf, pruefung_cent: 0, offen_cent: 0, bezahlt_cent: 0 };
    for (const k of ["pruefung_cent", "offen_cent", "bezahlt_cent"]) alt[k] += Number(z[k]) || 0;
    topf.set(z.topf, alt);
  }
  return [...topf.values()];
}

const zeile = z => `<td>${euro(z.pruefung_cent)}</td><td>${euro(z.offen_cent)}</td><td>${euro(z.bezahlt_cent)}</td>`;
const saison = jahr => `${jahr}/${String(jahr + 1).slice(-2)}`;
export function finanzAnsicht(stand, offen, kontingente = {}) {
  if (!stand) return "";
  const jahre = Array.from({ length: 5 }, (_, i) => Number(stand.aktuell) - i);
  return `<details id="fgFinanzen" class="fg-abschnitt" ${offen ? "open" : ""}>
    <summary class="fg-bereich-summary"><h2>Beschaffungsfinanzen</h2><span>${saison(Number(stand.jahr))}</span></summary>
    <label class="fg-finanz-saison">Saison <select data-finanz-jahr>
      ${jahre.map(j => `<option value="${j}"${j === stand.jahr ? " selected" : ""}>${saison(j)}</option>`).join("")}
    </select></label>
    ${stand.gesamt ? "" : '<p class="fg-hinweis">Nur Vorgänge dieses Freigabe-Links.</p>'}
    ${stand.ohne_betrag ? `<p class="fg-warnung">${Number(stand.ohne_betrag)} Position(en) ohne Betrag fehlen in der Summe.</p>` : ""}
    <div class="fg-finanz-tabelle"><table>
      <thead><tr><th scope="col">Kostenstelle</th><th scope="col">In Prüfung</th><th scope="col">Freigegeben, offen</th><th scope="col">Bezahlt</th></tr></thead>
      <tbody>${summenProTopf(stand.positionen).map(z => `<tr><th scope="row">${TOPF[z.topf] || "Nicht zugeordnet"}</th>${zeile(z)}</tr>`).join("")}</tbody>
      <tfoot><tr><th scope="row">Gesamt</th>${zeile(stand)}</tr></tfoot>
    </table></div>
    ${stand.positionen?.length ? `<details><summary>Aufschlüsselung nach Person</summary>
      <div class="fg-finanz-tabelle"><table><thead><tr><th scope="col">Person / Topf</th><th scope="col">In Prüfung</th><th scope="col">Freigegeben, offen</th><th scope="col">Bezahlt</th></tr></thead>
        <tbody>${stand.positionen.map(z => `<tr><th scope="row">${sichererText(z.name)}<small>${TOPF[z.topf] || "Nicht zugeordnet"}</small></th>${zeile(z)}</tr>`).join("")}</tbody></table></div>
    </details>` : '<p class="fg-hinweis">Für diese Saison sind keine Vorgänge erfasst.</p>'}
    ${stand.jahr === stand.aktuell && Object.keys(kontingente).length ? `<details class="fg-finanz-kontingente"><summary>Persönliche Restkontingente</summary>
      <ul class="fg-mini-liste">${Object.values(kontingente).sort((a,b) => a.name.localeCompare(b.name, "de")).map(k => `<li class="fg-mini fg-gruppenkasse">
        <b>${sichererText(k.name)}</b><strong>${Number.isSafeInteger(k.rest_cent) ? euro(k.rest_cent) : k.status === "anwaerter" ? "Erstausstattung" : "–"}</strong>
      </li>`).join("")}</ul></details>` : ""}
  </details>`;
}

export function vereinsbedarfAnsicht(liste = []) {
  const offen = liste.filter(z => z.stand === "beantragt");
  if (!offen.length) return "";
  return `<section class="fg-abschnitt"><h2>Vereinsbedarf <span class="fg-anzahl">${offen.length}</span></h2>
    <div class="fg-liste">${offen.map(z => `<article class="fg-zeile" data-vereinsvorgang="${sichererText(z.id)}">
      <div class="fg-zeile-kopf"><b>${sichererText(z.artikel)} · ${Number(z.menge)} Stück</b><strong>${euro(z.vorgeschlagen_cent)}</strong></div>
      <p class="fg-anmerkung">${sichererText(z.notiz)}</p>
      ${kostenstelle(z.vorschlag, z.id, { verein: true })}
      <label class="fg-notiz">Notiz (bei Ablehnung Pflicht)<input data-vereinsnotiz maxlength="200"></label>
      <div class="fg-knoepfe"><button type="button" class="fg-ja" data-vereinsentscheidung="freigegeben">Vereinsbedarf freigeben</button>
      <button type="button" class="fg-nein" data-vereinsentscheidung="abgelehnt">Ablehnen</button></div>
    </article>`).join("")}</div></section>`;
}
