import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

// Vom Repo aus: node tests/vorstandsportal.local.mjs /pfad/zu/pglite/index.js
const { PGlite } = await import(pathToFileURL(process.argv[2]));
const db = new PGlite();
const [a,b,p,q,f,x,y,z,u, kurz] = Array.from({length:10}, (_, i) =>
  `00000000-0000-4000-8000-${String(i+1).padStart(12,"0")}`);
const query = async (sql, params = []) => (await db.query(sql, params)).rows[0]?.wert;
const read = p => readFile(p, "utf8");
const migration = (prefix) => `supabase/migrations/${prefix}.sql`;

try {
  await db.exec(await read("tests/fixtures/genehmigte-bestellungen/basis-fixture.sql"));
  await db.exec(`create role service_role;
    alter table public.ausruestungs_anfragen add column zahlung_angewiesen_von text;
    create function schiri_saison_intern.person_stand(uuid) returns jsonb language sql as
      $$select '{"rest_cent":5000,"aktiviert":true,"berechtigt":true}'::jsonb$$;
    create function public.ausruestung_uebergang(i uuid,s text,r text,n text) returns void language sql as
      $$update public.ausruestungs_anfragen set prozess_status=s,zahlung_angewiesen_am=now(),zahlung_angewiesen_von=n where id=i$$;
    create function public.obmann_zahlung_beauftragen(p text,i uuid,h text,e bool) returns void language sql as
      $$update public.ausruestungs_anfragen set prozess_status='zahlung_beauftragt' where id=i and not e$$;
    insert into public.vereine values('${a}','loebtauer-kickers'),('${b}','andere');
    insert into public.schiedsrichter(id,verein_id,name) values('${p}','${a}','Test Eins'),('${q}','${a}','Test Zwei');
    insert into public.freigabe_links(id,verein_id,token_abdruck,zugangsart,verantwortlicher_name,gueltig_bis)
      values('${f}','${a}','lang','dauerhaft','Eins Vorstand',null),
            ('${u}','${b}','fremd','dauerhaft','Anderer Vorstand',null),
            ('${kurz}','${a}','kurz','befristet',null,now()+interval '1 day');`);
  for (const datei of [
    "20261215225428_beschaffung_stiller_nachtrag",
    "20261215232933_vereinsbeschaffung_kostenstellen_und_finanzstand",
    "20261216174416_vorstandsportal_kontingent_und_abrechnungen",
  ]) await db.exec(await read(migration(datei)));
  const alt = await read(migration("20260923133000_zahlung_zweistufig"));
  await db.exec(alt.slice(alt.indexOf("create or replace function public.freigabe_zahlung_angewiesen("), alt.indexOf("-- Max beauftragt die Zahlung.")));
  await db.exec(`
    insert into public.ausruestungs_anfragen(id,schiedsrichter_id,kategorie,prozess_status,freigabe_status,
      beschaffungsweg,vorlage_am,vorlage_preis_cent,vorlage_link_id)
    values('${x}','${p}','hose','zahlung_beauftragt','freigegeben','weg1_obmann_besorgt',now(),2100,'${kurz}'),
      ('${y}','${q}','schiedsrichterfahnen','uebergeben','freigegeben','weg1_obmann_besorgt',now(),2450,'${kurz}'),
      ('${z}','${p}','trikot','vorgelegt','vorgelegt','weg1_obmann_besorgt',now(),5400,'${kurz}');`);
  const c = (t) => query("select public.freigabe_arbeitskontext($1) wert",[t]);
  const s = (t) => query("select public.freigabe_abrechnungen($1) wert",[t]);
  await assert.rejects(() => query("select public.freigabe_kontingent_entscheiden('lang',$1::jsonb,'T') wert", [JSON.stringify([{id:z, topf:"budget"}])]), /Kontingent reicht nicht/);
  assert.equal((await c("lang")).kontingente[p].rest_cent, 5000);
  assert.deepEqual((await c("kurz")).kontingente, {});
  assert.deepEqual((await c("fremd")).faelle, {});
  await query("select public.freigabe_folgesaison_vermerken('lang',$1,'Ausnahme prüfen')", [z]);
  assert.equal((await c("lang")).faelle[z].folge.betrag_cent, 400);
  const beleg = Buffer.from("%PDF-Rechnung-Test", "utf8").toString("base64");
  const abrech = (betrag) => query(`select public.obmann_abrechnung_anlegen('verein-a',$1,'sammel',
    'Sammelrechnung',$2,'application/pdf',$3,$4) wert`, [f,betrag,beleg,[x,y]]);
  await assert.rejects(() => abrech(4520), /genau den Rechnungsbetrag/);
  assert.equal(await query("select prozess_status wert from public.ausruestungs_anfragen where id=$1",[y]),"uebergeben");
  const id = await abrech(4550);
  assert.equal(await query("select prozess_status wert from public.ausruestungs_anfragen where id=$1",[y]),"zahlung_beauftragt");
  assert.equal(await abrech(4550), id);
  assert.deepEqual((await s("lang")).gesperrte_ids.sort(),[x,y].sort());
  assert.deepEqual((await s("kurz")).abrechnungen,[]);
  assert.deepEqual((await s("fremd")).abrechnungen,[]);
  const lesen = t => query("select public.freigabe_abrechnung_beleg($1,$2) wert",[t,id]);
  await assert.rejects(() => lesen("kurz"), /Dauerzugang/);
  await assert.rejects(() => lesen("fremd"), /nicht gefunden/);
  assert.equal((await lesen("lang")).base64,beleg);
  await assert.rejects(() => query("select public.freigabe_zahlung_angewiesen('lang',$1,'Manuell')",[x]), /Sammelabrechnung/);
  const aktion = schritt => query("select public.freigabe_abrechnung_bestaetigen('lang',$1,$2)",[id,schritt]);
  await assert.rejects(() => aktion("bezahlt"), /zuerst die Rechnung prüfen/);
  await aktion("pruefen");
  await aktion("bezahlt");
  await aktion("bezahlt");
  assert.equal((await c("lang")).zahlungsverlauf.length,2);
  assert.equal((await c("lang")).zahlungsverlauf.find(e => e.id===y).topf,"assistenz");
  assert.deepEqual((await s("lang")).gesperrte_ids,[]);
  assert.equal((await s("lang")).abrechnungen[0].status,"bezahlt");
  const jahr = await query("select schiri_saison_intern.saison($1,current_date) wert",[a]);
  await assert.rejects(() => query("select public.obmann_gruppenkasse_bestaetigen('verein-a',2025,'Altbestand')"), /Nachweis/);
  const gruppe = betrag => query(`select public.obmann_abrechnung_anlegen(
    'verein-a',$1,'gruppe','Gruppenausflug',$2,'application/pdf',$3,null,$4,current_date-1) wert`,
    [z,betrag,Buffer.from("%PDF-Gruppe").toString("base64"),jahr]);
  await assert.rejects(() => gruppe(11000), /noch nicht bestätigt/);
  await query("select public.obmann_gruppenkasse_bestaetigen('verein-a',$1,'Soll offiziell erfüllt')",[jahr]);
  await assert.rejects(() => gruppe(20100), /überschreitet/);
  await gruppe(11000);
  assert.deepEqual((await s("lang")).gruppenkasse,[{jahr,frei_cent:9000,bezahlt_cent:0}]);
  console.log("Vorstandsportal: getrennter Datenzugang, Sonderfall, Sammelrechnung, Belegprüfung, Doppelschutz und Gruppenzuschlag bestanden.");
} finally {
  await db.close();
}
