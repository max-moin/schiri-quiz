// Aufruf: node tests/wochenquiz-ortsauswahl.local.mjs <pglite-importpfad>
// Kein Zugriff auf das echte Quiz. Nur synthetische Fragen und Teilnehmer.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const { PGlite } = await import(pathToFileURL(process.argv[2]));
const db = new PGlite();
const teilnehmer = "10000000-0000-4000-8000-000000000001";
const verein = "20000000-0000-4000-8000-000000000001";
const fremd = "20000000-0000-4000-8000-000000000002";
const runde = "30000000-0000-4000-8000-000000000001";
const frage = nr => `40000000-0000-4000-8000-00000000000${nr}`;
try {
  await db.exec(`
    create role anon;
    create table schiedsrichter(id uuid primary key,pin text,aktiv boolean,verein_id uuid);
    create function schiri_pin_pruefen(uuid,text) returns void language plpgsql as $$
    begin
      if not exists (select 1 from schiedsrichter s where s.id=$1 and s.pin=$2 and s.aktiv)
      then raise exception 'Kein Zugang'; end if;
    end $$;
    create table fragen(id uuid primary key,frage_text text, option_a text,option_b text,option_c text,
      regel_nummer smallint, schwierigkeit smallint, typ text,antwort_hinweis text,video_url text,
      video_start_sekunden integer,video_end_sekunden integer,video_antworttyp text,video_stumm boolean,
      medium text,antworttyp text,bild_base64 text,bild_mime text,bild_alt text,
      aktiv boolean, erstellt_am timestamptz default now());
    create table runden_fragen(frage_id uuid,verein_id uuid,runde_id uuid,position integer);
    create table runden(id uuid,startet_am timestamptz,endet_am timestamptz);
    create table wochen_frage_nummern(verein_id uuid,frage_id uuid,runde_id uuid,frage_nummer integer);
    create table regeln(nummer smallint,bezeichnung text);
    create table frage_entscheidungsloesungen(frage_id uuid,fordert_fortsetzung boolean,
      fordert_fortsetzung_fuer boolean,fordert_fortsetzung_ort boolean,fordert_strafe boolean,
      fordert_strafe_mannschaft boolean,fordert_strafe_rolle boolean,fordert_strafe_nummer boolean,
      zeigt_trikotfarben boolean,trikot_heim text,trikot_gast text,fordert_begruendung boolean,fortsetzung_ort text);
    create table frage_antwortoptionen(frage_id uuid,schluessel text,text text,position integer);
    create table frage_zahl_loesungen(frage_id uuid,einheit text,position integer);
    insert into schiedsrichter values ('${teilnehmer}','2345',true,'${verein}');
    insert into runden values ('${runde}',now()-interval '1 hour',now()+interval '1 hour');
    insert into fragen(id,frage_text,regel_nummer,antworttyp,aktiv,option_a) values
      ('${frage(1)}','Synthetische Altfrage',11,'entscheidung',true,null),
      ('${frage(2)}','Synthetische neue Frage',17,'entscheidung',true,null),
      ('${frage(3)}','Synthetische Auswahlfrage',13,'multiple_choice',true,'Sichtbare Option'),
      ('${frage(4)}','Fremde Frage',17,'entscheidung',true,null),
      ('${frage(5)}','Inaktive Frage',17,'entscheidung',false,null);
    insert into frage_entscheidungsloesungen(frage_id,fordert_fortsetzung_ort,fortsetzung_ort) values
      ('${frage(1)}',true,'Ort des Vergehens'),('${frage(2)}',true,'ort:v1:eckbereich'),
      ('${frage(4)}',true,'ort:v1:eckbereich'),('${frage(5)}',true,'ort:v1:eckbereich');
    insert into runden_fragen select id,case when id='${frage(4)}' then '${fremd}'::uuid else '${verein}'::uuid end,
      '${runde}'::uuid,row_number() over(order by id)::integer from fragen;
    insert into wochen_frage_nummern select verein_id,frage_id,runde_id,position from runden_fragen;
  `);
  const altSql = await readFile(new URL("../supabase/migrations/20261020133056_icon_begruendung_und_jokermenue.sql", import.meta.url), "utf8");
  const start = altSql.indexOf("CREATE OR REPLACE FUNCTION public.wochen_fragen_v3(");
  assert.ok(start >= 0);
  await db.exec(altSql.slice(start, altSql.indexOf("$function$;", start) + "$function$;".length));
  await db.exec("revoke execute on function public.wochen_fragen_v3(uuid,text) from public; grant execute on function public.wochen_fragen_v3(uuid,text) to anon");
  const basis = (await db.query("select * from public.wochen_fragen_v3($1,$2)", [teilnehmer,"2345"])).rows;
  await db.exec(await readFile(new URL("../supabase/migrations/20261201134151_wochenquiz_ortsauswahl_v1.sql", import.meta.url), "utf8"));
  await db.exec("set role anon");
  const neu = (await db.query("select * from public.wochen_fragen_v3($1,$2)", [teilnehmer,"2345"])).rows;
  assert.equal(neu.length, 3);
  assert.deepEqual(neu, basis.map(f => f.id === frage(2) ? { ...f, antwortoptionen: { ortsauswahl_version: 1 } } : f));
  assert.ok(!JSON.stringify(neu).includes("eckbereich"));
  await assert.rejects(db.query("select * from public.wochen_fragen_v3($1,$2)", [teilnehmer,"falsch"]), /Kein Zugang/);
  await assert.rejects(db.query("select fortsetzung_ort from public.frage_entscheidungsloesungen"), /permission denied/);
  console.log("OK gleiche Fragen und Reihenfolge, Versionsflag ohne Lösungsdaten, PIN und Vereinsgrenzen unverändert.");
} finally {
  await db.close();
}
