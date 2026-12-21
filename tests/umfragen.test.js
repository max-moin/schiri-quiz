import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { abschnitte, normalisiereAntwort, normalisiereTerminangaben, tage, version, zeitVerschieben } from "../src/shared/stimmungsbild.js";
import { sichereUmfrageAnfrage } from "../server/umfragen-handler.js";
import dispatcher from "../api/website-feedback.js";
import * as stimmungsbild from "../src/shared/stimmungsbild.js";

const probe = () => ({
  konflikte:["Mittwoch"], tier:{Montag:"A",Dienstag:"A",Donnerstag:"B",Freitag:"E"},
  start:[960,1035], frequenz:5, quiz:4, verein:"na", quizAnzahl:"Genau richtig", vorstandIdee:"  Mehr Rückhalt  ",
});

async function zeitenTestBrowser({antwortAufSpeichern, zeitstandOffen = true} = {}) {
  const code = readFileSync(new URL("../src/website/umfragen-seite.js", import.meta.url), "utf8")
    .replace(/^import .*;$/gm, "");
  const handlers = {}, knoten = new Map(), anfragen = [];
  const zeiten = {konflikte:["Mittwoch"], tier:{Montag:"A",Dienstag:"B",Donnerstag:"C",Freitag:"E"},
    start:[1020,1200], sperrzeiten:{Dienstag:[[1140,1200]]}};
  const root = {
    innerHTML: "",
    addEventListener(name, fn) { handlers[name] = fn; },
    querySelectorAll: () => [],
    querySelector(sel) {
      if (!knoten.has(sel)) knoten.set(sel, {focus(){}, setAttribute(){}, toggleAttribute(){}, options:[], style:{}});
      return knoten.get(sel);
    },
  };
  const browser = {
    SchiriAnmeldung: {erstelleAnmeldung: () => ({ abonniere(fn) {
      fn({id:"822df5eb-0755-4c9a-b59c-2f06abbe04c8",pin:"1234"});
    } })},
    SchiriLoginDialog: {erstelleLoginDialog: () => ({})},
  };
  const fetchVersuch = async (_url, request) => {
    const body = JSON.parse(request.body);
    anfragen.push(body);
    if (body.aktion === "status") return {ok:true,json:async()=>({stand:"fertig"})};
    if (body.aktion === "zeitstand") return {ok:true,json:async()=>({stand:"fertig",zeiten:zeitstandOffen ? zeiten : undefined})};
    if (body.aktion === "zeiten_aendern") {
      return typeof antwortAufSpeichern === "function" ? antwortAufSpeichern() : {ok:true,json:async()=>({stand:"fertig",gespeichert:true})};
    }
    throw new Error("Unerwartete Aktion: " + body.aktion);
  };
  new Function("document","location","globalThis","DATENBANK","fetch",...Object.keys(stimmungsbild),code)(
    {querySelector:()=>root}, {hostname:"localhost",search:""}, browser, {}, fetchVersuch, ...Object.values(stimmungsbild));
  await new Promise(resolve=>setImmediate(resolve));
  return {
    root, zeiten, anfragen,
    status:()=>knoten.get("[data-status]")?.textContent,
    klick:async aktion=>handlers.click({target:{closest:()=>({dataset:{aktion}})}}),
    fruehestens:minuten=>handlers.change({target:{dataset:{startauswahl:"0"},value:String(minuten)}}),
  };
}

test("gespeicherte Umfrage: Zeiten separat bearbeiten und ausschließlich Zeiten senden", async () => {
  const b = await zeitenTestBrowser();
  assert.match(b.root.innerHTML, /Zeiten bearbeiten/);
  await b.klick("zeiten-bearbeiten");
  assert.match(b.root.innerHTML, /Abschnitt 1 von 3/);
  assert.doesNotMatch(b.root.innerHTML, /data-text=/);
  await b.klick("weiter");
  await b.klick("weiter");
  b.fruehestens(1065);
  assert.match(b.root.innerHTML, /Zeiten speichern/);
  await b.klick("zeiten-speichern");
  assert.deepEqual(b.anfragen.map(a=>a.aktion), ["status","zeitstand","zeiten_aendern"]);
  const req = b.anfragen.at(-1);
  assert.equal(Object.hasOwn(req,"antwort"), false);
  assert.deepEqual(req.zeiten, {...b.zeiten,start:[1065,1200]});
  assert.match(b.root.innerHTML, /anderen Antworten sind unverändert/);
});

