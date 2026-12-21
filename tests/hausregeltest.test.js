import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {HAUSREGELTEST,auswerterAdresse,textdatei,dateiname,mitExportname,abgabeMail,erstelleHrtSpeicher,erstelleHrtZugriff,originalAufgabenblatt} from '../src/website/hausregeltest.js';
import {hrtInsertEntwurf,pruefeHrtImport} from '../werkzeuge/hausregeltest-import.mjs';
const muster={kopf:{name:'Max Müller',verein:'Löbtauer Kickers',einstufung:'Kreisliga'},antworten:Array.from({length:10},(_,i)=>`Antwort ${i+1}: ÄÖÜ\nEigene Begründung`),bestaetigt_am:'2026-11-09',revision:5};
const weitererTest={kennung:'hrt-2-2027-28',verein_id:'a0000000-0000-4000-9000-000000000001',verein_name:'Testverein',
 fragen:['Erste vollständige Testfrage.','Zweite vollständige Testfrage.'],
 vorbereitung_bis:'2028-01-03T00:00:00+01:00',endfassung_ab:'2028-01-04T00:00:00+01:00',abgabe_bis:'2028-01-22T18:00:00+01:00'};

test('Weitere Nummer und Saison: kein falsches Original, Dateiname oder alter Empfänger',()=>{
 assert.equal(originalAufgabenblatt(weitererTest),'dokumente/hausregeltest-2-2027-2028.pdf');
 assert.equal(originalAufgabenblatt(HAUSREGELTEST),'dokumente/hausregeltest-1-2026-2027.pdf');
 assert.equal(originalAufgabenblatt({kennung:'../../manifest'}),null);
 assert.equal(originalAufgabenblatt({kennung:'hrt-3-2027-29'}),null);
 assert.equal(auswerterAdresse(muster.kopf.name,weitererTest),'');
 assert.equal(dateiname(muster,weitererTest),'Hausregeltest_2_2027-28_Max_Müller_v5.txt');
 assert.throws(()=>textdatei(muster,weitererTest));
 assert.match(textdatei({...muster,antworten:['Eins','Zwei']},weitererTest),/\(2\)\r\nZwei/);
});
test('Import verlangt echte Fristen, schützt Zielverein und erzeugt keinen Ersatz bestehender Tests',()=>{
 const entwurf=pruefeHrtImport(weitererTest);
 assert.equal(entwurf.titel,'Hausregeltest 2 · 2027/28');
 assert.equal(entwurf.abgabe_bis,'2028-01-22T17:00:00.000Z');
 assert.throws(()=>pruefeHrtImport({...weitererTest,abgabe_bis:'2028-02-31T18:00:00+01:00'}));
 assert.throws(()=>pruefeHrtImport({...weitererTest,vorbereitung_bis:'2028-02-01T18:00:00'}));
 assert.throws(()=>pruefeHrtImport({...weitererTest,abgabe_bis:'2028-01-02T18:00:00+01:00'}));
 const sql=hrtInsertEntwurf({...weitererTest,fragen:["Ein Text mit $hrt$ und einer 'Frage'."]});
 assert.match(sql,/do \$hrtx\$[\s\S]+end \$hrtx\$/);
 assert.match(sql,/''Frage''/);
 assert.match(sql,/name=E'Testverein'/);
 assert.doesNotMatch(sql,/update private\.hausregeltest|delete from/i);
});
test('HRT hat exakt die zehn Originalfragen und getrennte Berliner Fristen',()=>{
 assert.equal(HAUSREGELTEST.fragen.length,10);
 assert.equal(new Date(HAUSREGELTEST.vorbereitung_bis).toISOString(),'2026-11-08T23:00:00.000Z');
 assert.equal(HAUSREGELTEST.vorbereitung_bis,HAUSREGELTEST.endfassung_ab);
 assert.equal(new Date(HAUSREGELTEST.abgabe_bis).toISOString(),'2026-11-22T23:00:00.000Z');
 assert.match(HAUSREGELTEST.fragen[0],/Ersatzspieler/);assert.match(HAUSREGELTEST.fragen[9],/unsportlicher Absicht/);
});
test('Auswertergrenzen A–J / K–Q / R–Z und Umlaute',()=>{
 for(const [name,n] of [['Test Albert',1],['Test Jung',1],['Test Kasper',2],['Test Müller',2],['Test Quint',2],['Test Radtke',3],['Test Zorn',3],['Test Öster',2]]) assert.equal(auswerterAdresse(name),`auswerter${n}@svf-dresden.de`);
 assert.equal(auswerterAdresse(''),'');
});
test('TXT entspricht Struktur, lässt Punkte leer, erhält Umlaute und CRLF',()=>{
 const t=textdatei(muster);assert.match(t,/Name: Max Müller\r\nVerein: Löbtauer Kickers/);
 assert.equal((t.match(/\(\d+\)/g)||[]).length,10);assert.equal((t.match(/    Punkte:\r\n/g)||[]).length,10);
 assert.doesNotMatch(t,/(?<!\r)\n/);assert.match(t,/ÄÖÜ\r\nEigene Begründung/);
 assert.equal(dateiname(muster),'Hausregeltest_1_2026-27_Max_Müller_v5.txt');
 assert.doesNotMatch(dateiname({...muster,kopf:{name:'../x/y\\z'}}),/[\/\\]/);
});
test('Entwürfe und unvollständige/mehrzeilige Kopfdaten sind kein finaler Export',()=>{
 assert.throws(()=>textdatei({...muster,bestaetigt_am:null}));
 assert.throws(()=>textdatei({...muster,antworten:['']}));
 assert.throws(()=>textdatei({...muster,kopf:{...muster.kopf,verein:''}}));
 assert.throws(()=>textdatei({...muster,kopf:{...muster.kopf,name:'X\nVerein: Y'}}));
});
test('Voller Exportname ergänzt nur eine lokale Kopie und lässt den bestätigten Stand unverändert',()=>{
 const lokal=mitExportname(muster,'  Erika Vollständigername  ');
 assert.equal(lokal.kopf.name,'Erika Vollständigername');assert.equal(muster.kopf.name,'Max Müller');
 assert.match(textdatei(lokal),/^Name: Erika Vollständigername\r\n/);
 assert.equal(mitExportname(muster,'').kopf.name,'Max Müller');
 assert.throws(()=>mitExportname(muster,'X\nVerein: Manipuliert'));
 assert.throws(()=>mitExportname(muster,'x'.repeat(151)));
});
test('RPC überträgt keinen ergänzten Namen und keine manipulierbaren Kopf-Felder',async()=>{
 const alt=globalThis.fetch;let body;
 try{
  globalThis.fetch=async(url,req)=>{body=JSON.parse(req.body);return {ok:true,json:async()=>({revision:4})};};
  const api=erstelleHrtZugriff({adresse:'https://example.test',oeffentlicherSchluessel:'public'});
  await api.speichern({id:'person',pin:'1234'},{p_revision:3,p_phase:'vorbereitung',p_test_id:'test',p_antworten:['Antwort'],p_kopf:{name:'Privater Exportname',verein:'Gefälscht',einstufung:'Gefälscht'},exportName:'Privater Exportname'});
  assert.deepEqual(body.p_kopf,{});assert.doesNotMatch(JSON.stringify(body),/Privater Exportname|Gefälscht|exportName/);
  assert.deepEqual(body.p_antworten,['Antwort']);
 }finally{globalThis.fetch=alt;}
});
test('Mailvorlage übernimmt den Namen aus der lokalen TXT-Fassung, nicht die Antwortdaten',()=>{
 const lokal=mitExportname(muster,'  Erika Weiß-Zorn  ');
 const mail=abgabeMail(lokal,'Hausregeltest 1');
 assert.deepEqual(mail,{betreff:'Hausregeltest 1 – Erika Weiß-Zorn',text:'Hallo,\n\nim Anhang ist mein Hausregeltest.\n\nViele Grüße\nErika Weiß-Zorn'});
 assert.match(textdatei(lokal),/^Name: Erika Weiß-Zorn\r\n/);
 assert.equal(auswerterAdresse(lokal.kopf.name),'auswerter3@svf-dresden.de');
 assert.match(abgabeMail(mitExportname(muster,'')).betreff,/Max Müller$/);
 assert.throws(()=>abgabeMail({...lokal,bestaetigt_am:null}));
});
test('HRT ist ein eigener Arbeitsbereich ohne Quiz-Reiter oder native Aufklappdreiecke',()=>{
 const html=readFileSync(new URL('../hausregeltest.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../src/website/hausregeltest-seite.js',import.meta.url),'utf8');
 assert.doesNotMatch(html,/quiz-untermenue|src="seite.js"|haupt-nav/);
 assert.match(html,/class="hrt-raum"/);assert.match(html,/href="training.html"/);
 assert.doesNotMatch(js,/<details|<summary|data-kopf=/);
 assert.match(js,/<dl class="hrt-kuerzel"/);assert.match(js,/data-export-name/);
 assert.match(js,/SchiriAnmeldung\?\.erstelleAnmeldung/);
});
test('Speicher serialisiert Eingaben und überholt nie die neuere Antwort',async()=>{
 let release;const calls=[],done=[];
 const s=erstelleHrtSpeicher({takt:99999,senden:async x=>{calls.push(x);if(x===1)await new Promise(r=>release=r);return x;},erfolg:(d,x,mehr)=>done.push([d,x,mehr]),fehler:()=>assert.fail('Fehler')});
 s.merken(1);const p=s.flush();s.merken(2);s.merken(3);assert.deepEqual(calls,[1]);release();await p;await new Promise(r=>setTimeout(r,0));assert.deepEqual(calls,[1,3]);assert.equal(s.offen(),false);assert.deepEqual(done,[[1,1,true],[3,3,false]]);s.stop();
});
test('Fehler stoppt Autosave, Retry behält die neueste Eingabe',async()=>{
 let kaputt=true;const calls=[];let fehler=0;
 const s=erstelleHrtSpeicher({takt:99999,senden:async x=>{calls.push(x);if(kaputt)throw new Error('Netz');return x;},erfolg:()=>{},fehler:()=>fehler++});
 s.merken('alt');await s.flush();s.merken('neu');await s.flush();assert.deepEqual(calls,['alt']);assert.equal(fehler,1);kaputt=false;await s.retry();assert.deepEqual(calls,['alt','neu']);s.stop();assert.equal(s.offen(),false);
});
test('RPC übermittelt eigene PIN und Versions-/Phasenprüfung, keine Bewertung',async()=>{
 const alt=globalThis.fetch;let body;
 try{globalThis.fetch=async(url,req)=>{body=JSON.parse(req.body);assert.match(url,/hausregeltest_speichern$/);return {ok:true,json:async()=>({revision:4})};};const api=erstelleHrtZugriff({adresse:'https://example.test',oeffentlicherSchluessel:'public'});await api.speichern({id:'person',pin:'1234'},{p_revision:3,p_phase:'vorbereitung',p_test_id:'test'});assert.equal(body.p_pin,'1234');assert.equal(body.p_revision,3);assert.equal(body.p_phase,'vorbereitung');}finally{globalThis.fetch=alt;}
});
test('Integration hat echten Einstieg, getrennten Admin und keine KI-/Joker-RPCs',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.match(read('src/website/modus-seite.js'),/href="hausregeltest.html"/);
 assert.match(read('obmann.html'),/data-admin-bereich="hausregeltest"/);
 assert.match(read('src/admin/obmann-page.js'),/erstelleHausregeltestEditor/);
 assert.doesNotMatch(read('src/admin/hausregeltest-editor.js'),/data-hrt-bereit|obmann_hausregeltest_bereitstellen/);
 assert.doesNotMatch(read('src/website/hausregeltest-seite.js'),/gemini|joker_einsetzen|antwort_abschicken|localStorage/);
 const sql=read('supabase/migrations/20261026154512_hausregeltest_vorbereitung_und_textabgabe.sql');
 assert.match(sql,/p_phase is distinct from phase/);assert.match(sql,/p_revision is distinct from r.revision/);
 assert.match(sql,/schiri_pin_pruefen/);assert.match(sql,/obmann_verein/);assert.match(sql,/enable row level security/g);
});
