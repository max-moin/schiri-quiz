import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Releaseprüfung nach der Migration und vor/ nach Veröffentlichung der Clients.
// Testet mit einer neuen, nicht existierenden ID. Keine echten Termine ändern.
const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, KICKERS_OBMANN_PASSWORT } = process.env;
assert.ok(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY && KICKERS_OBMANN_PASSWORT,
  "SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY und KICKERS_OBMANN_PASSWORT sicher bereitstellen");
const rpc = async (name, args) => {
  const response = await fetch(new URL(`/rest/v1/rpc/${name}`, SUPABASE_URL), {
    method: "POST",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json();
  return {status: response.status, code: data?.code, data};
};

const app = await rpc("obmann_termin_absagen", {
  p_passwort: KICKERS_OBMANN_PASSWORT, p_termin_id: randomUUID(),
});
assert.equal(app.code, "22023", `App-RPC: unerwartete Antwort (HTTP ${app.status})`);
const web = await rpc("website_terminstatus", {p_seitenschluessel: "loebtauer-kickers", p_absagen: null});
assert.equal(web.code, "42501", `Website-RPC: unerwartete Antwort (HTTP ${web.status})`);
const liste = await rpc("oeffentliche_termine_mit_fortbildung", {p_seitenschluessel: "loebtauer-kickers"});
assert.equal(liste.status, 200);
assert.ok(Array.isArray(liste.data) && liste.data.every(t => Object.hasOwn(t, "abgesagt_am")),
  "Öffentliche Terminsicht muss den Absagestatus liefern");
console.log("Live-Prüfung bestanden: App-RPC, Schutz des Web-RPC und öffentlicher Absagestatus.");
