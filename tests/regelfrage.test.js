import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { istRegelfrage, regelfrageStatus } from "../src/features/regelfrage.js";

const lies = (pfad) => readFileSync(new URL("../" + pfad, import.meta.url), "utf8");

test("Regelfragen werden von Vorschlägen und Szenen unterschieden", () => {
  assert.equal(istRegelfrage({ medium: "text", begruendung: "", beleg: "" }), true);
  assert.equal(istRegelfrage({ medium: "text", begruendung: "Weil Regel 12 das so sagt", beleg: "Regelheft" }), false);
  assert.equal(istRegelfrage({ medium: "video", begruendung: "", beleg: "https://video.example/1" }), false);
});

test("Aus Angenommen wird Beantwortet oder Kommt ins Wochenquiz", () => {
  assert.equal(regelfrageStatus({ status: "angenommen" }), "beantwortet");
  assert.equal(regelfrageStatus({ status: "angenommen", uebernommene_frage_id: "x" }), "im_quiz");
  assert.equal(regelfrageStatus({ status: "eingereicht" }), "eingereicht");
});

test("Der kurze Weg verlangt nur den Text und ist vorausgewählt", () => {
  const html = lies("frage-vorschlagen.html"), js = lies("src/website/frage-vorschlagen.js");
  const felder = html.match(/<fieldset id="regelfrage-felder"[\s\S]*?<\/fieldset>/)[0];
  assert.equal((felder.match(/required/g) || []).length, 1);
  assert.match(js, /"schiri_regelfrage_stellen"/);
});

test("Die Datenbank lockert die Mindestangaben nur für Regelfragen", () => {
  const sql = lies("supabase/migrations/20261224000322_regelfrage_stellen.sql");
  assert.equal((sql.match(/nur_frage',''\)='true' then 0 else (40|20) end/g) || []).length, 2);
  assert.match(sql, /v_verein:=public\.schiri_pin_pruefen/);
  assert.match(sql, /revoke all on function public\.schiri_regelfrage_stellen/);
});
