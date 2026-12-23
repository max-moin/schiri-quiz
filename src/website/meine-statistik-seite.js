import { DATENBANK } from "../../verein.config.js";
import {erstelleSerienSteuerung} from './wochenserie-ansicht.js';
import {wochenAnteile,zeichneFragenStatus,zeichneStatusZaehler} from './quiz-statistik-fragen.js';

const anmeldung = globalThis.SchiriSeitenAnmeldung?.anmeldung
  || globalThis.SchiriAnmeldung.erstelleAnmeldung({
    adresse: DATENBANK.adresse,
    oeffentlicherSchluessel: DATENBANK.oeffentlicherSchluessel,
  });
const loginDialog = globalThis.SchiriSeitenAnmeldung?.loginDialog || null;
const rpc = globalThis.SchiriRpc.erstelleRpc({
  adresse: DATENBANK.adresse,
  oeffentlicherSchluessel: DATENBANK.oeffentlicherSchluessel,
});
const $ = (id) => document.getElementById(id);
let datenVersion = 0;
// Wessen Stand gerade zu sehen ist. Beim Zurückkehren in den Tab wird still
// nachgeladen; ohne Änderung bleibt die Seite stehen, statt kurz zu leeren.
let gezeigt = null;
const WOCHEN_SOFORT = 8;
const serienZiel=$('meine-wochenserie');
const serienSteuerung=serienZiel?erstelleSerienSteuerung({ziel:serienZiel,rpc,anmeldung,bereich:'serie'}):null;

function kennzahl(zahl, label) {
  const k = document.createElement("div");
  k.className = "meine-kennzahl";
  const stark = document.createElement("strong");
  stark.textContent = String(zahl);
  const text = document.createElement("span");
  text.textContent = label;
  k.append(stark, text);
  return k;
}

function zeichneBalken(anteile) {
  const balken = document.createElement("div");
  balken.className = "statistik-balken";
  balken.setAttribute("role", "img");
  balken.setAttribute("aria-label", `${anteile.richtig} richtig, ${anteile.nachbessern} mit offener Rückfrage, ${anteile.falsch} falsch, ${anteile.offen} nicht beantwortet`);
  for (const status of ["richtig", "nachbessern", "falsch", "offen"]) {
    if (!anteile[status]) continue;
    const teil = document.createElement("span");
    teil.className = status;
    teil.style.flexGrow = String(anteile[status]);
    balken.append(teil);
  }
  return balken;
}

// Zwei Testpersonen am 10.09.2026: "Man sieht die Schwaechen nicht." Seit
// 24.12.2026 ohne Fliesstext: ein Knopf nennt die schwaechste Woche und
// oeffnet sie. Themen kennt "meine_quiz_statistik" nicht, deshalb behauptet
// die Seite auch keine Themenschwaeche.
function schwaechsteWoche(wochen) {
  const mitFehlern = wochen.filter((w) => Number(w.beantwortet) > Number(w.richtig || 0));
  // Bei gleicher Quote zaehlt die Woche mit mehr Antworten mehr: sie ist
  // die belastbarere Aussage.
  return mitFehlern.sort((a, b) => Number(a.richtig) / Number(a.beantwortet) - Number(b.richtig) / Number(b.beantwortet)
    || Number(b.beantwortet) - Number(a.beantwortet))[0] || null;
}

function zeichneSchwaechste(woche) {
  const knopf = $("statistik-schwaechste");
  knopf.hidden = !woche;
  knopf.replaceChildren();
  if (!woche) return;
  const titel = document.createElement("span");
  titel.textContent = "Schwächste Woche";
  const wert = document.createElement("strong");
  wert.textContent = `${woche.bezeichnung || "Quizwoche"}: ${Number(woche.richtig || 0)} von ${Number(woche.beantwortet)} richtig`;
  knopf.append(titel, wert);
  knopf.onclick = () => {
    const ziel = [...$("statistik-verlauf").children].find((e) => e.dataset.runde === String(woche.runde_id));
    if (!ziel) return;
    if (ziel.hidden) zeigeAeltere();
    ziel.open = true;
    ziel.scrollIntoView({ block: "center" });
    ziel.querySelector("summary").focus({ preventScroll: true });
  };
}

function zeigeAeltere() {
  for (const e of $("statistik-verlauf").children) e.hidden = false;
  $("statistik-aeltere").hidden = true;
}

function wochenStand(woche, anteile) {
  if (!anteile.gesamt) return "Keine Fragen";
  if (Number(woche.beantwortet || 0) > 0) return `${anteile.richtig} von ${anteile.gesamt} richtig`;
  return woche.ist_aktuelle_runde ? "Läuft noch" : "Nicht mitgemacht";
}

