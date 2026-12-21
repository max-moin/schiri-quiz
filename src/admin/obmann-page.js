import { VEREIN, DATENBANK, ALTERSKLASSEN, TURNIER, FAHRTKOSTEN, VEREINE, AUSFALL_ANTEIL } from "../../verein.config.js";
import { standardSpesenKonfiguration } from "../website/spesen-config.js";
import {
  abmelden,
  authentifizierungsStand,
  mitPasswortAnmelden,
  totpBestaetigen,
  totpEinrichten,
} from "./obmann-auth.js";
import { erstelleSpesenEditor } from "./spesen-editor.js";
import { erstelleRegelnEditor } from "./regeln-editor.js";
import { erstelleVorlagenEditor } from "./vorlagen-editor.js";
import { erstelleUnterlagenEditor } from "./unterlagen-editor.js";
import { erstelleBilderEditor } from "./bilder-editor.js";
import { erstelleTexteEditor } from "./texte-editor.js";
import { erstelleFreigabeEditor } from "./freigabe-editor.js";
import { erstelleTerminfindungEditor } from "./terminfindung-editor.js";
import { erstelleTerminstatusEditor } from "./terminstatus-editor.js";
import { erstelleSoccergolfEditor } from "./soccergolf-editor.js";
import { erstelleHausregeltestEditor } from "./hausregeltest-editor.js";
import { erstelleTestphaseAuswertung } from "./testphase-auswertung.js";
import { erstelleBeobachtenAuswertung } from "./beobachten-auswertung.js";
import { erstelleFreigabenEditor } from "./freigaben-editor.js";

const client = window.supabase.createClient(
  DATENBANK.adresse,
  DATENBANK.oeffentlicherSchluessel,
);

const $ = (id) => document.getElementById(id);
const ansichten = ["laden", "login", "totpSetup", "totpCode", "keinZugriff", "editor"];
let aktiverFaktor = null;
let aktuellerBenutzer = null;
let editorenGestartet = false;

const fallback = standardSpesenKonfiguration({
  altersklassen: ALTERSKLASSEN,
  turnier: TURNIER,
  fahrtkosten: FAHRTKOSTEN,
  vereine: VEREINE,
  ausfallAnteil: AUSFALL_ANTEIL,
});

function zeige(name) {
  ansichten.forEach((id) => { $(id).hidden = id !== name; });
}

function fehler(text = "") {
  const box = $("authFehler");
  box.textContent = text;
  box.hidden = !text;
}

async function hatRedaktionsrecht() {
  const ergebnis = await client
    .from("website_redakteure")
    .select("seitenschluessel")
    .eq("seitenschluessel", VEREIN.seitenschluessel)
    .maybeSingle();
  if (ergebnis.error) throw ergebnis.error;
  return !!ergebnis.data;
}

async function oeffneEditor() {
  if (!await hatRedaktionsrecht()) {
    zeige("keinZugriff");
    return;
  }
  $("editorVerein").textContent = VEREIN.name;
  zeige("editor");
  if (!editorenGestartet) {
    editorenGestartet = true;
    erstelleHausregeltestEditor({wurzel:document.querySelector('[data-admin-bereich="hausregeltest"]'),client});
    erstelleTestphaseAuswertung({wurzel:document.querySelector('[data-admin-bereich="testphase"]'),client});
    erstelleBeobachtenAuswertung({wurzel:document.querySelector('[data-admin-bereich="beobachten"]'),client});
    erstelleTerminstatusEditor({wurzel:document.querySelector('[data-admin-unterbereich="feste-termine"]'),client,verein:VEREIN});
    erstelleSoccergolfEditor({wurzel:document.querySelector('[data-admin-unterbereich="soccergolf"]'),client});
    erstelleFreigabenEditor({
      wurzel: document.querySelector('[data-admin-bereich="sichtbarkeit"]'),
      client, verein: VEREIN, benutzer: aktuellerBenutzer,
    });
    erstelleSpesenEditor({
      wurzel: document.querySelector('[data-admin-bereich="spesen"]'),
      client, verein: VEREIN, fallback, benutzer: aktuellerBenutzer,
    });
    erstelleRegelnEditor({
      wurzel: document.querySelector('[data-admin-bereich="regeln"]'),
      client, verein: VEREIN, benutzer: aktuellerBenutzer,
    });
    erstelleVorlagenEditor({
      wurzel: document.querySelector('[data-admin-bereich="vorlagen"]'),
      client, verein: VEREIN, benutzer: aktuellerBenutzer,
    });
    erstelleUnterlagenEditor({
      wurzel: document.querySelector('[data-admin-bereich="unterlagen"]'),
      client, verein: VEREIN, benutzer: aktuellerBenutzer,
    });
    // Die Bilder brauchen zusaetzlich den Storage-Teil des Clients: die
    // Datei geht in den Bucket, nur die fertige Adresse wandert spaeter
    // ueber dieselbe Veroeffentlichung wie die anderen Bereiche.
    erstelleBilderEditor({
      wurzel: document.querySelector('[data-admin-unterbereich="bilder"]'),
      client, verein: VEREIN, benutzer: aktuellerBenutzer,
    });
    // Die Texte der oeffentlichen Seiten. Ohne Veroeffentlichung
    // bleibt stehen, was im HTML steht - der Editor zeigt diesen
    // Ausgangsstand neben jedem Feld an.
    erstelleTexteEditor({
      wurzel: document.querySelector('[data-admin-unterbereich="texte"]'),
      client, verein: VEREIN, benutzer: aktuellerBenutzer,
    });
    // Freigabe laeuft - wie die Terminsuche - ueber das gemeinsame
    // Obmann-Passwort, nicht ueber Supabase Auth. Deshalb weder verein
    // noch benutzer.
    erstelleFreigabeEditor({
      wurzel: document.querySelector('[data-admin-bereich="freigabe"]'),
      client, verein: VEREIN,
    });
    // Die Terminsuche braucht weder verein noch benutzer: sie arbeitet
    // nicht auf den website_-Tabellen mit RLS-Policies, sondern auf den
    // gemeinsamen Vereinstabellen hinter den geprueften Obmann-Funktionen.
    erstelleTerminfindungEditor({
      wurzel: document.querySelector('[data-admin-unterbereich="terminsuche"]'),
      client,
    });
  }
}

