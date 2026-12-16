// Nur für eine isolierte In-Memory-Datenbank, niemals die Live-Datenbank.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {hrtInsertEntwurf} from "../werkzeuge/hausregeltest-import.mjs";
const {PGlite}=await import(pathToFileURL(process.argv[2]).href);
const db = new PGlite(), verein="a0000000-0000-4000-9000-000000000001", person="a0000000-0000-4000-9000-000000000002";
await db.exec(`
create role anon; create role authenticated;
create schema private;
create table public.vereine(id uuid primary key,name text);
create table public.schiedsrichter(id uuid primary key,verein_id uuid references public.vereine(id),name text,liga_einstufung text,aktiv boolean);
insert into public.vereine values ('${verein}','Testverein');
insert into public.schiedsrichter values ('${person}','${verein}','Fiktiv','Stadtliga',true);
create function public.obmann_verein(p text) returns uuid language sql as $$ select '${verein}'::uuid where p='fiktiv' $$;
create function public.schiri_pin_pruefen(p uuid,k text) returns uuid language sql as $$ select verein_id from public.schiedsrichter where id=p and k='fiktiv' $$;
`);
for(const name of ["20261026154512_hausregeltest_vorbereitung_und_textabgabe.sql","20261026172320_hausregeltest_stammdaten_und_lokaler_exportname.sql"]) {
  await db.exec(readFileSync(new URL("../supabase/migrations/"+name,import.meta.url),"utf8"));
}
await db.exec(`
insert into private.hausregeltests (verein_id,kennung,titel,fragen,vorbereitung_bis,endfassung_ab,abgabe_bis,aktiv)
values ('${verein}','hrt-1-2026-27','Vorheriger Test','["Historische Frage"]',now()-interval '6 days',now()-interval '4 days',now()-interval '1 day',true);
insert into private.hausregeltest_antworten(test_id,schiedsrichter_id,vor_antworten)
select id,'${person}','["Behalten"]' from private.hausregeltests where kennung='hrt-1-2026-27';
`);
const zeit = n => new Date(Date.now()+n*86400000).toISOString().replace(/\.\d{3}Z$/,"Z");
const neu = {kennung:"hrt-2-2026-27",verein_id:verein,verein_name:"Testverein",
  fragen:["Beispielfrage mit Apostroph und Dollar-Tag $hrt$: 'Text'."],
  vorbereitung_bis:zeit(4),endfassung_ab:zeit(5),abgabe_bis:zeit(10)};
await assert.rejects(db.exec(hrtInsertEntwurf({...neu,verein_name:"Falscher Verein"})),/Zielverein/);
await db.exec("rollback");
await db.exec(hrtInsertEntwurf(neu));
await db.exec(hrtInsertEntwurf(neu));
await assert.rejects(db.exec(hrtInsertEntwurf({...neu,fragen:["Abweichende Frage ohne Erlaubnis."]})),/Kennung vorhanden/);
await db.exec("rollback");
await assert.rejects(db.exec(hrtInsertEntwurf({...neu,kennung:"hrt-3-2026-27",vorbereitung_bis:zeit(11),endfassung_ab:zeit(12),abgabe_bis:zeit(15)})),/anderer Test noch offen/);
await db.exec("rollback");
const alt=(await db.query("select vor_antworten from private.hausregeltest_antworten")).rows[0];
assert.deepEqual(alt.vor_antworten,["Behalten"]);
await db.exec("set role anon");
const stand=(await db.query("select public.obmann_hausregeltest_laden('fiktiv') as stand")).rows[0].stand;
assert.equal(stand.test.kennung,neu.kennung);
assert.deepEqual(stand.test.fragen,neu.fragen);
assert.deepEqual(stand.personen[0].vor_antworten,[]);
assert.equal((await db.query("select public.hausregeltest_laden($1,'falsch') as stand",[person])).rows[0].stand,null);
await db.close();
console.log("Import im lokalen PostgreSQL: Vereinsgrenze, Wiederholung, keine parallele Freigabe und unveränderte Altantworten bestätigt.");
