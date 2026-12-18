import { saisonLabel } from "../features/vereins-saison.js";

const euro = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const geld = (cent) => euro.format(cent / 100);
const offen = "Persönlicher Restbetrag noch nicht abrufbar";

export function budgetSaldo(daten) {
  if (!daten?.aktiviert) return offen;
  if (daten.berechtigt && Number.isSafeInteger(daten.rest_cent)) return `${geld(daten.rest_cent)} verfügbar · Saison ${saisonLabel(daten.jahr)}`;
  if (Number.isSafeInteger(daten.nutzbar_ab) && daten.nutzbar_ab > daten.jahr) {
    return `Erstausstattung in dieser Saison · Budget ab ${saisonLabel(daten.nutzbar_ab)}`;
  }
  return offen;
}

// Ein Satz, warum die Zahl stimmt (Schiri) bzw. was für Anwärter gilt.
export function budgetErklaerung(daten) {
  if (!daten?.aktiviert || !Number.isSafeInteger(daten.jahr)) return "";
  if (daten.berechtigt) {
    const pruefen = (daten.buchungen || []).filter(b => b.status === "pruefen")
      .reduce((s, b) => s + (Number(b.betrag) || 0), 0);
    return `Gerechnet ab Beginn der Saison ${saisonLabel(daten.jahr)}: Alles, was du in dieser Saison über dein Budget bekommen hast, ist schon abgezogen. Jede Buchung steht unter „Buchungen und Saisons“.${
      pruefen > 0 ? ` Ein Kauf über ${geld(pruefen)} passt nicht mehr ganz hinein und wird noch vom Obmann geklärt.` : ""}`;
  }
  if (Number.isSafeInteger(daten.nutzbar_ab) && daten.nutzbar_ab > daten.jahr) {
    return `Als Anwärter bekommst du in deiner ersten Saison zwei Trikots vom Verein, ohne Abzug. Weitere Ausrüstung gibt es in dieser Saison nicht. Ab Saison ${saisonLabel(daten.nutzbar_ab)} hast du dann 100 € pro Saison.`;
  }
  return "";
}

export function richteBudgetkarteEin({ anmeldung, karte, vereinsnamen, lade, saldo, verlauf, knopf, erklaerung, regeln }) {
  if (!karte) return;
  let version = 0;
  const zuklappen = () => {
    if (knopf) knopf.setAttribute("aria-expanded", "false");
    if (verlauf) verlauf.hidden = true;
  };
  if (knopf) knopf.addEventListener("click", () => {
    if (!verlauf.hidden) return zuklappen();
    knopf.setAttribute("aria-expanded", "true");
    verlauf.hidden = false;
  });
  return anmeldung.abonniere(async (sitzung) => {
    const abfrage = ++version;
    karte.hidden = true;
    if (saldo) saldo.textContent = offen;
    if (erklaerung) { erklaerung.textContent = ""; erklaerung.hidden = true; }
    if (regeln) regeln.hidden = false;
    if (knopf) knopf.hidden = true;
    verlauf?.replaceChildren();
    zuklappen();
    if (!sitzung?.id || !sitzung.pin || !sitzung.kennung) return;

    try {
      const ergebnis = lade ? await lade(sitzung) : { error: true };
      if (abfrage !== version) return;
      if (!ergebnis.error) {
        if (!ergebnis.data || !Number.isSafeInteger(ergebnis.data.jahr)) return;
        const daten = ergebnis.data;
        saldo.textContent = budgetSaldo(daten);
        if (erklaerung) {
          erklaerung.textContent = budgetErklaerung(daten);
          erklaerung.hidden = !erklaerung.textContent;
        }
        if (regeln) regeln.hidden = !daten.berechtigt && daten.nutzbar_ab > daten.jahr;
        karte.hidden = false;
        if (daten.berechtigt) zeigeVerlauf(daten, knopf, verlauf);
        return;
      }
      // Vor dem Einspielen der Migration bleiben die Vereinsregeln sichtbar.
      const verein = await anmeldung.pruefeKennung(sitzung.kennung);
      if (abfrage === version && verein?.vereinName && vereinsnamen.includes(verein.vereinName)) {
        karte.hidden = false;
      }
    } catch {
      // Das Laden der Anfragen und des Bestands bleibt unabhängig davon.
    }
  });
}

function zeigeVerlauf(daten, knopf, bereich) {
  const zeile = (typ, text) => {
    const e = bereich.ownerDocument.createElement(typ);
    e.textContent = text;
    return e;
  };
  const jahre = zeile("ul", "");
  for (const { jahr, cent } of (daten.saisons || [])) {
    jahre.append(zeile("li", `Saison ${saisonLabel(jahr)}: ${geld(cent)} Rest · nutzbar bis Saison ${saisonLabel(jahr + 4)}`));
  }
  const buchungen = zeile("ul", "");
  for (const b of (daten.buchungen || [])) {
    const datum = new Intl.DateTimeFormat("de-DE",{ dateStyle: "medium", timeZone: "Europe/Berlin" }).format(new Date(b.zeit));
    buchungen.append(zeile("li", `${datum} · ${b.notiz} · ${b.status === "pruefen" ? "noch nicht abgebucht" : geld(-b.betrag)}`));
  }
  bereich.append(zeile("h4", "Guthaben je Saison"), jahre, zeile("h4", "Letzte Buchungen"),
    buchungen.childElementCount ? buchungen : zeile("p", "Noch keine Buchungen."));
  knopf.hidden = false;
}