test("Abbruch setzt lokale Zeitänderung zurück und sendet nichts", async () => {
  const b = await zeitenTestBrowser();
  await b.klick("zeiten-bearbeiten"); await b.klick("weiter"); await b.klick("weiter");
  b.fruehestens(1065);
  await b.klick("zeiten-verwerfen");
  assert.match(b.root.innerHTML, /Zeiten bearbeiten/);
  assert.deepEqual(b.anfragen.map(a=>a.aktion), ["status","zeitstand"]);
  await b.klick("zeiten-bearbeiten"); await b.klick("weiter"); await b.klick("weiter");
  await b.klick("zeiten-speichern");
  assert.deepEqual(b.anfragen.at(-1).zeiten, b.zeiten);
});

test("Fristablauf blendet Änderung aus; Netzfehler lässt Entwurf und Wiederholung zu", async () => {
  const geschlossen = {ok:true,json:async()=>({stand:"fertig",gespeichert:false})};
  const vorbei = await zeitenTestBrowser({zeitstandOffen:false});
  assert.doesNotMatch(vorbei.root.innerHTML, /Zeiten bearbeiten/);
  let versuch = 0;
  const b = await zeitenTestBrowser({antwortAufSpeichern:()=>{
    if (versuch++ === 0) return {ok:false,json:async()=>({fehler:"server"})};
    return geschlossen;
  }});
  await b.klick("zeiten-bearbeiten"); await b.klick("weiter"); await b.klick("weiter");
  b.fruehestens(1065);
  await b.klick("zeiten-speichern");
  assert.match(b.status(), /gerade nicht erreichbar/);
  assert.match(b.root.innerHTML, /Zeiten speichern/);
  await b.klick("zeiten-speichern");
  assert.deepEqual(b.anfragen.at(-1).zeiten.start, [1065,1200]);
  assert.match(b.root.innerHTML, /bisherige Rückmeldung bleibt gespeichert/);
  assert.doesNotMatch(b.root.innerHTML, /Zeiten bearbeiten/);
});

