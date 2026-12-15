import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { fortschrittsBalken, gespeicherteSzenen } from "../src/website/szenencheck-ablauf.js";
import { anteil, antwortText, auswertungsdaten } from "../src/website/szenencheck-auswertung.js";
const code=readFileSync(new URL("../src/website/szenencheck-seite.js",import.meta.url),"utf8").replace(/^import .*;\n/gm,"");
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function browser(antworten, query = "", now = Date.parse("2026-12-01T09:00:00Z")) {
  const request=[], events={};
  let spiel, timer;
  const status={textContent:"",classList:{toggle(){}}};
  const root={innerHTML:"",querySelector(sel){if(sel==="[data-status]") return status;},addEventListener(name,fn){events[name]=fn;}};
  runInNewContext(code,{
    document:{getElementById:()=>root},
    DATENBANK:{adresse:"https://example.invalid",oeffentlicherSchluessel:"test"},
    starteSzenenSpiel: optionen => { spiel = optionen; return { schliessen() {} }; },
    szenenVideo: () => null,
    bildschirmHinweis: () => "",
    fortschrittsBalken, gespeicherteSzenen, anteil, antwortText, auswertungsdaten,
    SchiriAnmeldung:{erstelleAnmeldung:()=>({abonniere(fn){fn({id:"m",pin:"x"});}})},
    SchiriLoginDialog:{erstelleLoginDialog:()=>({})},
    Date: class extends Date { static now() { return now; } },
    setTimeout: (callback, inMs) => { timer = { callback, at: now+inMs }; return timer; },
    clearTimeout: handle => { if (handle === timer) timer = null; },
    fetch:async(_,{body})=>{request.push(JSON.parse(body));const [status,data]=antworten.shift();return {ok:status===200,status,json:async()=>data};},
    URL,Intl, location: { href: "https://example.invalid/szenencheck.html" + query },
  });
  await tick();
  return {request,root,status,get spiel(){return spiel;},async click(action, position){ await events.click({target:{closest:()=>({dataset:{action,position}})}}); await tick(); },
    async springe(ms){ now += ms; if (timer?.at <= now) { const f = timer.callback; timer = null; f(); await tick(); } }};
}
const scene={id:"s",titel:"Szenentitel",art:"pfiff",privat:true,start:0,ende:5};
const stand=phase=>({phase,id:"r",titel:"Runde",schluss:"2026-12-01T10:00:00Z",szenen:[scene],stimmen:{},recap:{},archiv:[]});
test("Vereinslogin öffnet ohne Pilotcode; eine Vorschau sendet nur Teststimmen",async()=>{
  const b=await browser([[200,stand("test")],[200,{ok:true}]]);
  assert.equal(b.request[0].aktion,"v2-laden");
  assert.ok(!("code" in b.request[0]));
  assert.match(b.root.innerHTML,/Testvorschau/);
  assert.doesNotMatch(b.root.innerHTML,/Rundenübersicht/);
  await b.click("starten");
  await b.spiel.speichern(scene, {enthaltung:true});
  assert.equal(b.request[1].aktion,"v2-stimme");
  assert.equal(b.request[1].test,true);
});
test("Namen erscheinen nur im erlaubten Rückblick und werden nach Ablauf entfernt", async () => {
  const d = {...stand("recap"), auswertung_bis:"2026-12-01T09:01:00Z",
    einzelantworten:[{name:"<Tester>",szene:"s",antwort:{pfiff:"foul"}}]};
  const standard=await browser([[200, d]]);
  await standard.click("szene","0");
  assert.doesNotMatch(standard.root.innerHTML,/&lt;Tester&gt;/);
  const freigegeben=await browser([[200,{...d,namen_anzeigen:true}],[200,{phase:"beendet",archiv:[]}]]);
  assert.doesNotMatch(freigegeben.root.innerHTML,/&lt;Tester&gt;/);
  await freigegeben.click("szene","0");
  assert.match(freigegeben.root.innerHTML,/&lt;Tester&gt;/);
  await freigegeben.springe(60200);
  assert.doesNotMatch(freigegeben.root.innerHTML,/&lt;Tester&gt;/);
  assert.match(freigegeben.root.innerHTML,/Auswertungsfenster dieser Runde ist beendet/);
});
test("Der Rundenfortschritt zählt nur gespeicherte Antworten dieser Runde", async()=>{
  const daten=stand("offen");
  daten.stimmen={fremd:{pfiff:"foul"}};
  const offen=await browser([[200,daten]]);
  assert.match(offen.root.innerHTML,/<progress[^>]*value="0" max="1"/);
  assert.match(offen.root.innerHTML,/Runde starten/);
  daten.stimmen.s={enthaltung:true};
  const fertig=await browser([[200,daten]]);
  assert.match(fertig.root.innerHTML,/<progress[^>]*value="1" max="1"/);
  assert.match(fertig.root.innerHTML,/data-action="starten">Deine Entscheidungen/);
});
test("Keine Pilotcode-Sperre im normalen Modus, alter Weg nur per ausdrücklicher URL",async()=>{
  const explicit=await browser([[200,{phase:"pilot"}]]);
  assert.doesNotMatch(explicit.root.innerHTML,/name="code"/);
  const legacy=await browser([[400,{fehler:"anfrage"}]]);
  assert.doesNotMatch(legacy.root.innerHTML,/name="code"/);
  const normal=await browser([[200,{phase:"leer"}]]);
  assert.match(normal.root.innerHTML,/noch keine Runde/);
  const old=await browser([],"?pilot=1");
  assert.match(old.root.innerHTML,/name="code"/);
  const denied=await browser([[403,{fehler:"zugang"}]]);
  assert.doesNotMatch(denied.root.innerHTML,/name="code"/);
});
test("Pause blendet Clips aus; Statistik und Quellen erst im Rückblick",async()=>{
  const pause=await browser([[200,{phase:"pausiert",id:"r",archiv:[]}]]);
  assert.match(pause.root.innerHTML,/pausiert/);
  assert.doesNotMatch(pause.root.innerHTML,/data-video/);
  const daten=stand("recap");
  daten.szenen=[{...scene,feld:"Text",quelle:"https://www.dfb.de/"},{...scene,id:"t",titel:"Zweite Szene"}];
  daten.recap={s:[{antwort:{pfiff:"foul"},anzahl:2}]};
  const rueckblick=await browser([[200,daten]]);
  assert.match(rueckblick.root.innerHTML,/Rundenübersicht/);
  assert.match(rueckblick.root.innerHTML,/Abgaben gesamt<\/dt><dd>2/);
  assert.doesNotMatch(rueckblick.root.innerHTML,/data-video/);
  await rueckblick.click("szene","0");
  assert.match(rueckblick.root.innerHTML,/data-video/);
  assert.match(rueckblick.root.innerHTML,/data-farbe="foul"/);
  assert.match(rueckblick.root.innerHTML,/100<small> %/);
  assert.match(rueckblick.root.innerHTML,/<details[^>]*><summary>Einordnung<\/summary>/);
  assert.match(rueckblick.root.innerHTML,/href="https:\/\/www.dfb.de\/"/);
  await rueckblick.click("weiter");
  assert.match(rueckblick.root.innerHTML,/Zweite Szene/);
  assert.match(rueckblick.root.innerHTML,/Keine Abgaben/);
  await rueckblick.click("rundenuebersicht");
  assert.doesNotMatch(rueckblick.root.innerHTML,/data-video/);
  daten.szenen[0].quelle="javascript:alert(1)";
  const unsafe=await browser([[200,daten]]);
  await unsafe.click("szene","0");
  assert.doesNotMatch(unsafe.root.innerHTML,/javascript:/);
});

