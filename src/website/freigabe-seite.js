// ============================================================
//  freigabe.html - die Seite für den Vorstand
// ------------------------------------------------------------
//  Die Person, die hier landet, ist KEIN Schiedsrichter, kennt
//  die Seite nicht und entscheidet über Vereinsgeld. Sie braucht
//  zweierlei: schnell entscheiden können - und sehen, worüber
//  sie entscheidet.
//
//  Bei einem persönlichen Dauerzugang stammt der Name serverseitig
//  aus dem Zugang. Er kann im Browser weder vertauscht noch
//  überschrieben werden. Alte befristete Links behalten das bisherige
//  Namensfeld und speichern es weiterhin nicht im Browser.
//
//  Die Begründung ist kein Beiwerk. Max gibt sie an den
//  Schiedsrichter weiter - deshalb steht sie bei einer Ablehnung
//  als Pflichtfeld da und nicht als "(freiwillig)".
//
//  Zwei Dinge gelten fuer die Datenansicht:
//
//  1. Befristete Links zeigen nur ihren Stapel. Ein persoenlicher
//     Dauerzugang ist dagegen ein lebendes Vorstandspostfach und zeigt
//     alle bereits vom Obmann vorgelegten Anfragen des Vereins. Der
//     Betrag je Zeile bleibt immer der beim Vorlegen eingefrorene Wert.
//
//  2. "Freigegeben" heißt freigegebenes Budget, nicht ausgegebenes
//     Geld. Deshalb gibt es unten einen zweiten Abschnitt: Vorgänge,
//     die der Obmann ausdrücklich zur Zahlung beauftragt hat.
//     Der Vereinsverantwortliche bestätigt die Ausführung; der
//     Schiedsrichter bestätigt anschließend den Geldeingang.
//
//  Der Bestand ist nur im namentlichen Dauerzugang sichtbar, automatisch
//  nach Gegenstandsgruppen sortiert und ohne PINs, Kontaktdaten oder
//  fremde Vereinsdaten. Person und Kategorie sind getrennt filterbar.
// ============================================================
import { DATENBANK } from "../../verein.config.js";
import {
  erstelleFreigabeZugriff, euro, datum, stueckText,
  STAND_TEXT, summeMitLuecken, saisonKontext, gruppiereNachPerson,
} from "./freigabe-zugriff.js";
import {
  bestandsBezeichnung, bestandsFarbwert, bestandsgruppe, bestandsInhalt,
  bestandsKurztext, bestandsSymbol,
} from "./freigabe-bestand.js";
import { kostenstelle, finanzAnsicht, vereinsbedarfAnsicht, TOPF } from "./freigabe-finanzen.js";
import { kontingentKarte, bildschirmRegister, vereinsregelAnsicht } from "./freigabe-arbeitsliste.js";

const bereich = document.getElementById("freigabeBereich");
const zugriff = erstelleFreigabeZugriff({
  adresse: DATENBANK.adresse,
  oeffentlicherSchluessel: DATENBANK.oeffentlicherSchluessel,
});

const token = new URLSearchParams(location.search).get("code") || "";
let name = "";
let stand = null;
let zugangsinfo = null;
let bestandsstand = { personen: [] };
let bestandsfilter = "alle";
let bestandsPerson = "";
let bestandsfehler = "";
let zahlungenFehler = "";
let buendelZuordnung = new Map();
let kostenstellen = null;
let kostenFehler = false;
let finanzen = null;
let finanzJahr = null;
let vereinsbedarf = [];
let vereinsregel = [];
let register = "freigaben";
let kontext = { kontingente: {}, faelle: {}, zahlungsverlauf: [] };
let abrechnungen = { abrechnungen: [], gruppenkasse: [], gesperrte_ids: [], auslagen: [] };
let abrechnungenFehler = "";
const entwuerfe = new Map();

const sicher = (wert) => String(wert ?? "").replace(/[&<>"']/g,
  (z) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[z]));

function meldung(text, art = "info") {
  const kasten = document.getElementById("freigabeMeldung");
  kasten.textContent = text;
  kasten.dataset.art = art;
  kasten.hidden = !text;
}

function nameFehlt() {
  if (String(name).trim().length >= 2) return false;
  meldung("Bitte trage oben zuerst deinen Namen ein.", "fehler");
  document.getElementById("fgName")?.focus();
  return true;
}

