import { DATENBANK } from "../../verein.config.js";
import { szenenTitel, szenenVorschlag } from "../features/szenenvorschlag.js";
import { REGELFRAGE_MIN, istRegelfrage, regelfrageStatus } from "../features/regelfrage.js";

const anmeldung = globalThis.SchiriSeitenAnmeldung?.anmeldung ||
  globalThis.SchiriAnmeldung.erstelleAnmeldung({ adresse:DATENBANK.adresse, oeffentlicherSchluessel:DATENBANK.oeffentlicherSchluessel });
const rpc = globalThis.SchiriRpc.erstelleRpc({ adresse:DATENBANK.adresse, oeffentlicherSchluessel:DATENBANK.oeffentlicherSchluessel });
const $ = (id) => document.getElementById(id);
const person = () => anmeldung?.lesen();
const statusText = { entwurf:"Entwurf", eingereicht:"Eingereicht", in_pruefung:"In Prüfung", aenderung_erbeten:"Änderung erbeten", angenommen:"Angenommen", abgelehnt:"Abgelehnt", beantwortet:"Beantwortet", im_quiz:"Kommt ins Wochenquiz" };
let aktuelleVorschlaege = [];
let speichert = false;
const ARTEN = ["regelfrage", "wochenquiz", "entscheiden"];
const art = () => ARTEN.find((a) => $("ziel-"+a).checked);
const istSzene = () => art()==="entscheiden";
const startArt = () => ({quizfrage:"wochenquiz",szene:"entscheiden"}[new URLSearchParams(location.search).get("art")]||"regelfrage");
const szenenFelder = () => ({ partie:$("szene-partie").value, stichwort:$("szene-stichwort").value,
  link:$("szene-link").value, ausschnitt:$("szene-ausschnitt").value, notiz:$("szene-notiz").value });
function titelAktualisieren(){
  const {partie,stichwort}=szenenFelder();
  $("szene-titelvorschau").textContent=szenenTitel(partie,stichwort)||"Partie: Entscheidungsfrage";
}
function zielSetzen(ziel, gesperrt=false){
  $("vorschlag-ziel").disabled=gesperrt;
  const felder={regelfrage:"regelfrage-felder",wochenquiz:"wochenquiz-felder",entscheiden:"szene-felder"};
  ARTEN.forEach((a)=>{
    $("ziel-"+a).checked=a===ziel;
    $(felder[a]).hidden=$(felder[a]).disabled=a!==ziel;
  });
  // Eine kurze Frage braucht keinen Entwurf.
  $("entwurf-speichern").hidden=ziel==="regelfrage";
  $("einreichen").textContent=ziel==="regelfrage"?"Frage abschicken":"Zur Prüfung einreichen";
  titelAktualisieren();
}
function setzeSpeicherzustand(aktiv){
  speichert=aktiv;
  ["einreichen","entwurf-speichern","neuer-vorschlag"].map($).forEach(x=>x.disabled=aktiv);
  $("vorschlag-ziel").disabled=aktiv||Boolean($("vorschlag-id").value);
}