test("Kombi-Auswertung zählt Pfiff und Karte getrennt mit gemeinsamem Nenner",()=>{
  const {gesamt,gruppen} = auswertungsdaten([
    {antwort:{pfiff:"foul",karte:"gelb"},anzahl:4},
    {antwort:{pfiff:"foul",karte:"gelb_rot"},anzahl:3},
    {antwort:{pfiff:"weiterspielen",karte:"keine"},anzahl:2},
    {antwort:{enthaltung:true},anzahl:1},
  ],{pfiff:"foul",karte:"gelb_rot"});
  assert.equal(gesamt,10);
  assert.deepEqual(gruppen.map(([titel,werte])=>[titel,werte.map(({farbe,n,eigen})=>[farbe,n,eigen])]),[
    ["Pfiff",[["foul",7,true],["weiterspielen",2,false]]],
    ["Karte",[["gelb",4,false],["gelb_rot",3,true],["keine",2,false]]],
    ["",[["enthaltung",1,false]]],
  ]);
  assert.equal(anteil(3,10),30);
});

test("Keine leeren Enthaltungskacheln und kein fremder Freitext in der Verteilung",()=>{
  const {gesamt,gruppen} = auswertungsdaten([
    {antwort:{text:"Nur für mich"},anzahl:2},
    {antwort:{},anzahl:3},
    {antwort:{enthaltung:true},anzahl:0},
  ]);
  assert.equal(gesamt,5);
  assert.equal(gruppen[0][1].length,1);
  assert.equal(gruppen[0][1][0].label,"Freitext abgegeben");
  assert.equal(antwortText(undefined),"Keine Abgabe");
  assert.equal(antwortText({enthaltung:true}),"Nicht beurteilbar");
});