function bestaetigeAuswahl({ art, zeilen, buendelId = null, entscheidung = null }) {
  if (nameFehlt()) return;
  if (art !== "zahlung" && entscheidung === "freigegeben" && kostenFehler) {
    meldung("Kostenstellen fehlen. Bitte die Seite neu laden.", "fehler"); return;
  }
  const dialog = document.getElementById("fgBestaetigung");
  const ziel = document.getElementById("fgDialogInhalt");
  const zahlung = art === "zahlung";
  const mehrere = zeilen.length > 1;
  const titel = zahlung ? "Überweisung bestätigen"
    : entscheidung === "freigegeben" ? "Ausrüstung freigeben" : "Ausrüstung ablehnen";
  const ausgang = summeMitLuecken(zeilen);
  ziel.innerHTML = `<h2 id="fgDialogTitel">${titel}</h2>
    ${zahlung || entscheidung === "abgelehnt" || mehrere ? `<p class="fg-dialog-hinweis">${zahlung
      ? "Nur bereits überwiesene Positionen bestätigen."
      : entscheidung === "abgelehnt" ? "Den Grund bekommt der Schiedsrichter zu lesen."
      : "Nicht ausgewählte Positionen bleiben offen."}</p>` : ""}
    <fieldset class="fg-dialog-auswahl"><legend>${mehrere ? "Positionen auswählen" : "Position"}</legend>
      ${zeilen.map((z) => `<label><input type="checkbox" value="${sicher(z.id)}" checked>
        <span><b>${sicher(stueckText(z))}</b><small>${sicher(z.person)} · ${euro(z.preis_cent) || "kein Betrag"}</small></span>
      </label>${!zahlung && entscheidung === "freigegeben" && kostenstellen
        ? kostenstelle(entwuerfe.get(String(z.id))?.topf ?? kostenstellen[z.id]?.vorschlag, z.id, { direkt: true, kategorie: z.kategorie }) : ""}`).join("")}</fieldset>
    <p class="fg-dialog-summe">Ausgewählt: <strong data-auswahl-summe>${euro(ausgang.cent)}${ausgang.ohnePreis
      ? ` · ${ausgang.ohnePreis} ohne Preis` : ""}</strong></p>
    ${!zahlung ? `<label class="fg-notiz">${entscheidung === "abgelehnt" ? "Begründung (Pflicht)" : "Notiz (optional)"}
      <input data-dialog-notiz type="text" maxlength="200" value="${entscheidung === "freigegeben" && !mehrere ? sicher(entwuerfe.get(String(zeilen[0].id))?.notiz) : ""}"
        placeholder="${entscheidung === "abgelehnt" ? "Warum kann der Verein das nicht übernehmen?" : "Wird dem Schiedsrichter angezeigt"}"></label>` : ""}
    <p class="fg-dialog-fehler" role="alert" hidden></p>
    <div class="fg-dialog-aktionen"><button type="button" data-dialog-abbruch>Abbrechen</button>
      <button type="button" data-dialog-bestaetigen class="${zahlung || entscheidung === "freigegeben" ? "fg-ja" : "fg-nein"}">
      ${zahlung ? "Überweisung bestätigen" : entscheidung === "freigegeben" ? "Zustimmen" : "Ablehnen"}</button></div>`;
  const fehlerfeld = ziel.querySelector(".fg-dialog-fehler");
  const fehler = (text) => { fehlerfeld.textContent = text; fehlerfeld.hidden = false; };
  let speichert = false;
  dialog.oncancel = (ereignis) => { if (speichert) ereignis.preventDefault(); };
  const gepruefteAuswahl = () => zeilen.filter((z) =>
    [...ziel.querySelectorAll(".fg-dialog-auswahl input:checked")]
      .some((input) => input.value === String(z.id)));
  ziel.querySelectorAll(".fg-dialog-auswahl input").forEach((input) => input.addEventListener("change", () => {
    const betrag = summeMitLuecken(gepruefteAuswahl());
    ziel.querySelector("[data-auswahl-summe]").textContent = `${euro(betrag.cent)}${betrag.ohnePreis
      ? ` · ${betrag.ohnePreis} ohne Preis` : ""}`;
    fehlerfeld.hidden = true;
  }));
  ziel.querySelector("[data-dialog-abbruch]").addEventListener("click", () => dialog.close());
  ziel.querySelector("[data-dialog-bestaetigen]").addEventListener("click", async () => {
    const auswahl = gepruefteAuswahl();
    const notiz = ziel.querySelector("[data-dialog-notiz]")?.value.trim() || "";
    if (!auswahl.length) { fehler("Bitte mindestens eine Position auswählen."); return; }
    if (!zahlung && entscheidung === "abgelehnt" && notiz.length < 3) {
      fehler("Bitte begründe die Ablehnung kurz für den Schiedsrichter.");
      ziel.querySelector("[data-dialog-notiz]")?.focus(); return;
    }
    speichert = true;
    dialog.querySelectorAll("button").forEach((b) => { b.disabled = true; });
    try {
      if (zahlung) {
        if (buendelId) await zugriff.buendelZahlungBestaetigen(
          token, buendelId, auswahl.map((z) => z.id), name.trim());
        else await zugriff.zahlungAngewiesen(token, auswahl[0].id, name.trim());
      } else if (entscheidung === "freigegeben" && kostenstellen) {
        const auswahlTopf = new Map([...ziel.querySelectorAll("[data-kosten-id]")].map(s => [s.dataset.kostenId, s.value]));
        await zugriff.mitKostenstelleFreigeben(token, auswahl.map(z => ({ id: z.id, topf: auswahlTopf.get(String(z.id)) })),
          name.trim(), notiz);
      } else {
        if (buendelId) await zugriff.buendelEntscheiden(
          token, buendelId, auswahl.map((z) => z.id), entscheidung, name.trim(), notiz);
        else await zugriff.entscheiden(token, auswahl[0].id, entscheidung, name.trim(), notiz || null);
      }
      dialog.close();
      await laden();
      meldung(`${auswahl.length} ${auswahl.length === 1 ? "Position" : "Positionen"} gespeichert.`, "erfolg");
    } catch (problem) {
      fehler(problem.message || "Die Auswahl konnte nicht gespeichert werden.");
      speichert = false;
      dialog.querySelectorAll("button").forEach((b) => { b.disabled = false; });
    }
  });
  dialog.showModal();
}

/* ---------------- Bausteine ---------------- */

function verdrahteBestand() {
  document.querySelector("[data-bestand-person-filter]")?.addEventListener("change", (ereignis) => {
    bestandsPerson = ereignis.target.value;
    zeichneBestand();
  });
  document.querySelectorAll("[data-bestand-filter]").forEach((knopf) => {
    knopf.addEventListener("click", () => {
      bestandsfilter = knopf.dataset.bestandFilter;
      zeichneBestand();
    });
  });
  document.querySelector("[data-bestand-neuladen]")?.addEventListener("click", async (ereignis) => {
    const knopf = ereignis.currentTarget;
    knopf.disabled = true;
    knopf.textContent = "Wird geladen …";
    try {
      bestandsstand = await zugriff.bestand(token);
      bestandsfehler = "";
      zeichneBestand();
    } catch (fehler) {
      bestandsfehler = fehler.message || "Der Bestand konnte nicht geladen werden.";
      zeichneBestand();
    }
  });
}

