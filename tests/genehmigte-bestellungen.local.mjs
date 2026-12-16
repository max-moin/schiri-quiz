import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const args = process.argv.slice(2);
if (args.length !== 1) throw Error('Aufruf vom Repo-Verzeichnis: node tests/genehmigte-bestellungen.local.mjs <pglite/index.js>');
const [pglite] = args;
const {PGlite} = await import(pathToFileURL(pglite));
const db = new PGlite();
try {
  const fixtures = new URL('./fixtures/genehmigte-bestellungen/',import.meta.url);
  for (const datei of [new URL('basis-fixture.sql',fixtures),
    'supabase/migrations/20261215225428_beschaffung_stiller_nachtrag.sql',
    'supabase/migrations/20261215232933_vereinsbeschaffung_kostenstellen_und_finanzstand.sql',
    'supabase/migrations/20261216123111_genehmigte_vereinsbestellungen.sql',
    new URL('genehmigte-bestellungen-rollback.sql',fixtures),
    new URL('prozesskette-nachtrag-rollback.sql',fixtures)]) await db.exec(await readFile(datei,'utf8'));
  console.log('Genehmigte Bestellungen: Kaufzustände, reale Beträge, Wiederholung, Rechte, normaler Freigabeweg, keine Mail und keine Budgetbuchung bestanden.');
} finally {
  await db.close();
}