test("Korrektur akzeptiert und normalisiert ausschließlich die Terminangaben", () => {
  const v = {...probe(), start:[1020,1200], sperrzeiten:{Dienstag:[[1080,1140],[1140,1200]]}};
  const p = sichereUmfrageAnfrage({version,aktion:"zeiten_aendern",person:"822df5eb-0755-4c9a-b59c-2f06abbe04c8",pin:"1234",
    zeiten:{...v,frequenz:0,felder:[{text:"nicht übernehmen"}]}, antwort:{manipuliert:true}});
  assert.deepEqual(Object.keys(p),["aktion","person","pin","zeiten"]);
  assert.deepEqual(p.zeiten,{konflikte:v.konflikte,tier:v.tier,start:v.start,sperrzeiten:{Dienstag:[[1080,1200]]}});
  assert.equal(normalisiereTerminangaben({...v,start:[1200,1020]}),null);
  assert.equal(normalisiereTerminangaben({...v,sperrzeiten:{Mittwoch:[[1080,1200]]}}),null);
});
test("gleiche Tiers möglich, E bleibt möglich, feste Konflikte nicht mitbewertet", () => {
  const p=probe();
  assert.equal(normalisiereAntwort(p).tier.Freitag,"E");
  assert.equal(normalisiereAntwort({...p,konflikte:undefined}),null);
  assert.equal(normalisiereAntwort({...p,konflikte:["Dienstag","Dienstag"]}),null);
  assert.equal(normalisiereAntwort({...p,tier:{...p.tier,Mittwoch:"E"}}),null);
  assert.equal(normalisiereAntwort({...p,tier:{...p.tier,Freitag:"F"}}),null);
  assert.equal(normalisiereAntwort({...p,tier:{Montag:"A"}}),null);
});
test("Startfenster rastet viertelstündlich, kreuzt nie und das Ende wird nicht als Start gespeichert", () => {
  assert.deepEqual(zeitVerschieben([1020,1200],1,1037),[1020,1035]);
  assert.deepEqual(zeitVerschieben([1020,1035],0,1090),[1035,1035]);
  assert.deepEqual(zeitVerschieben([1020,1035],1,1010),[1020,1020]);
  assert.deepEqual(zeitVerschieben([1020,1035],1,1260),[1020,1200]);
  assert.equal(normalisiereAntwort({...probe(),start:[960,1034]}),null);
  assert.equal(normalisiereAntwort({...probe(),start:[1035,960]}),null);
});
test("neuer und bisheriger Vertrag bleiben lesbar; der Server speichert normalisierte Sperren pro Tag", () => {
  const alt=probe();
  assert.equal(normalisiereAntwort(alt).sperrzeiten,undefined);
  assert.equal(normalisiereAntwort({...alt,start:[1020,1200]}),null);
  const p={...alt,start:[1020,1200],sperrzeiten:{Dienstag:[[1200,1320]],Montag:[[1140,1170],[1080,1140]]}};
  const body={version,aktion:"abgeben",person:"822df5eb-0755-4c9a-b59c-2f06abbe04c8",pin:"1234",antwort:p};
  assert.deepEqual(sichereUmfrageAnfrage(body).antwort.sperrzeiten,{Dienstag:[[1200,1320]],Montag:[[1080,1170]]});
  assert.equal(sichereUmfrageAnfrage(body).antwort.tier.Dienstag,"A");
  assert.equal(normalisiereAntwort({...p,start:[960,1200]}),null);
  for(const sperrzeiten of [null,[],{Sonntag:[[1080,1200]]},{Mittwoch:[[1080,1200]]},
    {Dienstag:[[1200,1200]]},{Dienstag:[[null,1320]]},{Dienstag:[[1199,1320]]},{Dienstag:[[1200,1335]]}])
    assert.equal(normalisiereAntwort({...p,sperrzeiten}),null);
});
test("Likert enthält eine echte Mitte und getrennte nicht bewertbare Antworten", () => {
  const felder=normalisiereAntwort(probe()).felder;
  assert.equal(felder.find(f=>f.key==="quiz").wert,4);
  assert.equal(felder.find(f=>f.key==="verein").wert,undefined);
  assert.equal(felder.find(f=>f.key==="verein").text,"Kann ich nicht beurteilen");
  assert.equal(felder.find(f=>f.key==="vorstandIdee").text,"Mehr Rückhalt");
  assert.equal(normalisiereAntwort({...probe(),quiz:0}),null);
});
test("Rhythmus und Menge sind getrennt, keine widersprüchliche Unterstützungswahl", () => {
  const felder=abschnitte.flatMap(a=>a.felder);
  assert.ok(felder.some(f=>f.key==="quizOft"));
  assert.ok(felder.some(f=>f.key==="quizAnzahl"));
  assert.ok(felder.some(f=>f.key==="treffExtern") && felder.some(f=>f.key==="hrtExtern"));
  assert.equal(normalisiereAntwort({...probe(),hilfe:["Mir fehlt gerade nichts","Einfachere Abrechnung"]}),null);
});
test("der Server akzeptiert keine vom Mitglied behauptete Identität, Rolle oder Clubzuordnung", () => {
  const mitglied={version,aktion:"abgeben",person:"822df5eb-0755-4c9a-b59c-2f06abbe04c8",pin:"1234",antwort:probe()};
  const eingabe=sichereUmfrageAnfrage({...mitglied,verein:"fremd",rolle:"admin",schluessel:"A".repeat(43),name:"Fremder Name"});
  assert.deepEqual(Object.keys(eingabe),["aktion","person","pin","antwort"]);
  assert.equal(sichereUmfrageAnfrage({...mitglied,version:"falscher-vertrag"}),null);
  assert.equal(sichereUmfrageAnfrage({...mitglied,aktion:"obmann-stand",schluessel:"1234"}),null);
  assert.equal(sichereUmfrageAnfrage({...mitglied,antwort:{tier:Object.fromEntries(tage.map(t=>[t,"E"]))}}),null);
});
test("öffentliche Altlinks bieten keinen Probe-Fragebogen; nur lokal ist Vorschau möglich", () => {
  const js=readFileSync(new URL("../src/website/umfragen-seite.js",import.meta.url),"utf8");
  assert.match(js,/willVorschau \? null : globalThis\.SchiriAnmeldung/);
  assert.match(js,/if \(vorschau\) \{ stand="fertig"; antwort=leer\(\); refresh\(\); return; \}/);
  const rendere = (hostname, search) => {
    const root = { innerHTML:"", addEventListener(){}, querySelectorAll(){return [];} };
    let logins = 0;
    const browser = {
      SchiriAnmeldung: { erstelleAnmeldung: () => {logins++; return { abonniere: cb => cb(null) };} },
      SchiriLoginDialog: { erstelleLoginDialog: () => ({}) },
    };
    const ausfuehren = new Function("document","location","globalThis","DATENBANK","abschnitte","formatZeit","raster","tage","tiers","zeiten","maxSperren",
      js.replace(/^import .*;$/gm,""));
    ausfuehren({ querySelector: () => root },{hostname, search},browser,{},abschnitte,String,()=>[],tage,["A","B","C","D","E"],{min:1020,max:1200,dauer:120},4);
    return { html:root.innerHTML, logins };
  };
  const alt=rendere("www.schiri-loebtauer-kickers.com","?vorschau=1");
  assert.equal(alt.logins,0);
  assert.match(alt.html,/Zur echten Umfrage/);
  assert.doesNotMatch(alt.html,/data-aktion="weiter"|data-konflikt/);
  const live=rendere("www.schiri-loebtauer-kickers.com","");
  assert.equal(live.logins,1);
  assert.match(live.html,/Mit Vereinskennung anmelden/);
  assert.doesNotMatch(live.html,/vorschau=1|ausprobieren/);
  const lokal=rendere("127.0.0.1","?vorschau=1");
  assert.equal(lokal.logins,0);
  assert.match(lokal.html,/Vorschau · nichts wird gespeichert/);
  assert.match(lokal.html,/Erforderlich: Sperrzeiten/);
});
test("Vercel-Route nutzt den vorhandenen Dispatcher und antwortet privat statt zu cachen", async () => {
  const cfg=JSON.parse(readFileSync(new URL("../vercel.json",import.meta.url),"utf8"));
  assert.deepEqual(cfg.rewrites.find(r=>r.source==="/api/umfragen"),
    {source:"/api/umfragen",destination:"/api/website-feedback?funktion=umfragen"});
  const result={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(d){this.body=d;}};
  await dispatcher({url:cfg.rewrites[1].destination, method:"POST", headers:{"content-type":"application/json"}, body:{aktion:"obmann-stand"}},result);
  assert.equal(result.code,400);
  assert.equal(result.headers["Cache-Control"],"no-store");
  assert.deepEqual(result.body,{fehler:"eingabe"});
});