function zeichneBestand() {
  const ziel = document.getElementById("fgBestand");
  if (!ziel) return;
  ziel.innerHTML = bestandsfehler
    ? `<div class="fg-bestand-fehler" role="alert"><b>Der Vereinsbestand konnte nicht geladen werden.</b>
       <p>${sicher(bestandsfehler)}</p>
       <button type="button" data-bestand-neuladen>Erneut laden</button></div>`
    : bestandsInhalt(bestandsstand, bestandsfilter, bestandsPerson, kontext.kontingente);
  verdrahteBestand();
}

function anfrageAusstattung(zeile) {
  const gruppe = bestandsgruppe(zeile.kategorie);
  const farbwert = bestandsFarbwert(zeile.farbe);
  const merkmale = [
    zeile.farbe && `<span>${farbwert
      ? `<i class="fg-farbpunkt" style="--farbe:${farbwert}" aria-hidden="true"></i>` : ""}${sicher(zeile.farbe)}</span>`,
    zeile.groesse && `<span>Größe ${sicher(zeile.groesse)}</span>`,
    zeile.aermellaenge && `<span>${sicher(zeile.aermellaenge)}er Arm</span>`,
  ].filter(Boolean).join("");
  return `<div class="fg-anfrage-ausstattung">
    <span class="fg-bestand-icon">${bestandsSymbol(gruppe.symbol)}</span>
    <span class="fg-anfrage-ausstattung-text"><b>${sicher(bestandsBezeichnung(zeile))}</b>
      ${merkmale ? `<small>${merkmale}</small>` : ""}</span>
  </div>`;
}

function kopf() {
  const persoenlich = zugangsinfo?.art === "dauerhaft" && zugangsinfo?.name;
  return `
    <section class="fg-kopf fg-arbeitskopf">
      <div><p class="fg-kicker">Saison ${sicher(stand.saison?.bezeichnung)}</p>
      <h1>Arbeitsliste</h1></div>
      ${persoenlich ? `<div class="fg-identitaet">
        <span class="fg-zugang-label">Persönlicher Zugang</span>
        <b>${sicher(zugangsinfo.name)}</b>
        ${zugangsinfo.rolle ? `<small>${sicher(zugangsinfo.rolle)}</small>` : ""}
      </div>` : `<label class="fg-name">Dein Name
        <input id="fgName" type="text" autocomplete="name" placeholder="Vor- und Nachname"
               value="${sicher(name)}" />
      </label>`}
    </section>`;
}

function kontingentImFall(z, topf) {
  const fall = kontext.faelle[String(z.id)];
  const b = kontext.kontingente[fall?.person_id];
  const fehlen = Number.isSafeInteger(b?.rest_cent) && Number.isSafeInteger(z.preis_cent) && b.rest_cent < z.preis_cent;
  return kontingentKarte(b, { preis: z.preis_cent, topf }) +
    (fehlen && topf === "budget" ? `<button type="button" class="fg-textknopf" data-folgesaison="${sicher(z.id)}">Folgesaison prüfen</button>` : "");
}

function entscheidungsKarte(zeile) {
  const preis = euro(zeile.preis_cent);
  const weg = zeile.beschaffungsweg === "weg1_obmann_besorgt"
    ? "Der Verein bestellt es."
    : "Der Schiedsrichter kauft es selbst und reicht den Beleg ein.";
  const fall = kontext.faelle[String(zeile.id)];
  const entwurf = entwuerfe.get(String(zeile.id));
  const topf = entwurf?.topf ?? kostenstellen?.[zeile.id]?.vorschlag ?? "budget";
  return `
    <article class="fg-zeile" data-id="${sicher(zeile.id)}">
      <div class="fg-zeile-kopf">
        <div>
          ${anfrageAusstattung(zeile)}
          <span class="fg-person">Für ${sicher(zeile.person)}</span>
        </div>
        <div class="fg-preis">
          <b>${preis || "kein Preis"}</b>
        </div>
        <button type="button" class="fg-info" data-fg-details aria-label="Details zur Anfrage" aria-expanded="false">i</button>
      </div>
      <div class="fg-fall-meta">
        ${kostenstellen ? kostenstelle(topf, zeile.id, { direkt: true, kategorie: zeile.kategorie }) : ""}
        <div data-fg-kontingent>${kontingentImFall(zeile, topf)}</div>
      </div>
      ${fall?.folge ? `<p class="fg-hinweis">Folgesaison vorgemerkt: ${sicher(fall.folge.grund)}</p>` : ""}
      ${fall?.finanzhinweis ? `<p class="fg-warnung"><b>Vorprüfung:</b> ${sicher(fall.finanzhinweis)}</p>` : ""}
      <div class="fg-fall-details" hidden>
        ${zeile.anmerkung ? `<p class="fg-anmerkung">„${sicher(zeile.anmerkung)}“</p>` : ""}
        <p class="fg-kontext">${sicher(saisonKontext(zeile))} ${sicher(weg)} Anfrage vom ${datum(zeile.erstellt_am)}.</p>
      </div>
      ${zugangsinfo?.art === "dauerhaft" ? `<button type="button" class="fg-bestand-sprung"
        data-bestand-oeffnen="${sicher(zeile.person)}" data-bestand-id="${sicher(fall?.person_id)}">
        Bestand ansehen</button>` : ""}
      <label class="fg-notiz"><span>Notiz <small>(optional)</small></span>
        <input type="text" data-notiz maxlength="200"
               value="${sicher(entwurf?.notiz)}" placeholder="Wird dem Schiedsrichter angezeigt" />
      </label>
      <div class="fg-knoepfe">
        <button type="button" class="fg-ja" data-entscheidung="freigegeben">Zustimmen</button>
        <button type="button" class="fg-nein" data-entscheidung="abgelehnt">Ablehnen</button>
      </div>
    </article>`;
}