function escapeHtml(text){return String(text??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function feld(id,label,placeholder="",hinweis=""){return `<label>${label}${hinweis?`<small class="feld-hinweis">${hinweis}</small>`:""}<input id="${id}" placeholder="${placeholder}"></label>`;}

// Vier feste Felder A-D haben im Usability-Test dazu verfuehrt, alle
// vier auszufuellen, obwohl drei gereicht haetten. Sichtbar sind
// deshalb drei; weitere holt man sich einzeln dazu.
const MC_BUCHSTABEN=["A","B","C","D","E","F","G","H"];
const MC_START=3;
const mcFeldId=(buchstabe)=>"option-"+buchstabe.toLocaleLowerCase("de");

function antwortFeld(buchstabe, loeschbar=false){
  return `<div class="antwort-feld" data-antwort="${buchstabe}">${feld(mcFeldId(buchstabe),`Antwort ${buchstabe}`)}${loeschbar?`<button type="button" class="antwort-entfernen" data-entfernen="${buchstabe}" aria-label="Antwort ${buchstabe} entfernen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13M10 11v5m4-5v5"/></svg></button>`:""}</div>`;
}

function aktualisiereAntwortKnopf(){
  const knopf=$("antwort-hinzufuegen");
  if(knopf)knopf.hidden=MC_BUCHSTABEN.every((b)=>Boolean($(mcFeldId(b))));
}

// Das neue Feld wird angehaengt statt den Block neu zu zeichnen -
// sonst waeren die schon getippten Antworten wieder weg.
function fuegeAntwortHinzu(){
  const buchstabe=MC_BUCHSTABEN.find((b)=>!$(mcFeldId(b)));
  if(!buchstabe)return;
  const knopf=$("antwort-hinzufuegen");
  knopf.insertAdjacentHTML("beforebegin",antwortFeld(buchstabe,true));
  aktualisiereAntwortKnopf();
  $(mcFeldId(buchstabe)).focus();
}

function entferneAntwort(buchstabe){
  if(MC_BUCHSTABEN.indexOf(buchstabe)<MC_START)return;
  document.querySelector(`[data-antwort="${buchstabe}"]`)?.remove();
  const richtig=$("richtig");
  if(richtig)richtig.value=richtig.value.split(",").map((x)=>x.trim()).filter((x)=>x.toUpperCase()!==buchstabe).join(",");
  aktualisiereAntwortKnopf();
}
function zeichneMedium(){
  const medium=$("medium").value;
  $("medium-zusatz").innerHTML=medium==="video"?feld("medium-url","YouTube-Link")+feld("medium-ausschnitt","Ausschnitt / Situation","z. B. 07:29–08:24"):medium==="bild"?feld("medium-url","Bild-Link")+feld("medium-alt","Bildbeschreibung"):"";
}
function zeichneLoesung(antworten=MC_START){
  const typ=$("antworttyp").value;
  const ziel=$("loesung-felder");
  if(typ==="multiple_choice"||typ==="mehrfachauswahl"){
    const anzahl=Math.min(MC_BUCHSTABEN.length,Math.max(MC_START,antworten));
    const mehrfach=typ==="mehrfachauswahl";
    ziel.innerHTML=MC_BUCHSTABEN.slice(0,anzahl).map((x,i)=>antwortFeld(x,i>=MC_START)).join("")
      +'<button type="button" id="antwort-hinzufuegen" class="b-knopf-neben antwort-hinzufuegen">Weitere Antwort hinzufügen</button>'
      +feld("richtig",mehrfach?"Welche Antworten sind richtig?":"Welche Antwort ist richtig?",mehrfach?"z. B. A,C":"z. B. B",mehrfach?"Pflichtfeld. Die Buchstaben der richtigen Antworten, mit Komma getrennt.":"Pflichtfeld. Der Buchstabe der richtigen Antwort.");
    $("antwort-hinzufuegen").addEventListener("click",fuegeAntwortHinzu);
    ziel.querySelectorAll("[data-entfernen]").forEach((knopf)=>knopf.addEventListener("click",()=>entferneAntwort(knopf.dataset.entfernen)));
    aktualisiereAntwortKnopf();
  }
  else if(typ==="freitext") ziel.innerHTML='<label>Musterantwort<textarea id="musterantwort" rows="4"></textarea></label><label>Zwingende Kernaussagen / Bewertungshinweise<textarea id="bewertung" rows="4"></textarea></label>';
  else if(typ==="zahl") ziel.innerHTML=feld("zahl","Richtige Zahl")+feld("einheit","Einheit","z. B. Meter oder Sekunden")+feld("toleranz","Zulässige Toleranz","optional");
  else ziel.innerHTML='<label>Entscheidung / Spielfortsetzung<textarea id="entscheidung" rows="3"></textarea></label><label>Persönliche Strafe<textarea id="strafe" rows="2"></textarea></label><label>Ort / für wen<textarea id="ort-fuer" rows="2"></textarea></label>';
}
function loesung(){
  const typ=$("antworttyp").value;
  if(typ==="multiple_choice"||typ==="mehrfachauswahl") return {optionen:MC_BUCHSTABEN.map(x=>$(mcFeldId(x))?.value.trim()).filter(Boolean),richtig:$("richtig")?.value.trim()};
  if(typ==="freitext") return {musterantwort:$("musterantwort")?.value.trim(),bewertungshinweise:$("bewertung")?.value.trim()};
  if(typ==="zahl") return {wert:$("zahl")?.value.trim(),einheit:$("einheit")?.value.trim(),toleranz:$("toleranz")?.value.trim()};
  return {entscheidung:$("entscheidung")?.value.trim(),strafe:$("strafe")?.value.trim(),ort_und_fuer_wen:$("ort-fuer")?.value.trim()};
}
function loesungGueltig(typ,wert){
  if(typ==="multiple_choice"||typ==="mehrfachauswahl") return wert.optionen.length>=2&&Boolean(wert.richtig);
  if(typ==="freitext") return (wert.musterantwort?.length||0)>=5&&(wert.bewertungshinweise?.length||0)>=10;
  if(typ==="zahl") return Boolean(wert.wert);
  return Boolean([wert.entscheidung,wert.strafe,wert.ort_und_fuer_wen].some(Boolean));
}
function inhalt(){return {kurztitel:$("kurztitel").value.trim(),frage_text:$("fragetext").value.trim(),medium:$("medium").value,antworttyp:$("antworttyp").value,regel_nummer:$("regelnummer").value.trim()||null,medium_url:$("medium-url")?.value.trim()||null,medium_hinweis:$("medium-ausschnitt")?.value.trim()||$("medium-alt")?.value.trim()||null,loesung:loesung(),herkunft_gruppe:$("herkunft-gruppe").checked,herkunft_name:$("herkunft-gruppe").checked&&$("herkunft-name").checked};}
function herkunftAktualisieren(){
  if(!$("herkunft-gruppe").checked)$("herkunft-name").checked=false;
  $("herkunft-name").disabled=!$("herkunft-gruppe").checked||$("herkunft-gruppe").disabled;
}
$("herkunft-gruppe").addEventListener("change",herkunftAktualisieren);
function setzeMeldung(text,fehler=false){$("formular-meldung").textContent=text;$("formular-meldung").style.color=fehler?"#b91c1c":"";}

function leereFeldfehler(id){
  const feld=$(id); if(!feld)return;
  feld.classList.remove("ist-fehlerhaft");
  feld.removeAttribute("aria-invalid");
  feld.closest("label")?.querySelector(".feld-zaehler")?.remove();
}
function markiereFeldfehler(id,mindest,ist){
  const feld=$(id); if(!feld)return;
  leereFeldfehler(id);
  feld.classList.add("ist-fehlerhaft");
  feld.setAttribute("aria-invalid","true");
  const zaehler=document.createElement("span");
  zaehler.className="feld-zaehler";
  zaehler.textContent=`${ist} von ${mindest} Zeichen`;
  feld.insertAdjacentElement("afterend",zaehler);
}

async function speichern(einreichen){
  const ich=person(); if(!ich||speichert)return;
  if(art()==="regelfrage")return stelleRegelfrage(ich);
  if(istSzene())return speichereSzene(ich,einreichen);
  const body=inhalt();
  // Sagt, WELCHES Feld noch zu kurz ist und wie viel fehlt, statt alle
  // drei in einem Satz zu nennen - die Mindestlaengen stehen ausserdem
  // schon vorab an den Feldern.
  const zuKurz=[["fragetext","Die Frage selbst",10,body.frage_text.length],
    ["begruendung","Warum ist diese Lösung richtig?",40,$("begruendung").value.trim().length],
    ["beleg","Beleg / Quelle",20,$("beleg").value.trim().length]].find(([,,mindest,ist])=>ist<mindest);
  if(zuKurz){markiereFeldfehler(zuKurz[0],zuKurz[2],zuKurz[3]);setzeMeldung("Bitte prüfe das rot markierte Feld.",true);$(zuKurz[0]).focus();return;}
  if(body.medium!=="text"&&!body.medium_url){setzeMeldung("Bitte das Bild oder Video verlinken.",true);return;}
  if(!loesungGueltig(body.antworttyp,body.loesung)){setzeMeldung("Bitte die zum Antworttyp gehörende Lösung vollständig ausfüllen.",true);return;}
  setzeSpeicherzustand(true);
  setzeMeldung("Wird gespeichert …");
  try{
  const {data,error}=await rpc.rpc("schiri_fragenvorschlag_speichern",{p_schiedsrichter_id:ich.id,p_pin:ich.pin,p_inhalt:body,p_begruendung:$("begruendung").value.trim(),p_beleg:$("beleg").value.trim(),p_vorschlag_id:$("vorschlag-id").value||null,p_einreichen:einreichen});
  if(!error&&typeof data==="string"){$("vorschlag-id").value=data;$("vorschlag-ziel").disabled=true;}
  if(error){setzeMeldung("Speichern fehlgeschlagen: "+error.message,true);return;}
  await ladeListe();
  if(einreichen){zeigeErfolg();return;}
  setzeMeldung("");
  const dialog=$("entwurf-bestaetigung");
  if(typeof dialog?.showModal==="function")dialog.showModal();
  else dialog?.setAttribute("open","");
  }finally{setzeSpeicherzustand(false);}
}

async function stelleRegelfrage(ich){
  const text=$("regelfrage-text").value.trim();
  if(text.length<REGELFRAGE_MIN){markiereFeldfehler("regelfrage-text",REGELFRAGE_MIN,text.length);setzeMeldung("Bitte schreib deine Frage auf.",true);$("regelfrage-text").focus();return;}
  setzeSpeicherzustand(true);
  setzeMeldung("Wird gesendet …");
  try{
    const {data,error}=await rpc.rpc("schiri_regelfrage_stellen",{p_schiedsrichter_id:ich.id,p_pin:ich.pin,p_text:text,p_vorschlag_id:$("vorschlag-id").value||null});
    if(error||typeof data!=="string"){setzeMeldung("Deine Frage konnte nicht gesendet werden. Bitte versuche es erneut.",true);return;}
    $("vorschlag-id").value=data;
    await ladeListe();
    zeigeErfolg();
  }finally{setzeSpeicherzustand(false);}
}

async function speichereSzene(ich,einreichen){
  const eingabe=szenenVorschlag(szenenFelder());
  if(eingabe.fehler){setzeMeldung(eingabe.fehler,true);$(eingabe.feld).focus();return;}
  const ursprungsId=$("vorschlag-id").value;
  setzeSpeicherzustand(true);
  setzeMeldung("Wird gespeichert …");
  try{
    const {data,error}=await rpc.rpc("schiri_szenenvorschlag_speichern",{
      p_schiedsrichter_id:ich.id,p_pin:ich.pin,...eingabe,p_vorschlag_id:ursprungsId||null,p_einreichen:einreichen});
    if(error||typeof data!=="string"){
      setzeMeldung("Szene konnte nicht gespeichert werden. Bitte versuche es erneut.",true);return;
    }
    $("vorschlag-id").value=data;
    await ladeListe();
    if(einreichen){zeigeErfolg();return;}
    setzeMeldung("");
    const dialog=$("entwurf-bestaetigung");
    if(typeof dialog?.showModal==="function")dialog.showModal();else dialog?.setAttribute("open","");
  }finally{
    setzeSpeicherzustand(false);
  }
}

// Nach dem Einreichen stand frueher das komplette Formular unveraendert
// weiter da und nur eine kleine Zeile meldete den Erfolg - im
// Usability-Test wusste die Person weder, ob es geklappt hat, noch was
// sie jetzt tun soll. Das Formular weicht deshalb einer Bestaetigung
// mit den sichtbaren Anschlusswegen; die Liste "Meine Vorschlaege"
// daneben bleibt stehen und zeigt den frischen Stand "Eingereicht".
function zeigeErfolg(){
  setzeMeldung("");
  $("vorschlag-erfolg-titel").textContent=istSzene()?"Deine Szene liegt jetzt beim Obmann":"Deine Frage liegt jetzt beim Obmann";
  $("vorschlag-formular").hidden=true;
  $("versionen-bereich").hidden=true;
  $("vorschlag-erfolg").hidden=false;
  $("vorschlag-erfolg").focus({preventScroll:true});
  window.scrollTo({top:0,behavior:"smooth"});
}

function verbergeErfolg(){
  $("vorschlag-erfolg").hidden=true;
  $("vorschlag-formular").hidden=false;
}

function statusName(v){const s=istRegelfrage(v)?regelfrageStatus(v):v.status;return statusText[s]||s;}
async function ladeListe(){
  const ich=person(); const {data,error}=await rpc.rpc("schiri_fragenvorschlaege_liste",{p_schiedsrichter_id:ich.id,p_pin:ich.pin});
  if(error){$("vorschlag-liste").innerHTML="<p>Vorschläge konnten nicht geladen werden.</p>";return;}
  aktuelleVorschlaege=Array.isArray(data)?data:[];
  $("vorschlag-liste").innerHTML=aktuelleVorschlaege.length?aktuelleVorschlaege.map(v=>`<button class="vorschlag-eintrag" data-id="${v.id}"><strong>${escapeHtml(v.frage_text)}</strong><span class="status">${statusName(v)}</span>${v.rueckmeldung_obmann?`<span>${escapeHtml(v.rueckmeldung_obmann)}</span>`:""}</button>`).join(""):"<p>Noch keine Vorschläge.</p>";
  document.querySelectorAll(".vorschlag-eintrag").forEach(b=>b.addEventListener("click",()=>oeffne(b.dataset.id)));
}
function fuelle(detail){
  if(detail.inhalt?.nur_frage===true){
    verbergeErfolg();
    $("vorschlag-id").value=detail.id;
    $("regelfrage-text").value=detail.inhalt.frage_text||"";
    zielSetzen("regelfrage",true);
    const offen=detail.status==="aenderung_erbeten";
    $("regelfrage-text").disabled=$("einreichen").disabled=!offen;
    $("einreichen").hidden=!offen;
    const stand=statusText[regelfrageStatus(detail)]||detail.status;
    setzeMeldung(detail.rueckmeldung_obmann?`${stand}: ${detail.rueckmeldung_obmann}`:`Status: ${stand}`);
    return;
  }
  if(detail.inhalt?.ziel!=="entscheiden"){
    zielSetzen("wochenquiz",true);
    fuelleWochenquiz(detail);
    return;
  }
  verbergeErfolg();
  const x=detail.inhalt;
  $("vorschlag-id").value=detail.id;
  $("szene-partie").value=x.partie||"";$("szene-stichwort").value=x.stichwort||"";
  $("szene-link").value=x.medium_url||"";$("szene-ausschnitt").value=x.medium_hinweis||"";
  $("szene-notiz").value=detail.begruendung||"";
  zielSetzen("entscheiden",true);
  const editierbar=["entwurf","aenderung_erbeten"].includes(detail.status);
  document.querySelectorAll("#szene-felder input,#szene-felder textarea,#entwurf-speichern,#einreichen").forEach(el=>el.disabled=!editierbar);
  setzeMeldung(editierbar?(detail.rueckmeldung_obmann||""):`Status: ${statusText[detail.status]||detail.status}. Dieser Stand ist schreibgeschützt.`);
}
function fuelleWochenquiz(detail){verbergeErfolg();const x=detail.inhalt||{};$("herkunft-gruppe").checked=x.herkunft_gruppe===true;$("herkunft-name").checked=x.herkunft_gruppe===true&&x.herkunft_name===true;$("vorschlag-id").value=detail.id;$("kurztitel").value=x.kurztitel||"";$("fragetext").value=x.frage_text||"";$("medium").value=x.medium||"text";$("antworttyp").value=x.antworttyp||"multiple_choice";$("regelnummer").value=x.regel_nummer||"";zeichneMedium();zeichneLoesung((x.loesung?.optionen||[]).length);if($("medium-url"))$("medium-url").value=x.medium_url||"";if($("medium-ausschnitt"))$("medium-ausschnitt").value=x.medium_hinweis||"";if($("medium-alt"))$("medium-alt").value=x.medium_hinweis||"";const l=x.loesung||{};MC_BUCHSTABEN.forEach((b,i)=>{const f=$(mcFeldId(b));if(f)f.value=l.optionen?.[i]||"";});if($("richtig"))$("richtig").value=l.richtig||"";if($("musterantwort"))$("musterantwort").value=l.musterantwort||"";if($("bewertung"))$("bewertung").value=l.bewertungshinweise||"";if($("zahl"))$("zahl").value=l.wert||"";if($("einheit"))$("einheit").value=l.einheit||"";if($("toleranz"))$("toleranz").value=l.toleranz||"";if($("entscheidung"))$("entscheidung").value=l.entscheidung||"";if($("strafe"))$("strafe").value=l.strafe||"";if($("ort-fuer"))$("ort-fuer").value=l.ort_und_fuer_wen||"";$("begruendung").value=detail.begruendung||"";$("beleg").value=detail.beleg||"";const editierbar=["entwurf","aenderung_erbeten"].includes(detail.status);document.querySelectorAll("#vorschlag-formular input,#vorschlag-formular select,#vorschlag-formular textarea,#vorschlag-formular button").forEach(el=>el.disabled=!editierbar);herkunftAktualisieren();setzeMeldung(editierbar?(detail.rueckmeldung_obmann||""):`Status: ${statusText[detail.status]||detail.status}. Dieser Stand ist schreibgeschützt.`);}
async function oeffne(id){$("einreichen").hidden=false;const ich=person();if(!ich||speichert)return;const [{data:d},{data:v}]=await Promise.all([rpc.rpc("schiri_fragenvorschlag_details",{p_schiedsrichter_id:ich.id,p_pin:ich.pin,p_vorschlag_id:id}),rpc.rpc("schiri_fragenvorschlag_versionen",{p_schiedsrichter_id:ich.id,p_pin:ich.pin,p_vorschlag_id:id})]);if(speichert||person()?.id!==ich.id)return;const detail=Array.isArray(d)?d[0]:d;if(!detail)return;fuelle(detail);zeichneVersionen(Array.isArray(v)?v:[]);window.scrollTo({top:0,behavior:"smooth"});}
function zeichneVersionen(versionen){const bereich=$("versionen-bereich");bereich.hidden=!versionen.length;$("versionen-liste").innerHTML=versionen.map((v,i)=>{const vor=versionen[i+1];const a=v.inhalt||{},b=vor?.inhalt||{};const geaendert=[];if(vor&&a.frage_text!==b.frage_text)geaendert.push("Fragestellung");if(vor&&JSON.stringify(a.loesung)!==JSON.stringify(b.loesung))geaendert.push("Lösung");if(vor&&v.begruendung!==vor.begruendung)geaendert.push("Begründung");if(vor&&v.beleg!==vor.beleg)geaendert.push("Beleg");return `<div class="version"><strong>Version ${v.version} · ${v.bearbeiter==="obmann"?"vom Obmann":"von dir"}</strong>${geaendert.length?`<div class="geaendert">Geändert: ${geaendert.join(", ")}</div>`:""}<details><summary>Stand ansehen</summary><p><b>Frage:</b> ${escapeHtml(a.frage_text)}</p>${v.begruendung?`<p><b>Begründung:</b> ${escapeHtml(v.begruendung)}</p>`:""}${v.beleg?`<p><b>Beleg:</b> ${escapeHtml(v.beleg)}</p>`:""}</details></div>`}).join("");}
function neu(){if(speichert)return;verbergeErfolg();$("vorschlag-formular").reset();$("vorschlag-id").value="";document.querySelectorAll("#vorschlag-formular input,#vorschlag-formular select,#vorschlag-formular textarea,#vorschlag-formular button").forEach(el=>el.disabled=false);$("einreichen").hidden=false;leereFeldfehler("regelfrage-text");zielSetzen(startArt());herkunftAktualisieren();zeichneMedium();zeichneLoesung();setzeMeldung("");$("versionen-bereich").hidden=true;}

$("medium").addEventListener("change",zeichneMedium);$("antworttyp").addEventListener("change",()=>zeichneLoesung());$("vorschlag-formular").addEventListener("submit",e=>{e.preventDefault();speichern(true)});$("entwurf-speichern").addEventListener("click",()=>speichern(false));$("neuer-vorschlag").addEventListener("click",neu);
$("vorschlag-ziel").addEventListener("change",()=>{zielSetzen(art());setzeMeldung("");});
["szene-partie","szene-stichwort"].forEach(id=>$(id).addEventListener("input",titelAktualisieren));
$("entwurf-ok").addEventListener("click",()=>{const dialog=$("entwurf-bestaetigung");if(typeof dialog.close==="function")dialog.close();else dialog.removeAttribute("open");});
["fragetext","begruendung","beleg","regelfrage-text"].forEach((id)=>$(id).addEventListener("input",()=>leereFeldfehler(id)));
$("erfolg-neue-frage").addEventListener("click",()=>{neu();$("ziel-"+art()).focus();});
if(person()){
  $("vorschlag-inhalt").hidden=false;
  neu();
  ladeListe().then(()=>{
    const id=new URLSearchParams(location.search).get("vorschlag");
    if(id&&/^[0-9a-f-]{36}$/i.test(id))void oeffne(id);
  });
}else{$("vorschlag-zugang").hidden=false;}