function zeichne(wochen) {
  const summe = (feld) => wochen.reduce((s, w) => s + Number(w[feld] || 0), 0);
  const beantwortet = summe("beantwortet");
  const richtig = summe("richtig");
  const aktiv = wochen.filter((w) => Number(w.beantwortet) > 0).length;
  const gesamt = wochen.map(wochenAnteile).reduce((s, a) => {
    for (const k of Object.keys(s)) s[k] += a[k];
    return s;
  }, { gesamt: 0, richtig: 0, nachbessern: 0, falsch: 0, offen: 0 });
  $("statistik-kennzahlen").replaceChildren(
    kennzahl(beantwortet ? `${Math.round(richtig * 100 / beantwortet)} %` : "–", "Trefferquote"),
    kennzahl(`${aktiv} von ${wochen.length}`, "Wochen mitgemacht"),
  );
  // Gesamtbalken mit Zählern: zugleich die Legende für die Wochen darunter.
  if (gesamt.gesamt) $("statistik-kennzahlen").append(zeichneBalken(gesamt), zeichneStatusZaehler(document, gesamt));
  zeichneSchwaechste(schwaechsteWoche(wochen));

  const verlauf = $("statistik-verlauf");
  verlauf.replaceChildren();
  $("statistik-aeltere").hidden = wochen.length <= WOCHEN_SOFORT;
  if (!wochen.length) {
    const leer = document.createElement("p");
    leer.className = "b-leer";
    leer.textContent = "Es gibt noch keine Quizwochen für deinen Verein.";
    verlauf.appendChild(leer);
    return;
  }
  for (const [index, woche] of wochen.entries()) {
    const anteile = wochenAnteile(woche);
    const artikel = document.createElement("details");
    artikel.className = "statistik-woche" + (woche.ist_aktuelle_runde ? " aktuell" : "");
    artikel.dataset.runde = String(woche.runde_id);
    artikel.hidden = index >= WOCHEN_SOFORT;
    const zusammenfassung = document.createElement("summary");
    const titel = document.createElement("strong");
    titel.textContent = woche.bezeichnung || "Quizwoche";
    const stand = document.createElement("span");
    stand.className = "statistik-woche-stand";
    stand.textContent = wochenStand(woche, anteile);
    zusammenfassung.append(titel, stand, zeichneBalken(anteile));
    const fragen=document.createElement('div');fragen.className='statistik-fragen-bereich';
    let geladen=false,laedt=false;
    const person=anmeldung.lesen(),generation=datenVersion;
    async function ladeFragen(){
      if(laedt||geladen||!person)return;laedt=true;fragen.textContent='Fragen werden geladen …';
      try{
        const {data,error}=await rpc.rpc('meine_quizwochen_fragen',{p_schiedsrichter_id:person.id,p_pin:person.pin,p_runde_id:woche.runde_id});
        const aktuell=anmeldung.lesen();
        if(generation!==datenVersion||aktuell?.id!==person.id||aktuell?.pin!==person.pin)return;
        if(error)throw error;
        fragen.replaceChildren(zeichneFragenStatus(document,data));geladen=true;
      }catch{
        if(generation!==datenVersion)return;
        fragen.textContent='Fragen konnten nicht geladen werden. ';
        const retry=document.createElement('button');retry.type='button';retry.textContent='Erneut versuchen';retry.onclick=ladeFragen;fragen.append(retry);
      }finally{laedt=false;}
    }
    artikel.addEventListener('toggle',()=>{if(artikel.open)void ladeFragen();});
    artikel.append(zusammenfassung,fragen);
    verlauf.appendChild(artikel);
  }
}

async function lade(person, version) {
  const { data, error } = await rpc.rpc("meine_quiz_statistik", {
    p_schiedsrichter_id: person.id,
    p_pin: person.pin,
    p_wochen: 26,
  });
  const aktuell = anmeldung.lesen();
  if (version !== datenVersion || aktuell?.id !== person.id || aktuell?.pin !== person.pin) return;
  const schluessel = `${person.id}:${person.pin}`;
  if (error) {
    // Ein schon gezeigter Stand bleibt stehen, wenn nur das Nachladen scheitert.
    if (gezeigt?.schluessel === schluessel) return;
    $("statistik-kennzahlen").replaceChildren();
    $("statistik-verlauf").innerHTML = '<p class="b-fehler">Dein Verlauf konnte gerade nicht geladen werden.</p>';
    return;
  }
  const wochen = Array.isArray(data) ? data : [];
  const stand = JSON.stringify(wochen);
  if (gezeigt?.schluessel === schluessel && gezeigt.stand === stand) return;
  gezeigt = { schluessel, stand };
  zeichne(wochen);
}

function starte() {
  const person = anmeldung.lesen();
  const bleibt = !!person && gezeigt?.schluessel === `${person.id}:${person.pin}`;
  const version = bleibt ? datenVersion : ++datenVersion;
  $("meine-zugang").hidden = !!person;
  $("meine-inhalt").hidden = !person;
  if (!bleibt) {
    gezeigt = null;
    $("statistik-kennzahlen").replaceChildren();
    $("statistik-schwaechste").hidden = true;
    $("statistik-aeltere").hidden = true;
    const laedt = document.createElement("p");
    laedt.className = "b-leer";
    laedt.textContent = "Wird geladen …";
    $("statistik-verlauf").replaceChildren(...(person ? [laedt] : []));
  }
  void serienSteuerung?.laden(person);
  if (person) void lade(person, version);
}

$("statistik-aeltere").addEventListener("click", () => {
  const erste = [...$("statistik-verlauf").children].find((e) => e.hidden);
  zeigeAeltere();
  erste?.querySelector("summary").focus();
});
$("meine-anmelden")?.addEventListener("click", async () => {
  if (!loginDialog) return;
  const ergebnis = await loginDialog.oeffne({ grund: "Melde dich an, um deine Quizstatistik zu sehen." });
  if (ergebnis.status === "angemeldet") starte();
});

anmeldung.abonniere(starte);
window.addEventListener('pageshow', event => { if(event.persisted) starte(); });
document.addEventListener('visibilitychange', () => { if(!document.hidden) starte(); });
