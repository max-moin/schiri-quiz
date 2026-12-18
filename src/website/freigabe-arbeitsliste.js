import { euro, datum } from "./freigabe-zugriff.js";
import { sichererText as esc } from "./freigabe-finanzen.js";

export function kontingentKarte(stand, { preis = null, topf = "budget" } = {}) {
  if (!stand) return "";
  const cent = stand.rest_cent;
  const erlaubt = Number.isSafeInteger(cent);
  const nachher = erlaubt && Number.isSafeInteger(preis) && topf === "budget" ? cent - preis : null;
  const warn = erlaubt && (cent <= 0 || (nachher !== null && nachher < 0));
  const rest = erlaubt ? euro(cent) : stand.status === "anwaerter" ? "Erstausstattung"
    : stand.status === "nicht_gestartet" ? "Nicht gestartet" : "Nicht verfügbar";
  return `<div class="fg-kontingent" data-ton="${erlaubt ? (warn ? "rot" : "gruen") : "neutral"}">
    <span>Kontingent</span><strong>${esc(rest)}</strong>
    ${nachher === null ? "" : `<small>${nachher < 0 ? `${esc(euro(-nachher))} fehlen` : `Danach ${esc(euro(nachher))}`}</small>`}
    ${erlaubt && topf !== "budget" && preis !== null ? "<small>Kein Abzug</small>" : ""}
  </div>`;
}

export function bildschirmRegister(register, { dauer = false, offen = 0, zahlungen = 0 } = {}) {
  const optionen = [["freigaben","Freigaben",offen],["zahlungen","Zahlungen",zahlungen],
    ...(dauer ? [["bestand","Bestand"]] : []),["verlauf","Verlauf"],["finanzen","Finanzen"]];
  return `<nav class="fg-arbeitsnav" aria-label="Arbeitsbereiche">${optionen.map(([key, text, count]) =>
    `<button type="button" data-fg-register="${key}" aria-controls="fg-register-${key}" aria-pressed="${register === key}">${text}
      ${Number.isInteger(count) ? `<span>${count}</span>` : ""}</button>`).join("")}</nav>`;
}

const REGEL_STAND = { freigegeben: "wird beschafft", bestellt: "bestellt", eingegangen: "eingegangen",
  uebergeben: "übergeben", abgeschlossen: "erledigt" };

// Vorgänge, die der Obmann nach Vereinsbeschluss ohne Vorstand freigibt:
// Anwärter-Erstausstattung (2 Trikots) und Assistentenfahnen. Nur zur Kenntnis.
export function vereinsregelAnsicht(liste = []) {
  if (!liste.length) return "";
  const summe = liste.reduce((s, z) => s + (Number(z.preis_cent) || 0), 0);
  return `<section class="fg-abschnitt fg-vereinsregel"><h2>Nach Vereinsregel genehmigt <span class="fg-anzahl">${liste.length}</span></h2>
    <p class="fg-hinweis">Anwärter-Erstausstattung und Assistentenfahnen sind vorab beschlossen. Der Obmann gibt sie direkt frei, du siehst sie hier zur Kenntnis. Diese Saison: ${esc(euro(summe) || "0,00 €")}.</p>
    <ul class="fg-mini-liste">${liste.map(z => `<li class="fg-mini" data-stand="freigegeben">
      <span class="fg-mini-punkt" aria-hidden="true"></span>
      <div><b>${esc(z.bezeichnung)} <span class="fg-person">· ${esc(z.person)}</span></b>
        <small>${datum(z.freigabe_am)} · ${esc(String(z.grund || "Vereinsregel").replace(/^Vereinsregel · /, ""))} · ${esc(REGEL_STAND[z.prozess_status] || "in Bearbeitung")}</small></div>
      <strong>${esc(euro(z.preis_cent) || "–")}</strong></li>`).join("")}</ul>
  </section>`;
}