test("Ideenbereich fragt nur anonymen Status ab und verlinkt zur echten Teilnahme", () => {
  const lies = pfad => readFileSync(new URL(pfad, import.meta.url), "utf8");
  const melden = lies("../src/website/melden-seite.js");
  assert.match(melden, /fetch\("\/api\/umfragen", \{cache:"no-store", credentials:"omit"\}\)/);
  assert.match(melden, /Aktuell keine Umfragen offen\./);
  assert.match(melden, /Umfragestatus gerade nicht verfügbar\./);
  assert.match(melden, /umfrageLink\.hidden = !offen/);
  assert.match(melden, /umfrageLink\.href = "umfragen.html";/);
  assert.match(lies("../umfragen.html"), /mitreden\.html#umfragen/);
});

test("öffentliche Übersicht gibt ausschließlich den Öffnungsstatus als Boolean aus", async t => {
  const testKey = process.env.SUPABASE_SECRET_KEY;
  t.after(() => {
    if (testKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = testKey;
  });
  process.env.SUPABASE_SECRET_KEY = "sb_secret_fiktives_testmaterial";
  let datensatz = true;
  const fetch = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.match(url, /\/rpc\/kickers_umfrage_ist_offen$/);
    assert.equal(init.body, "{}");
    return new Response(JSON.stringify(datensatz));
  });
  for (const state of [true, false, {offen:true, personen:["intern"]}]) {
    datensatz = state;
    const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(d){this.body=d;}};
    await dispatcher({url:"/api/website-feedback?funktion=umfragen",method:"GET",headers:{}},res);
    assert.equal(res.headers["Cache-Control"],"no-store");
    assert.equal(res.code,typeof state==="boolean"?200:503);
    assert.deepEqual(res.body,typeof state==="boolean"?{offen:state}:{fehler:"nicht_verfuegbar"});
  }
  assert.equal(fetch.mock.callCount(),3);
});
