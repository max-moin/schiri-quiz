import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { fortschrittsBalken, gespeicherteSzenen } from "../src/website/szenencheck-ablauf.js";
const code=readFileSync(new URL("../src/website/szenencheck-seite.js",import.meta.url),"utf8").replace(/^import .*;\n/gm,"");
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function browser(antworten, query = "") {
  const request=[], events={};
  let spiel;
  const status={textContent:"",classList:{toggle(){}}};
  const root={innerHTML:"",querySelector(sel){if(sel==="[data-status]") return status;},addEventListener(name,fn){events[name]=fn;}};
  runInNewContext(code,{
    document:{getElementById:()=>root},
    DATENBANK:{adresse:"https://example.invalid",oeffentlicherSchluessel:"test"},
    starteSzenenSpiel: optionen => { spiel = optionen; return { schliessen() {} }; },
    szenenVideo: () => null,
    bildschirmHinweis: () => "",
    fortschrittsBalken, gespeicherteSzenen,
    SchiriAnmeldung:{erstelleAnmeldung:()=>({abonniere(fn){fn({id:"m",pin:"x"});}})},
    SchiriLoginDialog:{erstelleLoginDialog:()=>({})},
    fetch:async(_,{body})=>{request.push(JSON.parse(body));const [status,data]=antworten.shift();return {ok:status===200,status,json:async()=>data};},
    URL,Intl, location: { href: "https://example.invalid/szenencheck.html" + query },
  });
  await tick();
  return {request,root,status,get spiel(){return spiel;},async click(action){ await events.click({target:{closest:()=>({dataset:{action}})}}); await tick(); }};
}
const scene={id:"s",titel:"Szenentitel",art:"pfiff",privat:true,start:0,ende:5};
const stand=phase=>({phase,id:"r",titel:"Runde",schluss:"2026-12-01T10:00:00Z",szenen:[scene],stimmen:{},recap:{},archiv:[]});
test("Vereinslogin öffnet ohne Pilotcode; eine Vorschau sendet nur Teststimmen",async()=>{
  const b=await browser([[200,stand("test")],[200,{ok:true}]]);
  assert.equal(b.request[0].aktion,"v2-laden");
  assert.ok(!("code" in b.request[0]));
  assert.match(b.root.innerHTML,/Testvorschau/);
  assert.doesNotMatch(b.root.innerHTML,/Rundenstatistik/);
  await b.click("starten");
  await b.spiel.speichern(scene, {enthaltung:true});
  assert.equal(b.request[1].aktion,"v2-stimme");
  assert.equal(b.request[1].test,true);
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
  daten.szenen=[{...scene,feld:"Text",quelle:"https://www.dfb.de/"}];
  daten.recap={s:[{antwort:{pfiff:"foul"},anzahl:2}]};
  const rueckblick=await browser([[200,daten]]);
  assert.match(rueckblick.root.innerHTML,/<meter[^>]*value="2"/);
  assert.match(rueckblick.root.innerHTML,/href="https:\/\/www.dfb.de\/"/);
  daten.szenen[0].quelle="javascript:alert(1)";
  const unsafe=await browser([[200,daten]]);
  assert.doesNotMatch(unsafe.root.innerHTML,/javascript:/);
});