document.querySelectorAll('[data-unterbereich]').forEach(knopf => {
  knopf.addEventListener('click',()=>{
    const gruppe=knopf.closest('[data-admin-bereich]');
    gruppe.querySelectorAll('[data-admin-unterbereich]').forEach(el=>{el.hidden=el.dataset.adminUnterbereich!==knopf.dataset.unterbereich;});
    gruppe.querySelectorAll('[data-unterbereich]').forEach(el=>el.setAttribute('aria-pressed',String(el===knopf)));
  });
});
document.querySelectorAll("[data-bereich-knopf]").forEach((knopf) => {
  knopf.addEventListener("click", () => {
    const bereich = knopf.dataset.bereichKnopf;
    document.querySelectorAll("[data-bereich-knopf]").forEach((element) => {
      element.setAttribute("aria-pressed", String(element === knopf));
    });
    document.querySelectorAll("[data-admin-bereich]").forEach((element) => {
      element.hidden = element.dataset.adminBereich !== bereich;
    });
    document.querySelector(".admin-bereich-nav").scrollIntoView({ behavior: "smooth", block: "start" });
  });
});

async function route() {
  fehler();
  zeige("laden");
  try {
    const stand = await authentifizierungsStand(client);
    if (!stand.angemeldet) {
      zeige("login");
      return;
    }
    aktuellerBenutzer = stand.benutzer;
    if (stand.aal2) {
      await oeffneEditor();
      return;
    }
    if (stand.faktor) {
      aktiverFaktor = stand.faktor.id;
      zeige("totpCode");
      $("totpLoginCode").focus();
      return;
    }

    const enrollment = await totpEinrichten(client, stand.unbestaetigteFaktoren);
    aktiverFaktor = enrollment.id;
    $("totpQr").src = enrollment.totp.qr_code;
    $("totpSecret").textContent = enrollment.totp.secret;
    zeige("totpSetup");
    $("totpSetupCode").focus();
  } catch (error) {
    fehler(error.message || "Anmeldung fehlgeschlagen.");
    zeige("login");
  }
}

$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  fehler();
  const knopf = event.currentTarget.querySelector("button");
  knopf.disabled = true;
  try {
    await mitPasswortAnmelden(client, $("email").value, $("passwort").value);
    $("passwort").value = "";
    await route();
  } catch (error) {
    fehler(error.message || "E-Mail oder Passwort stimmt nicht.");
  } finally {
    knopf.disabled = false;
  }
});

// Adresse und Schluessel gehen ausdruecklich mit: die MFA-Anfragen
// setzen ihren Authorization-Header selbst (siehe obmann-auth.js).
const ZUGANG = Object.freeze({
  adresse: DATENBANK.adresse,
  schluessel: DATENBANK.oeffentlicherSchluessel,
});

async function codePruefen(input) {
  fehler();
  try {
    await totpBestaetigen(client, aktiverFaktor, input.value, ZUGANG);
    input.value = "";
    await route();
  } catch (error) {
    fehler(error.message || "Der 2FAS-Code konnte nicht bestätigt werden.");
  }
}

let pruefungLaeuft = false;
function bindeCodeFormular(formularId, feldId) {
  $(formularId).addEventListener("submit", async (event) => {
    event.preventDefault();
    if (pruefungLaeuft) return;
    pruefungLaeuft = true;
    const knopf = event.currentTarget.querySelector("button");
    if (knopf) knopf.disabled = true;
    try {
      await codePruefen($(feldId));
    } finally {
      pruefungLaeuft = false;
      if (knopf) knopf.disabled = false;
    }
  });
}
bindeCodeFormular("totpSetupForm", "totpSetupCode");
bindeCodeFormular("totpCodeForm", "totpLoginCode");

document.querySelectorAll("[data-abmelden]").forEach((knopf) => {
  knopf.addEventListener("click", async () => {
    await abmelden(client);
    window.location.reload();
  });
});

route();
