import { saisonJahr, saisonLabel } from "./vereins-saison.js";

export const PUNKTE_ARTEN = Object.freeze({rla: "Regellehrabend", hrt: "Hausregeltest", jhv: "Jahreshauptversammlung", u18: "U18-Schulung"});
export function aktuelleSaison(jetzt = new Date()) {
  return saisonLabel(saisonJahr(jetzt));
}
export function punkteStand(daten) {
  const termine = daten?.termine || [];
  const bestaetigt = termine.filter(t => t.gewertet === true);
  return {bestaetigt, anzahl:bestaetigt.length, regulaer:bestaetigt.filter(t => t.punkte_art !== "u18").length,
    bonus:bestaetigt.filter(t => t.punkte_art === "u18").length, ziel:daten?.ziel ?? 5, gelegenheiten:daten?.gelegenheiten ?? 8};
}