function zahlungsKarte(zeile) {
  return `
    <article class="fg-zeile" data-zahlung-id="${sicher(zeile.id)}">
      <div class="fg-zeile-kopf">
        <div>
          <b>${sicher(stueckText(zeile))}</b>
          <span class="fg-person">für ${sicher(zeile.person)} · beauftragt am ${datum(zeile.beauftragt_am)}</span>
        </div>
        <div class="fg-preis"><b>${euro(zeile.preis_cent) || "kein Betrag"}</b></div>
      </div>
      <p class="fg-kontext">${zeile.empfaenger_rolle === "obmann"
        ? "Vereinsbestellung: Der Schiedsrichter hat den Erhalt bestätigt. Die Erstattung geht an den Obmann, nicht an den Schiedsrichter."
        : "Der Beleg wurde geprüft und die Zahlung beauftragt."}
        Bitte bestätige erst nach der tatsächlichen Überweisung.</p>
      ${zeile.hinweis ? `<p class="fg-kontext"><b>Hinweis von Max:</b> ${sicher(zeile.hinweis)}</p>` : ""}
      <div class="fg-knoepfe">
        <button type="button" class="fg-ja" data-zahlung>Habe ich überwiesen</button>
      </div>
    </article>`;
}

function entscheidungsGruppe(gruppe) {
  const summe = gruppe.summe.cent ? euro(gruppe.summe.cent) : "kein Betrag";
  const luecke = gruppe.summe.ohnePreis
    ? ` · ${gruppe.summe.ohnePreis} ${gruppe.summe.ohnePreis === 1 ? "Preis fehlt" : "Preise fehlen"}`
    : "";
  const bestand = zugangsinfo?.art === "dauerhaft"
    ? `<p class="fg-person-bestand"><b>Vorhanden:</b> ${sicher(bestandsKurztext(bestandsstand, gruppe.person))}</p>`
    : "";
  const anfragen = new Map();
  for (const zeile of gruppe.eintraege) {
    const info = buendelZuordnung.get(String(zeile.id));
    const schluessel = info ? String(info.buendel_id) : String(zeile.id);
    if (!anfragen.has(schluessel)) anfragen.set(schluessel, { info, zeilen: [] });
    anfragen.get(schluessel).zeilen.push(zeile);
  }
  const karten = [...anfragen.values()].map(({ info, zeilen }) => {
    if (!info) return entscheidungsKarte(zeilen[0]);
    zeilen.sort((a, b) =>
      (buendelZuordnung.get(String(a.id))?.buendel_position || 0)
      - (buendelZuordnung.get(String(b.id))?.buendel_position || 0));
    return `<div class="fg-buendel">
      <div class="fg-buendel-kopf"><strong>Gemeinsame Anfrage · ${zeilen.length} ${zeilen.length === 1 ? "Stück" : "Stücke"}</strong>
        <small>vom ${datum(info.erstellt_am)}</small></div>
      ${info.gesamt_anmerkung ? `<p class="fg-buendel-notiz">Zur gesamten Anfrage: „${sicher(info.gesamt_anmerkung)}“</p>` : ""}
      ${zeilen.length > 1 ? `<div class="fg-buendel-aktionen">
        <button type="button" class="fg-ja" data-buendel-entscheidung="freigegeben"
          data-buendel-id="${sicher(info.buendel_id)}">Auswahl gemeinsam freigeben</button>
        <button type="button" class="fg-nein" data-buendel-entscheidung="abgelehnt"
          data-buendel-id="${sicher(info.buendel_id)}">Auswahl gemeinsam ablehnen</button>
      </div>` : ""}
      ${zeilen.map(entscheidungsKarte).join("")}
    </div>`;
  }).join("");
  return `<section class="fg-anfrage-personengruppe">
    <header class="fg-anfrage-person-kopf">
      <div><h3>${sicher(gruppe.person)}</h3><small>${gruppe.eintraege.length}
        ${gruppe.eintraege.length === 1 ? "offene Anfrage" : "offene Anfragen"}</small></div>
      <strong>${summe}${sicher(luecke)}</strong>
    </header>
    ${bestand}
    <div class="fg-liste">${karten}</div>
  </section>`;
}

function zahlungsGruppen(zeilen) {
  const gruppen = new Map();
  for (const zeile of zeilen) {
    const info = buendelZuordnung.get(String(zeile.id));
    const schluessel = info?.buendel_id || zeile.id;
    if (!gruppen.has(schluessel)) gruppen.set(schluessel, { info, zeilen: [] });
    gruppen.get(schluessel).zeilen.push(zeile);
  }
  return [...gruppen.values()].map(({ info, zeilen: teile }) => {
    if (!info || teile.length < 2) return teile.map(zahlungsKarte).join("");
    const summe = teile.reduce((wert, z) => wert + (Number(z.preis_cent) || 0), 0);
    return `<div class="fg-buendel">
      <div class="fg-buendel-kopf"><strong>Gemeinsame Anfrage · ${teile.length} offene Zahlungsaufträge</strong>
        <small>${euro(summe)}</small></div>
      <div class="fg-buendel-aktionen"><button type="button" class="fg-ja"
        data-buendel-zahlung="${sicher(info.buendel_id)}">Auswahl als überwiesen bestätigen</button></div>
      ${teile.map(zahlungsKarte).join("")}
    </div>`;
  }).join("");
}

