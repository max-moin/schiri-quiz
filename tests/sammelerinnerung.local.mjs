import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {vorstandErstattungsErinnerung} from "../supabase/functions/obmann-benachrichtigungen/vorstand-mail.js";

// Vom Repo aus: node tests/sammelerinnerung.local.mjs /pfad/zu/pglite/index.js
const {PGlite}=await import(pathToFileURL(process.argv[2]));
const db = new PGlite();
const [a,b,x,y,z,lang,kurz,proton]=Array.from({length:8},(_,i)=>
  `00000000-0000-4000-8000-${String(i+1).padStart(12,"0")}`);
const q = async (sql,p=[]) => (await db.query(sql,p)).rows[0]?.wert;
try {
  await db.exec(await readFile("tests/fixtures/genehmigte-bestellungen/basis-fixture.sql","utf8"));
  await db.exec(`create schema schiri_beschaffung_intern;
    create table schiri_beschaffung_intern.abrechnung (id uuid primary key default gen_random_uuid(),verein_id uuid,
      status text,summe_cent integer, titel text, beleg bytea);
    create table public.benachrichtigungs_einstellungen (empfaenger_schluessel text primary key,freigabe_link_id uuid,
      email_aktiv bool,email_ziel text);
    create table public.benachrichtigungs_ereignisse (id uuid primary key default gen_random_uuid(),verein_id uuid,
      typ text,referenz_art text,referenz_id uuid,schluessel text unique,metadaten jsonb,erstellt_am timestamptz not null default now());
    alter table public.benachrichtigungs_auftraege add column ereignis_id uuid,add column empfaenger_schluessel text,add column kanal text;
    insert into public.vereine values('${a}','loebtauer-kickers'),('${b}','andere');
    insert into public.freigabe_links(id,verein_id,token_abdruck,zugangsart,verantwortlicher_name,gueltig_bis)
      values('${lang}','${a}','lang','dauerhaft','Test Vorstand',null),
            ('${kurz}','${a}','kurz','befristet','Vertretung',now()+interval '1 day');
    insert into public.benachrichtigungs_einstellungen values
      ('test-vorstand','${lang}',true,'vorstand@example.invalid'),('vertretung','${kurz}',true,'vertretung@example.invalid'),
      ('max',null,true,'obmann@example.invalid');
    insert into schiri_beschaffung_intern.abrechnung(verein_id,status,summe_cent,titel,beleg) values
      ('${a}','bezahlt',3000,'Vergangenheit',null),('${b}','offen',9000,'Fremd',null);`);
  await db.exec(await readFile("supabase/migrations/20261216191449_manuelle_erstattung_sammelerinnerung.sql","utf8"));
  const preview=p=>q("select public.obmann_sammelerinnerung_vorschau($1) wert",[p]);
  const senden=(p,k,f)=>q("select public.obmann_sammelerinnerung_senden($1,$2,$3)",[p,k,f]);
  await assert.rejects(()=>preview("kein-zugang"),/Kein Zugang/);
  assert.equal((await preview("verein-a")).status,"nichts_offen");
  await assert.rejects(()=>senden("verein-a",x,"offen"),/Keine eingereichten/);
  await assert.rejects(()=>senden("verein-b",x,"offen"),/Vorstandszugang/);
  await db.exec(`insert into schiri_beschaffung_intern.abrechnung(verein_id,status,summe_cent,titel,beleg) values
    ('${a}','offen',7000,'Private Namen und Details','abc'),('${a}','geprueft',2450,'Nicht an Mail',null);`);
  const vorher = await preview("verein-a");
  assert.equal(vorher.anzahl,2);
  assert.equal(vorher.summe_cent,9450);
  assert.equal(vorher.zu_pruefen,1);
  assert.equal(vorher.zur_zahlung,1);
  assert.equal(vorher.empfaenger,"Test Vorstand");
  assert.equal(vorher.empfaenger_schluessel,undefined);
  await assert.rejects(()=>senden("verein-a",x,"veraltet"),/geändert/);
  await senden("verein-a",x,vorher.fassung);
  await senden("verein-a",x,vorher.fassung);
  await assert.rejects(()=>senden("verein-a",y,vorher.fassung),/sieben Tagen/);
  const auftraege=(await db.query("select empfaenger_schluessel,kanal from public.benachrichtigungs_auftraege")).rows;
  assert.deepEqual(auftraege,[{empfaenger_schluessel:"test-vorstand",kanal:"email"}]);
  const meta=await q("select metadaten wert from public.benachrichtigungs_ereignisse");
  assert.deepEqual(meta,{anzahl:2,zu_pruefen:1,zur_zahlung:1,summe_cent:9450});
  const mail=vorstandErstattungsErinnerung(meta);
  assert.match(mail.betreff,/2 Erstattungen offen/);
  assert.match(mail.text,/94,50/);
  assert.match(mail.text,/Zur Belegprüfung: 1/);
  assert.doesNotMatch(mail.text,/Private Namen|https?:|example.invalid/);
  await db.exec(`update public.benachrichtigungs_ereignisse set erstellt_am=now()-interval '8 days';`);
  await senden("verein-a",z,(await preview("verein-a")).fassung);
  assert.equal(await q("select count(*)::int wert from public.benachrichtigungs_auftraege"),2);
  console.log("Sammelerinnerung: Vorschau, Berechtigung, ein Auftrag je Klick, Doppeltipp-Schutz, 7-Tage-Sperre und datensparsame Mail geprüft.");
} finally { await db.close(); }
