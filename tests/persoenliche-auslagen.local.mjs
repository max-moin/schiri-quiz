import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

// Vom Repo aus: node tests/persoenliche-auslagen.local.mjs /pfad/zu/pglite/index.js
const { PGlite } = await import(pathToFileURL(process.argv[2]));
const db = new PGlite();
const [verein, fremd, eins, zwei, r1, r2, link, kurz, anders, auftrag] =
  Array.from({length:10}, (_, i) => `00000000-0000-4000-8000-${String(i+1).padStart(12,"0")}`);
const query = async (q, p = []) => (await db.query(q,p)).rows[0]?.wert;
try {
  await db.exec(await readFile("tests/fixtures/genehmigte-bestellungen/basis-fixture.sql","utf8"));
  await db.exec(`create role service_role;
    alter table public.ausruestungs_anfragen add column zahlung_angewiesen_von text;
    create function schiri_saison_intern.person_stand(uuid) returns jsonb language sql as
      $$select '{"rest_cent":5000,"aktiviert":true,"berechtigt":true}'::jsonb$$;
    insert into public.vereine values('${verein}','loebtauer-kickers'),('${fremd}','andere');
    insert into public.schiedsrichter(id,verein_id,name) values('${eins}','${verein}','Test Anwärter'),('${zwei}','${verein}','Test Schiri');
    insert into public.freigabe_links(id,verein_id,token_abdruck,zugangsart,verantwortlicher_name,gueltig_bis)
      values('${link}','${verein}','lang','dauerhaft','Test Vorstand',null),
            ('${anders}','${fremd}','fremd','dauerhaft','Anderer Vorstand',null),
            ('${kurz}','${verein}','kurz','befristet',null,now()+interval '1 day');`);
  for (const m of [
    "20261215225428_beschaffung_stiller_nachtrag","20261215232933_vereinsbeschaffung_kostenstellen_und_finanzstand",
    "20261216123111_genehmigte_vereinsbestellungen","20261216174416_vorstandsportal_kontingent_und_abrechnungen",
    "20261216183118_persoenliche_auslagen_und_anwaertertopf",
  ]) await db.exec(await readFile(`supabase/migrations/${m}.sql`,"utf8"));
  const neu = (id, artikel, anzahl, cent, person) => query(
    `select public.obmann_genehmigte_bestellung_erfassen('verein-a',$1,$2,$3,$4,0,'sonder','Vereinsbeschluss',
      'Vorstand',current_date-2,$5,current_date-1) wert`, [id,artikel,anzahl,cent,person]);
  const trikots = await neu(r1,"Zwei Trikots",2,3500,eins);
  const fahnen = await neu(r2,"Assistentenfahnen",1,2450,zwei);
  const stand = token => query("select public.freigabe_abrechnungen($1) wert",[token]);
  const vormerken = (pass,id,topf) => query("select public.obmann_auslage_vormerken($1,$2,$3)", [pass,id,topf]);
  assert.equal((await stand("lang")).auslagen.length,0);
  await assert.rejects(() => vormerken("verein-b",trikots,"anwaerter"), /zugeordnete Position/);
  await vormerken("verein-a",trikots,"anwaerter");
  await vormerken("verein-a",fahnen,"assistenz");
  assert.equal((await stand("lang")).auslagen.find(a=>a.id===trikots).person,"Test Anwärter");
  assert.equal((await stand("lang")).auslagen.length,2);
  assert.deepEqual((await stand("fremd")).auslagen,[]);
  assert.equal((await stand("kurz")).auslagen,undefined);
  const finanz = () => query("select public.freigabe_beschaffungsfinanzen('lang',null) wert");
  assert.equal((await finanz()).positionen.find(p=>p.topf==="anwaerter").offen_cent,7000);
  await assert.rejects(() => query(`update schiri_beschaffung_intern.bestellung set bezahlt_am=current_date,
    bezahlt_cent=7000,beleg='Referenz' where id=$1`, [trikots]), /nur über die Abrechnung/);
  const einreichen = cent => query(`select public.obmann_auslagen_einreichen('verein-a',$1,'Auslagen 1',$2,
    'application/pdf',$3,$4) wert`, [auftrag,cent,Buffer.from("%PDF-Fiktiver-Beleg").toString("base64"),[trikots,fahnen]]);
  await assert.rejects(() => einreichen(11000), /Belegbetrag/);
  const id = await einreichen(9450);
  assert.equal(await einreichen(9450),id);
  assert.equal((await stand("lang")).auslagen.length,0);
  assert.equal((await stand("lang")).abrechnungen[0].positionen.find(p=>p.id===trikots).rolle,"Anwärter");
  assert.equal((await stand("lang")).abrechnungen[0].positionen.find(p=>p.id===fahnen).topf,"assistenz");
  const zahlen = (token,aktion) => query("select public.freigabe_abrechnung_bestaetigen($1,$2,$3)",[token,id,aktion]);
  await assert.rejects(() => zahlen("fremd","pruefen"),/nicht gefunden/);
  await assert.rejects(() => zahlen("lang","bezahlt"),/zuerst die Rechnung prüfen/);
  await zahlen("lang","pruefen");
  await zahlen("lang","bezahlt");
  await zahlen("lang","bezahlt");
  assert.equal((await finanz()).bezahlt_cent,9450);
  assert.equal((await finanz()).offen_cent,0);
  assert.equal((await finanz()).positionen.find(p=>p.topf==="anwaerter").bezahlt_cent,7000);
  assert.equal(await query("select count(*)::int wert from public.test_mail"),0);
  assert.equal(await query("select count(*)::int wert from schiri_saison_intern.buchung"),0);
  console.log("Persönliche Auslagen: Vormerkung, Rollengrenzen, ein Beleg, keine Mails, keine Budgetbuchung und korrekte Erstattung.");
} finally {
  await db.close();
}
