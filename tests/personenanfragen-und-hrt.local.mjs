import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
const {PGlite}=await import(pathToFileURL(process.argv[2]));
const db=new PGlite();
const [v,fremd,normal,neu,extern,trikot,fahne,anfrage,hrt]=Array.from({length:9},(_,i)=>
  `00000000-0000-4000-8000-${String(i+1).padStart(12,"0")}`);
const q=async (sql,params=[]) => (await db.query(sql,params)).rows[0]?.wert;
const migration=n=>readFile(`supabase/migrations/${n}.sql`,"utf8");
try {
  await db.exec(await readFile("tests/fixtures/genehmigte-bestellungen/basis-fixture.sql","utf8"));
  await db.exec(`create role service_role;
    create schema private;
    alter table public.ausruestungs_anfragen add column obmann_gesehen bool default false,add column schiri_gesehen bool default false;
    create table public.test_verlauf(id uuid,rolle text,schritt text);
    create function public.ausruestung_ereignis_schreiben(uuid,text,text,text,text,integer,boolean) returns void language sql
      as $$insert into public.test_verlauf values($1,$3,$2)$$;
    create function public.ausruestung_anfrage_eroeffnen() returns trigger language plpgsql as $$begin return new; end$$;
    create trigger ausruestung_anfrage_eroeffnen_trigger after insert on public.ausruestungs_anfragen
      for each row execute function public.ausruestung_anfrage_eroeffnen();
    create table public.termine(id uuid primary key default gen_random_uuid(),verein_id uuid not null,titel text,datum date,art text,
      sichtbarkeit text,oeffentlich boolean,pflicht boolean,rueckmeldung_erforderlich boolean,rueckmeldung_bis date,
      beginn_zeit time,ende_zeit time,erinnerung_modus text,veranstalter text,
      constraint termine_art_gueltig check(art in ('sonstiges','lehrabend')));
    create table public.termin_rueckmeldungen (schiedsrichter_id uuid,termin_id uuid,status text);
    create function public.schiri_pin_pruefen(uuid,text) returns void language plpgsql as $$begin
      if $2 <> 'fixture' then raise exception 'Kein Zugang'; end if; end$$;
    create table private.hausregeltests(id uuid primary key,verein_id uuid,titel text,vorbereitung_bis timestamptz,abgabe_bis timestamptz);
    create table private.hausregeltest_antworten(test_id uuid,schiedsrichter_id uuid,bestaetigt jsonb);
    insert into public.vereine values('${v}','loebtauer-kickers'),('${fremd}','andere');
    insert into public.schiedsrichter(id,verein_id,name) values('${normal}','${v}','Test Aktiv'),
      ('${neu}','${v}','Test Anwärter'),('${extern}','${fremd}','Test Fremd');
    insert into schiri_saison_intern.personenbeginn values('${neu}',schiri_saison_intern.saison('${v}',current_date)+1);
    insert into private.hausregeltests values('${hrt}','${v}','Hausregeltest 1','2026-11-05T00:00:00+01','2026-11-23T00:00:00+01');
    insert into private.hausregeltest_antworten values('${hrt}','${neu}','{"antworten":["Text"]}'),('${hrt}','${normal}',null);`);
  for (const n of ["20261215225428_beschaffung_stiller_nachtrag","20261215232933_vereinsbeschaffung_kostenstellen_und_finanzstand",
    "20261217161854_persoenliche_beschaffungsanfrage"]) await db.exec(await migration(n));
  const alt=await migration("20261011174826_schiri_fortbildungspunkte");
  await db.exec(alt.slice(0,alt.indexOf("-- One transaction")));
  await db.exec(alt.slice(alt.indexOf("create function public.fortbildung_person_stand"),alt.indexOf("-- RPC wrappers")));
  await db.exec(await migration("20261011191044_fortbildung_eigene_sicht"));
  await db.exec(await migration("20261217162221_hrt_dfbnet_nachweise"));

  const create=(id,p,k,vorab=true,pass="verein-a")=>q(`select public.obmann_persoenliche_anfrage_anlegen(
    $1,$2,$3,$4,'weg1_obmann_besorgt',$5,3500) wert`, [pass,id,p,k,vorab]);
  const request=id=>q("select to_jsonb(a) wert from public.ausruestungs_anfragen a where id=$1",[id]);
  await assert.rejects(()=>create(trikot,extern,"trikot"),/eigenen Verein/);
  await assert.rejects(()=>create(trikot,normal,"trikot"),/Vorstandsgenehmigung/);
  await assert.rejects(()=>create(trikot,extern,"schiedsrichterfahnen",true,"verein-b"),/Vorstandsgenehmigung/);
  assert.equal(await create(trikot,neu,"trikot"),trikot);
  assert.equal(await create(trikot,neu,"trikot"),trikot);
  assert.equal((await request(trikot)).kostenstelle_beschluss,"anwaerter");
  assert.equal((await request(trikot)).vorlage_preis_cent,3500);
  assert.equal((await request(trikot)).prozess_status,"freigegeben");
  assert.equal((await request(trikot)).bestellt_am,null);
  assert.equal((await request(trikot)).vorlage_link_id,null);
  assert.equal(await create(fahne,normal,"schiedsrichterfahnen"),fahne);
  assert.equal((await request(fahne)).kostenstelle_beschluss,"assistenz");
  assert.equal(await create(anfrage,normal,"trikot",false),anfrage);
  assert.equal((await request(anfrage)).kostenstelle_vorschlag,"budget");
  assert.equal((await request(anfrage)).prozess_status,"eingereicht");
  const website=await q("insert into public.ausruestungs_anfragen(schiedsrichter_id,kategorie) values($1,'schiedsrichterfahnen') returning id wert",[normal]);
  assert.equal((await request(website)).kostenstelle_vorschlag,"assistenz");
  await assert.rejects(()=>q("update public.ausruestungs_anfragen set kostenstelle_vorschlag='budget' where id=$1",[website]),/fest zugeordnet/);
  assert.deepEqual((await db.query("select rolle,schritt from public.test_verlauf where id=$1 order by schritt",[trikot])).rows,
    [{rolle:"obmann",schritt:"eingereicht"},{rolle:"obmann",schritt:"freigegeben"}]);
  assert.equal(await q("select count(*)::int wert from public.test_mail"),0);
  assert.equal(await q("select count(*)::int wert from schiri_saison_intern.buchung"),0);

  const liste=pass=>q("select public.obmann_hrt_punkte_liste($1,'2026/27') wert",[pass]);
  assert.equal((await liste("verein-a"))[0].datum,"2026-11-22");
  assert.deepEqual(await liste("verein-b"),[]);
  assert.equal(await q("select count(*)::int wert from public.termine"),0);
  const oeffnen=pass=>q("select public.obmann_hrt_punkte_oeffnen($1,$2) wert",[pass,hrt]);
  await assert.rejects(()=>oeffnen("verein-b"),/eigenen Verein/);
  const termin=await oeffnen("verein-a");
  assert.equal(await oeffnen("verein-a"),termin);
  assert.equal(await q("select count(*)::int wert from public.termine"),1);
  assert.deepEqual(await q("select public.obmann_hrt_punkte_hinweise('verein-a',$1) wert",[hrt]),[neu]);
  assert.equal(await q("select count(*)::int wert from public.fortbildung_nachweise"),0);
  const meinStand=()=>q("select public.meine_fortbildungspunkte($1,'fixture','2026/27') wert",[normal]);
  assert.deepEqual((await meinStand()).termine,[]);
  const werten=(gewertet,version,notiz="")=>q(`select public.obmann_fortbildung_bestaetigen('verein-a',$1,$2::jsonb,$3)`,
    [termin,JSON.stringify([{id:normal,gewertet,version}]),notiz]);
  await werten(true,0);
  assert.equal((await meinStand()).termine[0].gewertet,true);
  assert.equal((await meinStand()).termine[0].termin_sichtbar,false);
  await assert.rejects(()=>werten(false,1),/Korrektur braucht eine Notiz/);
  await werten(false,1,"DFBnet-Korrektur");
  assert.equal((await meinStand()).termine[0].gewertet,false);
  console.log("Personenbezogene Anfragen und HRT: Kostentöpfe, Autorität, keine automatische Buchung/Mail, keine automatische Anrechnung und Korrektur geprüft.");
} finally {
  await db.close();
}
