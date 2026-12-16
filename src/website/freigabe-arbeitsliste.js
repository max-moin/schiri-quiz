import { euro } from "./freigabe-zugriff.js";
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