function verlaufZeile(z) {
  return `
    <li class="fg-mini" data-stand="${sicher(z.freigabe_status)}">
      <span class="fg-mini-punkt" aria-hidden="true"></span>
      <div>
        <b>${sicher(stueckText(z))} <span class="fg-person">· ${sicher(z.person)}</span></b>
        <small>${datum(z.freigabe_am)} · ${sicher(STAND_TEXT[z.freigabe_status])}${
          z.preis_cent != null ? ` · ${euro(z.preis_cent)}` : ""} · ${sicher(z.freigabe_name || "")}</small>
        ${z.freigabe_notiz ? `<small class="fg-mini-grund">„${sicher(z.freigabe_notiz)}"</small>` : ""}
      </div>
    </li>`;
}

function saisonLabel(jahr) { return `${Number(jahr)}/${String(Number(jahr) + 1).slice(-2)}`; }

function abrechnungsKarte(a) {
  const gruppen = a.art === "gruppe";
  return `<article class="fg-zeile fg-abrechnung">
    <div class="fg-zeile-kopf"><div><b>${sicher(a.titel)}</b><span class="fg-person">${gruppen
      ? `Gruppenzuschlag · Soll-Saison ${saisonLabel(a.soll_jahr)} · Event ${datum(a.event_am)}`
      : "Sammelrechnung · Erstattung an den Obmann"}</span></div><strong>${euro(a.summe_cent)}</strong></div>
    ${a.positionen?.length ? `<details><summary>${a.positionen.length} ${a.positionen.length === 1 ? "Position" : "Positionen"}</summary>
      <ul class="fg-abrechnung-positionen">${a.positionen.map(p => `<li><span>${sicher(p.person)} · ${sicher(p.artikel_text || bestandsBezeichnung({kategorie:p.artikel}))}
        ${p.topf ? `<small class="fg-person" style="display:block">${sicher(TOPF[p.topf])}</small>` : ""}</span><b>${euro(p.cent)}</b></li>`).join("")}</ul></details>` : ""}
    <div class="fg-abrechnung-aktionen"><button type="button" class="fg-textknopf" data-beleg="${sicher(a.id)}">Beleg ansehen</button>
      ${a.status === "bezahlt" ? `<span>Bezahlt · ${datum(a.bezahlt_am)} · ${sicher(a.von)}</span>`
        : `<button type="button" class="fg-ja" data-abrechnung="${sicher(a.id)}">${a.status === "geprueft" ? "Zahlung bestätigen" : "Beleg prüfen"}</button>`}
    </div></article>`;
}

function vorgemerkteAuslagen() {
  if (!abrechnungen.auslagen.length) return "";
  return `<section class="fg-abschnitt"><h3>Auslagen · werden gesammelt</h3>
    <div class="fg-liste">${abrechnungen.auslagen.map(a => `<article class="fg-zeile"><div class="fg-zeile-kopf">
      <div><b>${sicher(a.artikel)}</b><span class="fg-person">${sicher(a.person)} · ${sicher(TOPF[a.topf])}</span></div>
      <strong>${euro(a.cent)}</strong></div>
      <p class="fg-hinweis">Bereits genehmigt · noch nicht zur Erstattung eingereicht</p>
      ${a.hinweis ? `<p class="fg-hinweis">${sicher(a.hinweis)}</p>` : ""}
    </article>`).join("")}</div></section>`;
}

function gruppenkasse() {
  const erwartet = abrechnungen.gruppenkasse_erwartet;
  const kassen = abrechnungen.gruppenkasse || [];
  if (!kassen.length && !erwartet) return "";
  return `<section class="fg-abschnitt"><h2>Gruppenkasse · Events</h2>
    <p class="fg-hinweis">Erfüllen alle das Soll, gibt der Verein 200 € je Saison für ein gemeinsames Event.</p>
    <ul class="fg-mini-liste">
    ${erwartet ? `<li class="fg-mini fg-gruppenkasse"><div><b>Soll-Saison ${saisonLabel(erwartet.jahr)}</b>
      <small>Erwartet, sobald das Soll erfüllt ist</small></div><strong>${euro(erwartet.cent)}</strong></li>` : ""}
    ${kassen.map(k => `<li class="fg-mini fg-gruppenkasse"><div>
      <b>Soll-Saison ${saisonLabel(k.jahr)}</b><small>${(k.ausgaben || []).length
        ? k.ausgaben.map(a => `${sicher(a.titel)} ${datum(a.am)} · ${euro(a.cent)}`).join("<br>")
        : "Noch nichts ausgegeben"}</small>
      </div><strong>${euro(k.frei_cent)} frei</strong></li>`).join("")}
    </ul></section>`;
}

function aktionsDialog(titel, inhalt, text, ausfuehren) {
  const dialog = document.getElementById("fgBestaetigung");
  const ziel = document.getElementById("fgDialogInhalt");
  ziel.innerHTML = `<h2 id="fgDialogTitel">${sicher(titel)}</h2>${inhalt}
    <p class="fg-dialog-fehler" role="alert" hidden></p>
    <div class="fg-dialog-aktionen"><button type="button" data-abbruch>Abbrechen</button>
    <button type="button" class="fg-ja" data-sichern>${sicher(text)}</button></div>`;
  dialog.oncancel = (e) => { if (ziel.querySelector("[data-sichern]").disabled) e.preventDefault(); };
  ziel.querySelector("[data-abbruch]").onclick = () => dialog.close();
  ziel.querySelector("[data-sichern]").onclick = async () => {
    ziel.querySelectorAll("button").forEach(b => b.disabled = true);
    try {
      await ausfuehren(ziel);
      dialog.close();
      await laden();
      meldung("Gespeichert.", "erfolg");
    } catch (problem) {
      const hinweis = ziel.querySelector("[role=alert]");
      hinweis.textContent = problem.message || "Konnte nicht gespeichert werden.";
      hinweis.hidden = false;
      ziel.querySelectorAll("button").forEach(b => b.disabled = false);
    }
  };
  dialog.showModal();
}

async function zeigeBeleg(id, knopf) {
  knopf.disabled = true;
  const dialog = document.getElementById("fgBestaetigung");
  const ziel = document.getElementById("fgDialogInhalt");
  try {
    const b = await zugriff.abrechnungBeleg(token, id);
    if (!["application/pdf","image/png","image/jpeg"].includes(b?.mime)) throw Error("Unbekanntes Belegformat.");
    if (dialog.open) return;
    const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(b.base64), c => c.charCodeAt(0))], { type: b.mime }));
    ziel.innerHTML = '<h2 id="fgDialogTitel">Rechnungsbeleg</h2><p><a target="_blank" rel="noopener noreferrer">Beleg in neuem Tab öffnen</a></p><div class="fg-dialog-aktionen"><button type="button">Schließen</button></div>';
    ziel.querySelector("a").href = url;
    ziel.querySelector("button").onclick = () => dialog.close();
    dialog.oncancel = null;
    dialog.addEventListener("close", () => setTimeout(() => URL.revokeObjectURL(url), 30000), { once: true });
    dialog.showModal();
  } catch (e) { meldung(e.message || "Beleg nicht verfügbar.", "fehler"); }
  finally { knopf.disabled = false; }
}

/* ---------------- Aufbau ---------------- */

function zeichne() {
  const offen = stand.offen || [], zahlungen = stand.zahlungen || [], verlauf = stand.verlauf || [];
  const rechnung = summeMitLuecken(offen), dauer = zugangsinfo?.art === "dauerhaft";
  const rechnungenOffen = abrechnungen.abrechnungen.filter(a => a.status !== "bezahlt");
  const rechnungenBezahlt = abrechnungen.abrechnungen.filter(a => a.status === "bezahlt");
  const abgerechnet = new Set(rechnungenBezahlt.flatMap(a => (a.positionen || []).map(p => String(p.id))));
  const einzelnBezahlt = kontext.zahlungsverlauf.filter(z => !abgerechnet.has(String(z.id)));
  const nav = bildschirmRegister(register, { dauer, offen: offen.length + vereinsbedarf.filter(z=>z.stand==="beantragt").length,
    zahlungen: zahlungen.length + rechnungenOffen.length });
  bereich.innerHTML = `${kopf()}${nav}
    <section id="fg-register-freigaben" data-fg-panel="freigaben" class="fg-abschnitt">
      <h2>Zu entscheiden</h2>
      ${rechnung.ohnePreis ? `<p class="fg-warnung">${rechnung.ohnePreis} ohne Preis · Summe unvollständig</p>` : ""}
      ${offen.length ? `<div class="fg-personengruppen">${gruppiereNachPerson(offen).map(entscheidungsGruppe).join("")}</div>` : '<p class="fg-leer">Keine offenen Freigaben.</p>'}
      ${vereinsbedarfAnsicht(vereinsbedarf)}
      ${vereinsregelAnsicht(vereinsregel)}
    </section>
    <section id="fg-register-zahlungen" data-fg-panel="zahlungen" class="fg-abschnitt">
      <h2>Zahlungen</h2>
      ${zahlungenFehler ? `<p class="fg-warnung">${sicher(zahlungenFehler)} <button type="button" data-zahlungen-neuladen>Erneut laden</button></p>` : ""}
      ${abrechnungenFehler ? `<p class="fg-warnung" role="alert">${sicher(abrechnungenFehler)}</p>` : ""}
      ${rechnungenOffen.length || zahlungen.length ? `<div class="fg-liste">${rechnungenOffen.map(abrechnungsKarte).join("")}${zahlungsGruppen(zahlungen)}</div>` : '<p class="fg-leer">Keine offenen Zahlungsaufträge.</p>'}
      ${vorgemerkteAuslagen()}
    </section>
    ${dauer ? `<section id="fg-register-bestand" data-fg-panel="bestand" class="fg-abschnitt fg-bestand">
      <h2>Ausrüstung der Schiedsrichter</h2><div id="fgBestand"></div></section>` : ""}
    <div id="fg-register-finanzen" data-fg-panel="finanzen">
      ${finanzAnsicht(finanzen, true, kontext.kontingente) || '<p class="fg-leer">Finanzübersicht nicht verfügbar.</p>'}
      ${dauer && !abrechnungenFehler ? gruppenkasse() : ""}
    </div>
    <section id="fg-register-verlauf" data-fg-panel="verlauf" class="fg-abschnitt">
      <h2>Verlauf</h2>
      ${rechnungenBezahlt.length || einzelnBezahlt.length ? `<h3>Überwiesen</h3><div class="fg-liste">${rechnungenBezahlt.map(abrechnungsKarte).join("")}
        <ul class="fg-mini-liste">${einzelnBezahlt.map(zahlungsVerlauf).join("")}</ul></div>` : ""}
      ${verlauf.length ? `<h3>Entscheidungen</h3><ul class="fg-mini-liste">${verlauf.map(verlaufZeile).join("")}</ul>` : '<p class="fg-leer">Noch keine Entscheidungen.</p>'}
    </section>`;
  verdrahte();
  zeichneBestand();
  zeigeRegister(register);
}

function zahlungsVerlauf(z) {
  return `<li class="fg-mini fg-verlauf-zahlung"><span aria-hidden="true">${bestandsSymbol("equipment")}</span>
    <div><b>${sicher(bestandsBezeichnung({ kategorie: z.artikel }))} <span class="fg-person">· ${sicher(z.person)}</span></b>
      <small>${datum(z.zeit)} · ${sicher(z.von || "Vereinsverantwortlicher")} · ${sicher(TOPF[z.topf] || "Überwiesen")}</small></div>
    <strong>${euro(z.cent) || "–"}</strong></li>`;
}
function zeigeRegister(wert) {
  const knoepfe = [...bereich.querySelectorAll("[data-fg-register]")];
  register = knoepfe.some(k => k.dataset.fgRegister === wert) ? wert : "freigaben";
  for (const k of knoepfe) k.setAttribute("aria-pressed", String(k.dataset.fgRegister === register));
  for (const p of bereich.querySelectorAll("[data-fg-panel]")) p.hidden = p.dataset.fgPanel !== register;
}
document.getElementById("fgUebersicht")?.addEventListener("click", () => {
  zeigeRegister("freigaben");
  bereich.querySelector('[data-fg-register="freigaben"]')?.focus();
});

function verdrahte() {
  bereich.addEventListener("click", delegierteAktion);
  bereich.querySelectorAll("[data-fg-register]").forEach(k => k.addEventListener("click", () => zeigeRegister(k.dataset.fgRegister)));
  bereich.querySelectorAll("[data-fg-details]").forEach(k => k.addEventListener("click", () => {
    const ziel = k.closest(".fg-zeile").querySelector(".fg-fall-details");
    ziel.hidden = !ziel.hidden;
    k.setAttribute("aria-expanded", String(!ziel.hidden));
  }));
  bereich.querySelectorAll("article[data-id]").forEach(a => {
    const konto = a.querySelector("[data-kosten-id]");
    const notiz = a.querySelector("[data-notiz]");
    konto?.addEventListener("change", () => {
      merke();
      const zeile = (stand.offen || []).find(z => String(z.id) === a.dataset.id);
      if (zeile) a.querySelector("[data-fg-kontingent]").innerHTML = kontingentImFall(zeile, konto.value);
    });
    function merke() { entwuerfe.set(a.dataset.id, { topf: konto?.value, notiz: notiz?.value || "" }); }
    notiz?.addEventListener("input", merke);
  });
  const feld = document.getElementById("fgName");
  if (feld) feld.addEventListener("input", () => { name = feld.value; });
  verdrahteFinanzen();
  bereich.querySelectorAll("[data-vereinsentscheidung]").forEach((knopf) => {
    knopf.addEventListener("click", async () => {
      if (nameFehlt()) return;
      const karte = knopf.closest("[data-vereinsvorgang]");
      const feld = karte.querySelector("[data-vereinsnotiz]");
      const entscheidung = knopf.dataset.vereinsentscheidung;
      const notiz = feld.value.trim();
      if (entscheidung === "abgelehnt" && notiz.length < 3) {
        meldung("Bitte die Ablehnung kurz begründen.", "fehler"); feld.focus(); return;
      }
      karte.querySelectorAll("button").forEach(b => { b.disabled = true; });
      try {
        await zugriff.vereinsbedarfEntscheiden(token, karte.dataset.vereinsvorgang,
          entscheidung, karte.querySelector("[data-kosten-id]").value, name.trim(), notiz);
        await laden();
        meldung("Entscheidung zum Vereinsbedarf gespeichert.", "erfolg");
      } catch (problem) {
        karte.querySelectorAll("button").forEach(b => { b.disabled = false; });
        meldung(problem.message, "fehler");
      }
    });
  });

  bereich.querySelectorAll("[data-buendel-entscheidung]").forEach((knopf) => {
    knopf.addEventListener("click", () => {
      const zeilen = (stand.offen || []).filter((z) =>
        String(buendelZuordnung.get(String(z.id))?.buendel_id) === knopf.dataset.buendelId);
      bestaetigeAuswahl({ art: "entscheidung", zeilen,
        buendelId: knopf.dataset.buendelId, entscheidung: knopf.dataset.buendelEntscheidung });
    });
  });

  bereich.querySelectorAll("[data-entscheidung]").forEach(knopf => knopf.addEventListener("click", () => {
    const id = knopf.closest("[data-id]")?.dataset.id;
    const zeile = (stand.offen || []).find(z => String(z.id) === id);
    if (zeile) bestaetigeAuswahl({ art: "entscheidung", zeilen: [zeile], entscheidung: knopf.dataset.entscheidung });
  }));

  bereich.querySelectorAll("[data-buendel-zahlung]").forEach((knopf) => {
    knopf.addEventListener("click", () => {
      const zeilen = (stand.zahlungen || []).filter((z) =>
        String(buendelZuordnung.get(String(z.id))?.buendel_id) === knopf.dataset.buendelZahlung);
      bestaetigeAuswahl({ art: "zahlung", zeilen, buendelId: knopf.dataset.buendelZahlung });
    });
  });

  bereich.querySelectorAll("[data-zahlung]").forEach((knopf) => {
    knopf.addEventListener("click", () => {
      const artikel = knopf.closest(".fg-zeile");
      const zeile = (stand.zahlungen || []).find((z) => String(z.id) === artikel.dataset.zahlungId);
      if (zeile) bestaetigeAuswahl({ art: "zahlung", zeilen: [zeile] });
    });
  });

  bereich.querySelector("[data-zahlungen-neuladen]")?.addEventListener("click", () => {
    void laden();
  });

  bereich.querySelectorAll("[data-bestand-oeffnen]").forEach((knopf) => {
    knopf.addEventListener("click", () => {
      bestandsfilter = "alle";
      bestandsPerson = knopf.dataset.bestandId || knopf.dataset.bestandOeffnen;
      zeigeRegister("bestand");
      zeichneBestand();
      document.querySelector("[data-bestand-person-filter]")?.focus();
    });
  });
}

function delegierteAktion(e) {
  const knopf = e.target.closest("button");
  if (!knopf) return;
  if (knopf.dataset.folgesaison) {
    const id = knopf.dataset.folgesaison;
    aktionsDialog("Folgesaison prüfen", '<p>Der Fehlbetrag wird zur Prüfung notiert. Es wird nichts freigegeben oder gebucht.</p><label class="fg-notiz">Grund<input maxlength="200" data-grund></label>',
      "Vormerken", ziel => {
        const grund = ziel.querySelector("[data-grund]").value.trim();
        if (grund.length < 3) throw Error("Bitte kurz begründen.");
        return zugriff.folgesaison(token, id, grund);
      });
  } else if (knopf.dataset.beleg) {
    void zeigeBeleg(knopf.dataset.beleg, knopf);
  } else if (knopf.dataset.abrechnung) {
    const a = abrechnungen.abrechnungen.find(z => String(z.id) === knopf.dataset.abrechnung);
    if (!a) return;
    const zahlung = a.status === "geprueft";
    aktionsDialog(zahlung ? "Überweisung bestätigen" : "Belegprüfung bestätigen",
      `<p><b>${sicher(a.titel)} · ${euro(a.summe_cent)}</b></p><p>${zahlung ? "Nur bestätigen, wenn der Betrag bereits überwiesen wurde." : "Nur bestätigen, wenn der Beleg zum Betrag und zu den Positionen passt."}</p>`,
      zahlung ? "Überwiesen" : "Beleg passt", () => zugriff.abrechnungBestaetigen(token, a.id, zahlung ? "bezahlt" : "pruefen"));
  }
}

function verdrahteFinanzen() {
  const finanz = bereich.querySelector("#fgFinanzen");
  finanz?.querySelector("[data-finanz-jahr]")?.addEventListener("change", async (e) => {
    const auswahl = e.currentTarget;
    auswahl.disabled = true;
    try {
      finanzen = await zugriff.finanzen(token, Number(auswahl.value));
      finanzJahr = finanzen.jahr;
      // Nur den Finanzblock neu zeichnen, damit Notizen und Auswahlen in
      // den offenen Freigaben nicht durch den Saisonwechsel verloren gehen.
      finanz.outerHTML = finanzAnsicht(finanzen, true, kontext.kontingente);
      verdrahteFinanzen();
      bereich.querySelector("[data-finanz-jahr]")?.focus();
    } catch (problem) {
      auswahl.value = String(finanzen.jahr);
      auswahl.disabled = false;
      meldung(problem.message || "Saison konnte nicht geladen werden.", "fehler");
    }
  });
}

async function laden() {
  try {
    [stand, zugangsinfo] = await Promise.all([
      zugriff.dashboard(token),
      zugriff.zugang(token),
    ]);
    const [topf, summen, bedarf, arbeitskontext, abrechnungsdaten, regel] = await Promise.allSettled([
      zugriff.kostenstellen(token), zugriff.finanzen(token, finanzJahr), zugriff.vereinsbedarf(token), zugriff.vorstandKontext(token),
      zugriff.abrechnungen(token), zugriff.vereinsregel(token),
    ]);
    kostenstellen = topf.status === "fulfilled" ? topf.value : null;
    kostenFehler = topf.status === "rejected" && topf.reason?.code !== "PGRST202";
    finanzen = summen.status === "fulfilled" ? summen.value : null;
    vereinsregel = regel.status === "fulfilled" && Array.isArray(regel.value) ? regel.value : [];
    vereinsbedarf = bedarf.status === "fulfilled" && Array.isArray(bedarf.value) ? bedarf.value : [];
    kontext = arbeitskontext.status === "fulfilled" && arbeitskontext.value ? arbeitskontext.value : {kontingente: {}, faelle: {}, zahlungsverlauf: []};
    abrechnungen = { abrechnungen: [], gruppenkasse: [], gesperrte_ids: [], auslagen: [], ...(abrechnungsdaten.value || {}) };
    abrechnungenFehler = abrechnungsdaten.status === "rejected" && abrechnungsdaten.reason?.code !== "PGRST202"
      ? "Abrechnungen konnten nicht geladen werden. Einzelzahlungen bleiben bis zum Neuladen ausgeblendet." : "";
    if ([summen, bedarf].some(z => z.status === "rejected" && z.reason?.code !== "PGRST202")) {
      meldung("Finanzübersicht oder Vereinsbedarf konnten nicht geladen werden.", "fehler");
    }
    // Die alte Dashboard-Aggregation enthält noch beleg_geprueft.
    // Solche Vorgänge dürfen Tom nicht als Zahlungsauftrag angeboten werden.
    stand.zahlungen = [];
    stand.kennzahlen.zahlung_anzahl = 0;
    stand.kennzahlen.zahlung_cent = 0;
    zahlungenFehler = "";
    try {
      const auftraege = await zugriff.zahlungen(token);
      const gesperrt = new Set(abrechnungen.gesperrte_ids.map(String));
      stand.zahlungen = !abrechnungenFehler && Array.isArray(auftraege) ? auftraege.filter(z => !gesperrt.has(String(z.id))) : [];
      stand.kennzahlen.zahlung_anzahl = stand.zahlungen.length;
      stand.kennzahlen.zahlung_cent = stand.zahlungen.reduce(
        (summe, zeile) => summe + (Number(zeile.preis_cent) || 0), 0);
    } catch (fehler) {
      zahlungenFehler = fehler.message || "Bitte später erneut laden.";
    }
    if (zugangsinfo?.art === "dauerhaft" && zugangsinfo?.name) name = zugangsinfo.name;
    try {
      const daten = await zugriff.buendelZuordnung(token);
      buendelZuordnung = new Map((Array.isArray(daten) ? daten : [])
        .map((eintrag) => [String(eintrag.anfrage_id), eintrag]));
    } catch {
      buendelZuordnung = new Map();
    }
    bestandsstand = { personen: [] };
    bestandsfehler = "";
    if (zugangsinfo?.art === "dauerhaft") {
      try {
        bestandsstand = await zugriff.bestand(token);
      } catch (fehler) {
        // Entscheidungen bleiben weiterhin möglich. Ein einzelner Fehler
        // der ergänzenden Bestandsansicht darf Toms ganzes Dashboard nicht
        // fälschlich als ungültigen Link darstellen.
        bestandsfehler = fehler.message || "Der Bestand konnte nicht geladen werden.";
      }
    }
    zeichne();
  } catch (fehler) {
    bereich.innerHTML = `
      <section class="fg-kopf">
        <h1>Der Link ist nicht mehr gültig</h1>
        <p class="fg-einstieg">${sicher(fehler.message)}</p>
        <p>Bitte melde dich beim Schiedsrichter-Obmann, dann bekommst du einen neuen.</p>
      </section>`;
  }
}

if (!token) {
  bereich.innerHTML = `
    <section class="fg-kopf">
      <h1>Diese Seite braucht einen Link</h1>
      <p class="fg-einstieg">Der Schiedsrichter-Obmann schickt dir einen persönlichen Link.
        Bitte öffne die Seite darüber – ohne ihn gibt es hier nichts zu sehen.</p>
    </section>`;
} else {
  void laden();
}
