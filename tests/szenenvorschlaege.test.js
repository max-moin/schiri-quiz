import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { szenenTitel, szenenVorschlag } from "../src/features/szenenvorschlag.js";

const lies = (pfad) => readFileSync(new URL("../"+pfad,import.meta.url),"utf8");
const beispiel = {partie:"  Betis –  Como ",stichwort:" Rote   Karte? ",link:"https://video.example/clip?t=71",ausschnitt:"01:11",notiz:""};

test("Aus Partie und Entscheidungsfrage entsteht der gleiche Titel wie auf dem Server",()=>{
  assert.equal(szenenTitel(beispiel.partie,beispiel.stichwort),"Betis – Como: Rote Karte?");
  assert.deepEqual(szenenVorschlag(beispiel),{p_partie:"Betis – Como",p_stichwort:"Rote Karte?",
    p_video_url:beispiel.link,p_ausschnitt:"01:11",p_notiz:""});
});

test("Pflichtfelder und sichere Videolinks; Ausschnitt und Notiz sind optional",()=>{
  assert.equal(szenenVorschlag({...beispiel,partie:""}).feld,"szene-partie");
  assert.equal(szenenVorschlag({...beispiel,stichwort:" "}).feld,"szene-stichwort");
  for(const link of ["javascript:alert(1)","https://name@beispiel.test/clip","https://beispiel.test/hat leer" ,"https://beispiel.test:999999/clip"]){
    assert.equal(szenenVorschlag({...beispiel,link}).feld,"szene-link");
  }
  assert.equal(szenenVorschlag({...beispiel,ausschnitt:""}).p_ausschnitt,"");
});

test("Drei Einreichungswege: inaktive Formularfelder blockieren die aktive Variante nicht",()=>{
  const html=lies("frage-vorschlagen.html"), js=lies("src/website/frage-vorschlagen.js");
  assert.match(html,/id="ziel-regelfrage"[^>]+checked/);
  assert.match(html,/id="wochenquiz-felder"[^>]+hidden disabled/);
  assert.match(html,/id="szene-felder"[^>]+hidden disabled/);
  assert.match(js,/if\(istSzene\(\)\)return speichereSzene/);
  assert.match(js,/schiri_szenenvorschlag_speichern/);
  assert.match(js,/schiri_fragenvorschlag_speichern/);
  assert.match(js,/inhalt\?\.ziel!=="entscheiden"/);
});
