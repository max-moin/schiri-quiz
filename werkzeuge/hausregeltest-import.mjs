import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {hrtKennung,originalAufgabenblatt} from "../src/website/hausregeltest.js";

const zitat = wert => "E'" + wert.replaceAll("\\","\\\\").replaceAll("'","''") + "'";
function zeit(x) {
  if(typeof x!=="string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?(?:Z|[+-]\d\d:\d\d)$/.test(x))throw new Error("Frist mit Datum, Uhrzeit und Zeitzone angeben.");
  const d=new Date(x), tag=x.slice(0,10), neutral=new Date(tag+"T00:00:00Z");
  if(!Number.isFinite(d.getTime()) || !Number.isFinite(neutral.getTime()) || neutral.toISOString().slice(0,10)!==tag)throw new Error("Frist ist ungültig.");
  return d.toISOString();
}

export function pruefeHrtImport(daten) {
  const {kennung,verein_id,verein_name,fragen}=daten;
  const teile=hrtKennung(daten);
  if(!teile)throw new Error("Kennung im Format hrt-2-2026-27 und die richtige Saison angeben.");
  const [nr,jahr,folge]=teile;
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(verein_id||"")
    || typeof verein_name!=="string" || !verein_name.trim() || verein_name.length>150 || /[\u0000-\u001f]/.test(verein_name))throw new Error("Vereins-ID und exakten Namen des Zielvereins prüfen.");
  if(!Array.isArray(fragen)||fragen.length<1||fragen.length>30||fragen.some(f=>typeof f!=="string"||f.trim().length<10||f.length>3000||/[\u0000\u0001]/.test(f)))throw new Error("Bitte 1 bis 30 vollständige Fragen aus dem Aufgabenblatt übernehmen.");
  const vorbereitung_bis=zeit(daten.vorbereitung_bis),endfassung_ab=zeit(daten.endfassung_ab),abgabe_bis=zeit(daten.abgabe_bis);
  if(vorbereitung_bis>endfassung_ab||endfassung_ab>=abgabe_bis)throw new Error("Vorbereitung, Überarbeitung und Abgabe zeitlich prüfen.");
  return {kennung,titel:`Hausregeltest ${nr} · ${jahr}/${folge}`,pdf:originalAufgabenblatt(daten),verein_id,verein_name,
    fragen:fragen.map(f=>f.trim()),vorbereitung_bis,endfassung_ab,abgabe_bis};
}

export function hrtInsertEntwurf(daten) {
  const t=pruefeHrtImport(daten);
  const id=zitat(t.verein_id)+"::uuid", name=zitat(t.verein_name), kennung=zitat(t.kennung);
  const titel=zitat(t.titel), fragen=zitat(JSON.stringify(t.fragen))+"::jsonb";
  const v=zitat(t.vorbereitung_bis)+"::timestamptz", e=zitat(t.endfassung_ab)+"::timestamptz", a=zitat(t.abgabe_bis)+"::timestamptz";
  let tag="$hrt$";
  while([name,titel,fragen].some(text=>text.includes(tag))) tag=tag.slice(0,-1)+"x$";
  return `-- ENTWURF: Nur mit ausdrücklich bestätigtem Test, Fristen und freigegebenem PDF anwenden.
begin;
set local lock_timeout = '4s';
do ${tag}
begin
  perform pg_advisory_xact_lock(hashtextextended(${id}::text, 30110));
  if not exists (select 1 from public.vereine where id=${id} and name=${name}) then
    raise exception 'Hausregeltest: Zielverein fehlt oder stimmt nicht überein';
  end if;
  if exists (select 1 from private.hausregeltests where verein_id=${id} and kennung=${kennung}) then
    if not exists (select 1 from private.hausregeltests where verein_id=${id} and kennung=${kennung}
      and (titel,fragen,vorbereitung_bis,endfassung_ab,abgabe_bis,aktiv)=(${titel},${fragen},${v},${e},${a},true)) then
      raise exception 'Hausregeltest: Kennung vorhanden; bestehende Fassung bleibt unverändert';
    end if;
    return;
  end if;
  if ${v} <= now() or exists (select 1 from private.hausregeltests where verein_id=${id}
    and (abgabe_bis >= ${a} or (aktiv and abgabe_bis > now()))) then
    raise exception 'Hausregeltest: Vorbereitung bereits beendet oder anderer Test noch offen/zeitlich neuer';
  end if;
  insert into private.hausregeltests (verein_id,kennung,titel,fragen,vorbereitung_bis,endfassung_ab,abgabe_bis,aktiv)
  values(${id},${kennung},${titel},${fragen},${v},${e},${a},true);
end ${tag};
commit;`;
}

// Validiert nur und gibt einen Entwurf aus. Kein Zugriff auf Supabase.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if(process.argv.length!==3)throw new Error("Aufruf: node werkzeuge/hausregeltest-import.mjs <geprüfte-testdaten.json>");
    const daten=JSON.parse(readFileSync(process.argv[2],"utf8"));
    const test=pruefeHrtImport(daten);
    const kopf=readFileSync(new URL("../"+test.pdf,import.meta.url)).subarray(0,5).toString("ascii");
    if(kopf!=="%PDF-")throw new Error("Das Original-Aufgabenblatt ist keine PDF-Datei.");
    console.error(`Nur vorbereitet: ${test.titel} · ${test.fragen.length} Fragen · ${test.pdf}`);
    console.log(hrtInsertEntwurf(daten));
  } catch(e) { console.error(e.message); process.exitCode=1; }
}
