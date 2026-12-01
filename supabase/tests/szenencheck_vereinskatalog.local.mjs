import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

// Benötigt den absoluten Pfad zu pglite/dist/index.js. Kein Netz oder Live-DB.
const {PGlite} = await import(pathToFileURL(process.argv[2]));
const db = new PGlite();
const A = "00000000-0000-4000-8000-000000000001";
const B = "00000000-0000-4000-8000-000000000002";
const C = "00000000-0000-4000-8000-000000000003";
const ID = "AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE";
const vorhanden = {id:ID, titel:"Fiktive Frage", kontext:"", video:"https://www.youtube.com/watch?v=0123456789A",
  start:"0:00", ende:"0:20", antwortart:"pfiff"};
const katalog = (...vorlagen) => ({version:1,vorlagen});
let pruefungen = 0;
const pruefe = (text, fn) => Promise.resolve().then(fn).then(() => { pruefungen++; console.log("OK " + text); });

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema private;
    create table public.vereine (id uuid primary key, name text not null);
    insert into public.vereine values ('${A}', 'Löbtauer Kickers'), ('${B}', 'Familie & Freunde'), ('${C}', 'Beta-Test');
    -- Simuliert nur den Vertrag der bestehenden Obmann-Prüfung, keine echte Kennung.
    create function public.obmann_verein(p_passwort text) returns uuid language sql
      return case p_passwort when 'synthetisch-a' then '${A}'::uuid when 'synthetisch-b' then '${B}'::uuid when 'synthetisch-c' then '${C}'::uuid else null end;
    -- Kein USAGE für private: der öffentliche Wrapper muss trotzdem sicher delegieren.
    revoke all on schema private from public, anon, authenticated, service_role;
  `);
  const migrationen = new URL("../migrations/", import.meta.url);
  const datei = (await readdir(migrationen)).find(n => /^\d{14}_szenencheck_gemeinsamer_katalog\.sql$/.test(n));
  assert.ok(datei, "Migration fehlt");
  await db.exec(await readFile(new URL(datei, migrationen), "utf8"));
  const rpc = async (pass, verein, aktion, revision = null, stand = null) =>
    (await db.query("select public.obmann_szenencheck_katalog($1,$2,$3,$4,$5::jsonb) as r",
      [pass, verein, aktion, revision, stand === null ? null : JSON.stringify(stand)])).rows[0].r;
  const lesen = (pass = "synthetisch-a", verein = A) => rpc(pass, verein, "lesen");
  const schreiben = (revision, stand) => rpc("synthetisch-a", A, "speichern", revision, stand);

  await db.exec("set role anon");
  await pruefe("kein Tabellenzugriff und keine private Funktion ohne Schema-Zugang", async () => {
    await assert.rejects(db.exec("select * from private.szenencheck_vereinskatalog"), {code:"42501"});
    await assert.rejects(db.exec("select private.szenencheck_utf16_laenge('test')"), {code:"42501"});
  });
  await pruefe("kein Teilnehmerzugang, keine leere Kennung, kein Vereinswechsel via Request", async () => {
    for (const [pass,verein] of [["1234",A],["",A],["synthetisch-a",B],["synthetisch-b",A],["synthetisch-c",C],["synthetisch-a",null]]) {
      await assert.rejects(lesen(pass,verein), {code:"42501"});
    }
    await assert.rejects(rpc("synthetisch-b",A,"speichern",0,katalog(vorhanden)), {code:"42501"});
  });
  await pruefe("leerer Start, keine automatische Anlage", async () => {
    assert.deepEqual(await lesen(), {status:"ok",vereinID:A,vereinsname:"Löbtauer Kickers · Familie & Freunde",revision:0,katalog:katalog()});
  });
  await pruefe("beide Redaktionen lesen denselben Katalog; kein Zugriff für dritten Verein", async () => {
    const r = await schreiben(0,katalog(vorhanden));
    assert.equal(r.revision,1);
    assert.deepEqual(r.katalog,katalog(vorhanden));
    assert.equal((await lesen("synthetisch-b",B)).revision,1);
    assert.deepEqual((await lesen("synthetisch-b",B)).katalog,r.katalog);
    await assert.rejects(lesen("synthetisch-c",C), {code:"42501"});
    assert.deepEqual((await lesen()).katalog,r.katalog);
  });
  await pruefe("zwei Geräte, nur erster Schreibvorgang gewinnt; Neuerstellung überschreibt nicht", async () => {
    const basisA = await lesen(), basisB = await lesen("synthetisch-b",B);
    const neu = katalog({...vorhanden,titel:"Erstes Gerät"});
    assert.equal((await schreiben(basisA.revision,neu)).revision,2);
    const konflikt = await rpc("synthetisch-b",B,"speichern",basisB.revision,katalog({...vorhanden,titel:"Zweites Gerät"}));
    assert.equal(konflikt.status,"konflikt");
    assert.equal(konflikt.revision,2);
    assert.deepEqual(konflikt.katalog,neu);
    assert.equal((await schreiben(0,katalog())).status,"konflikt");
    assert.deepEqual((await lesen()).katalog,neu);
  });
  await pruefe("private Felder, fremde URL, ungültige Textlänge, doppelte IDs und Paketversion abgewiesen", async () => {
    const fehlerhafte = [katalog({...vorhanden,clipPfad:"privat/datei.mp4"}),
      katalog({...vorhanden,feldentscheidung:"intern"}), katalog({...vorhanden,video:"https://example.test/clip"}),
      katalog({...vorhanden,titel:"⚽".repeat(141)}), katalog({...vorhanden,titel:"🎬".repeat(71)}),
      katalog({...vorhanden,titel:"\t\n"}), katalog(vorhanden,{...vorhanden,id:ID.toLowerCase()}),
      {version:2,vorlagen:[]}, {version:1,vorlagen:{}}, katalog({...vorhanden,start:null})];
    for (const stand of fehlerhafte) await assert.rejects(schreiben(2,stand), {code:"22023"});
    assert.equal((await lesen()).revision,2);
  });
  await pruefe("authentifizierte Rolle hat ebenso nur geprüften RPC-Zugriff", async () => {
    await db.exec("set role authenticated");
    assert.equal((await lesen()).revision,2);
    await assert.rejects(lesen("1234",A),{code:"42501"});
    await assert.rejects(db.exec("select * from private.szenencheck_vereinskatalog"),{code:"42501"});
  });
  await pruefe("Leerung mit neuer Version, alter Stand kann keine gelöschten Vorlagen zurückbringen", async () => {
    const r = await schreiben(2,katalog());
    assert.equal(r.revision,3);
    assert.equal((await schreiben(2,katalog(vorhanden))).status,"konflikt");
    assert.deepEqual((await lesen()).katalog,katalog());
  });
  console.log(`${pruefungen} SQL-Prüfgruppen bestanden (isoliertes PostgreSQL).`);
} finally {
  await db.close();
}
