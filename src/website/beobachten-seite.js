// ============================================================
//  Beobachten (21.12.2026) · Kleber zur Vereinsseite
// ------------------------------------------------------------
//  Versteckte Seite, noch nicht verlinkt (Bauplan im Vault „Konzept
//  Beobachten“, Abschnitt 19, Stufen B3 und B4).
//
//  Erfassen geht immer, auch ohne Netz und ohne Anmeldung: Alles landet
//  zuerst im Browser-Speicher (IndexedDB, notfalls localStorage). Mit
//  Anmeldung wird jeder Vorgang an den Server gemeldet (Migration
//  beobachten_notizen); fehlt Netz, bleibt er in der Warteschlange.
//
//  Fachlogik, Live-Ansicht, Speicher und Abgleich liegen eigenständig in
//  src/beobachten/ und kennen die Vereinsseite nicht.
// ============================================================
import { DATENBANK } from "../../verein.config.js";
import { erstelleAnlegen } from "../beobachten/ui/anlegen.js";
import { erstelleBeobachtung } from "../beobachten/ui/live.js";
import { erstelleNachbereitung } from "../beobachten/ui/nachbereitung.js";
import { INHALT_FELDER } from "../beobachten/kern/nachbesprechung.js";
import { leererZustand } from "../beobachten/kern/notizen.js";
import { arbeitsstand, spielTitel } from "../beobachten/kern/belegliste.js";
import { phasenName } from "../beobachten/kern/spielformat.js";
import { erstelleTextSpeicher, oeffneIdbSpeicher } from "../beobachten/adapter/speicher.js";
import { erstelleAbgleich, vomServer, zusammenfuehren } from "../beobachten/adapter/abgleich.js";

const anmeldung = globalThis.SchiriSeitenAnmeldung?.anmeldung
  || globalThis.SchiriAnmeldung.erstelleAnmeldung({
    adresse: DATENBANK.adresse,
    oeffentlicherSchluessel: DATENBANK.oeffentlicherSchluessel,
  });
const loginDialog = globalThis.SchiriSeitenAnmeldung?.loginDialog || null;
const rpc = globalThis.SchiriRpc.erstelleRpc({
  adresse: DATENBANK.adresse,
  oeffentlicherSchluessel: DATENBANK.oeffentlicherSchluessel,
});

const ALTER_SCHLUESSEL = "beobachten.v1"; // Stand B2 (nur localStorage)
const NOT_SCHLUESSEL = "beobachten.speicher";
const $ = (id) => document.getElementById(id);
const heute = () => new Date().toLocaleDateString("sv-SE");
const datumText = (iso) => (iso ? new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(`${iso}T12:00:00`)) : "");

let speicher = null;
let abgleich = null;
let live = null;
let nach = null;
let syncText = "";

// ---------- Speicher ----------
async function speicherOeffnen() {
  try {
    return await oeffneIdbSpeicher();
  } catch {
    // Ohne IndexedDB (z. B. manche private Fenster): localStorage als Notlösung.
    return erstelleTextSpeicher({ lies: () => localStorage.getItem(NOT_SCHLUESSEL), schreibe: (t) => localStorage.setItem(NOT_SCHLUESSEL, t) });
  }
}

// Beobachtungen aus Stufe B2 einmalig übernehmen.
async function altbestandUebernehmen() {
  let alt;
  try { alt = JSON.parse(localStorage.getItem(ALTER_SCHLUESSEL) || "null"); } catch { alt = null; }
  if (!alt) return;
  for (const b of Object.values(alt)) await speicher.schreiben({ ...b, geaendertMs: Date.parse(b.geaendertAm) || Date.now() }, null);
  localStorage.removeItem(ALTER_SCHLUESSEL);
}

// ---------- Server ----------
// Auf einem geteilten Gerät gehört jede Beobachtung der Anmeldung, mit der
// sie zuerst gesichert wurde; eine andere Anmeldung sendet sie nicht.
async function senden(fassung, vorgaenge, lokal) {
  const person = anmeldung.lesen();
  if (!person) return { ok: false, fehler: "nicht angemeldet" };
  if (lokal.besitzer && lokal.besitzer !== person.id) return { ok: false, fehler: "andere Anmeldung" };
  const { error } = await rpc.rpc("schiri_beobachtung_abgleichen", {
    p_schiedsrichter_id: person.id, p_pin: person.pin, p_beobachtung: fassung, p_vorgaenge: vorgaenge,
  });
  if (error) return { ok: false, fehler: error.message };
  if (!lokal.besitzer) await speicher.uebernehmen({ ...lokal, besitzer: person.id });
  return { ok: true };
}

function syncStatus({ art, fehler }) {
  const person = anmeldung.lesen();
  if (art === "ok") syncText = "Gesichert";
  else if (art === "laeuft") syncText = "Sichert online …";
  else if (!person || fehler === "nicht angemeldet") syncText = "Nur auf diesem Gerät";
  else if (fehler === "andere Anmeldung") syncText = "Andere Anmeldung, nicht gesichert";
  else syncText = "Offline, auf dem Gerät gespeichert";
  live?.setzeStatus(syncText, art === "fehler" ? "" : art === "ok" ? "ok" : "");
  zeigeZugang();
}

function abgleichen() {
  if (!anmeldung.lesen()) { syncStatus({ art: "fehler", fehler: "nicht angemeldet" }); return Promise.resolve(false); }
  return abgleich.abgleichen().catch(() => false);
}

// Eigene Beobachtungen vom Server holen (z. B. neues Gerät).
async function vomServerLaden() {
  const person = anmeldung.lesen();
  if (!person) return;
  const { data, error } = await rpc.rpc("schiri_beobachtungen", { p_schiedsrichter_id: person.id, p_pin: person.pin });
  if (error || !Array.isArray(data)) return;
  const server = data.map((z) => ({ ...vomServer(z, leererZustand), besitzer: person.id }));
  const offenIds = new Set((await speicher.ausstehend()).map((e) => e.beobachtungId));
  const lokal = await speicher.alle();
  const { uebernehmen } = zusammenfuehren(lokal, server, offenIds);
  for (const b of uebernehmen) await speicher.uebernehmen(b);
  // Teilen ist Serverstand: auch bei neuerer lokaler Fassung übernehmen.
  const neu = new Set(uebernehmen.map((b) => b.id));
  for (const sb of server) {
    const lb = lokal.find((b) => b.id === sb.id);
    if (lb && !neu.has(sb.id) && JSON.stringify(lb.geteilt ?? null) !== JSON.stringify(sb.geteilt)) await speicher.uebernehmen({ ...lb, geteilt: sb.geteilt });
  }
}

// Vom Obmann freigegebene Nachbesprechungen.
async function zeigeGespraeche() {
  const person = anmeldung.lesen();
  const ziel = $("bo-gespraeche-liste");
  if (!person) { $("bo-gespraeche").hidden = true; return; }
  const { data, error } = await rpc.rpc("schiri_nachbesprechungen", { p_schiedsrichter_id: person.id, p_pin: person.pin });
  if (error || !Array.isArray(data) || !data.length) { $("bo-gespraeche").hidden = true; return; }
  ziel.replaceChildren(...data.map((n) => {
    const d = document.createElement("details");
    d.className = "b-karte b-aufklapper bo-gespraech";
    const kopf = document.createElement("summary");
    kopf.textContent = [n.titel, datumText(n.datum)].filter(Boolean).join(" · ");
    d.append(kopf);
    for (const f of INHALT_FELDER) {
      const text = String(n.inhalt?.[f.id] || "").trim();
      if (!text) continue;
      const h = document.createElement("h3");
      h.textContent = f.wort;
      const p = document.createElement("p");
      p.className = "bo-mehrzeilig";
      p.textContent = text;
      d.append(h, p);
    }
    return d;
  }));
  $("bo-gespraeche").hidden = false;
}

// ---------- Anzeige ----------
function zeigeZugang() {
  const person = anmeldung.lesen();
  $("bo-zugang").hidden = Boolean(person);
  $("bo-sync").textContent = person ? syncText : "";
  $("bo-sync").hidden = !person || !syncText;
}

async function oeffnen(id) {
  const b = await speicher.lesen(id);
  if (!b) return;
  $("bo-live").hidden = false;
  document.body.classList.add("bo-vollbild");
  live = erstelleBeobachtung({
    wurzel: $("bo-live"),
    beobachtung: b,
    beiAenderung: async (stand, op) => {
      const person = anmeldung.lesen();
      await speicher.schreiben({ ...stand, besitzer: stand.besitzer || person?.id || null, geaendertMs: Date.now() }, op);
      // Erst nach „Gespeichert“ den Online-Stand melden, sonst überschreibt die Ansicht ihn.
      setTimeout(() => { void abgleichen(); }, 0);
      return true;
    },
    beiVerlassen: async () => {
      liveSchliessen();
      await zeigeBestand();
    },
    beiNachbereiten: async () => {
      liveSchliessen();
      await nachbereiten(id);
    },
  });
}

function liveSchliessen() {
  live.zerstoeren();
  live = null;
  $("bo-live").hidden = true;
  document.body.classList.remove("bo-vollbild");
}

// Erst sichern, dann teilen: der Server nimmt nur Gesichertes an.
async function teilen(id, ereignisse) {
  let person = anmeldung.lesen();
  if (!person && loginDialog) {
    const ergebnis = await loginDialog.oeffne({ grund: "Zum Teilen mit dem Obmann bitte anmelden." });
    if (ergebnis.status === "angemeldet") person = anmeldung.lesen();
  }
  if (!person) return { ok: false, fehler: "Zum Teilen bitte anmelden." };
  const b = await speicher.lesen(id);
  if (b.besitzer && b.besitzer !== person.id) return { ok: false, fehler: "Diese Beobachtung gehört zu einer anderen Anmeldung." };
  await abgleichen();
  if ((await speicher.ausstehend()).some((e) => e.beobachtungId === id)) return { ok: false, fehler: "Erst online sichern: gerade keine Verbindung." };
  const { error } = await rpc.rpc("schiri_beobachtung_teilen", { p_schiedsrichter_id: person.id, p_pin: person.pin, p_beobachtung_id: id, p_ereignisse: ereignisse });
  if (error) return { ok: false, fehler: "Teilen hat nicht geklappt. Bitte später noch einmal." };
  const geteilt = ereignisse.length ? { ids: ereignisse.map((e) => e.id), am: new Date().toISOString() } : null;
  await speicher.uebernehmen({ ...(await speicher.lesen(id)), geteilt });
  return { ok: true, geteilt };
}

function drucken() {
  document.body.classList.add("bo-drucken");
  addEventListener("afterprint", () => document.body.classList.remove("bo-drucken"), { once: true });
  print();
}

async function nachbereiten(id) {
  const b = await speicher.lesen(id);
  if (!b) return;
  $("bo-start").hidden = true;
  $("bo-nach").hidden = false;
  nach = erstelleNachbereitung({
    wurzel: $("bo-nach"),
    beobachtung: b,
    beiTeilen: (ereignisse) => teilen(id, ereignisse),
    beiRueckmeldung: async (r) => {
      const stand = await speicher.lesen(id);
      await speicher.schreiben({ ...stand, rueckmeldung: r, geaendertMs: Date.now() }, null);
      void abgleichen();
      return true;
    },
    beiSpiel: async (spiel) => {
      const stand = await speicher.lesen(id);
      await speicher.schreiben({ ...stand, spiel, geaendertMs: Date.now() }, null);
      void abgleichen();
      return true;
    },
    beiDrucken: drucken,
    beiZurueck: async () => {
      nach.zerstoeren();
      nach = null;
      $("bo-nach").hidden = true;
      $("bo-start").hidden = false;
      await zeigeBestand();
    },
  });
  scrollTo(0, 0);
}

async function loeschen(b) {
  if (!confirm(`„${spielTitel(b.spiel)}“ mit allen Notizen endgültig löschen? Das lässt sich nicht rückgängig machen.`)) return;
  const person = anmeldung.lesen();
  if (b.besitzer) {
    if (!person || person.id !== b.besitzer) { alert("Zum Löschen bitte mit dem Zugang anmelden, mit dem die Beobachtung gesichert wurde."); return; }
    const { error } = await rpc.rpc("schiri_beobachtung_loeschen", { p_schiedsrichter_id: person.id, p_pin: person.pin, p_beobachtung_id: b.id });
    if (error) { alert("Löschen braucht eine Internetverbindung. Bitte später noch einmal."); return; }
  }
  await speicher.loeschen(b.id);
  await zeigeBestand();
}

async function zeigeBestand() {
  const person = anmeldung.lesen();
  const liste = (await speicher.alle())
    .filter((b) => !b.besitzer || !person || b.besitzer === person.id)
    .sort((a, b) => (b.geaendertMs || 0) - (a.geaendertMs || 0));
  $("bo-bestand").hidden = !liste.length;
  $("bo-liste").replaceChildren(...liste.map((b) => {
    const li = document.createElement("li");
    const knopf = document.createElement("button");
    knopf.type = "button";
    const titel = document.createElement("strong");
    titel.textContent = spielTitel(b.spiel);
    const info = document.createElement("small");
    info.textContent = `${datumText(b.spiel?.datum)} · ${phasenName(b.format, b.phase)} · ${arbeitsstand(b.zustand).notizen} Notizen`;
    knopf.append(titel, info);
    knopf.className = "bo-eintrag";
    knopf.addEventListener("click", () => (b.phase === "ende" ? nachbereiten(b.id) : oeffnen(b.id)));
    const nachKnopf = document.createElement("button");
    nachKnopf.type = "button";
    nachKnopf.className = "bo-loeschen";
    nachKnopf.textContent = b.phase === "ende" ? "Notizen" : "Nachbereiten";
    nachKnopf.setAttribute("aria-label", `${spielTitel(b.spiel)} ${b.phase === "ende" ? "live öffnen" : "nachbereiten"}`);
    nachKnopf.addEventListener("click", () => (b.phase === "ende" ? oeffnen(b.id) : nachbereiten(b.id)));
    const weg = document.createElement("button");
    weg.type = "button";
    weg.className = "bo-loeschen";
    weg.textContent = "Löschen";
    weg.setAttribute("aria-label", `${spielTitel(b.spiel)} löschen`);
    weg.addEventListener("click", () => loeschen(b));
    const aktionen = document.createElement("div");
    aktionen.className = "bo-aktionen";
    aktionen.append(nachKnopf, weg);
    li.append(knopf, aktionen);
    return li;
  }));
}

// ---------- Start ----------
async function starte() {
  speicher = await speicherOeffnen();
  abgleich = erstelleAbgleich({ speicher, senden, beiStatus: syncStatus });
  await altbestandUebernehmen();

  erstelleAnlegen({
    wurzel: $("bo-anlegen"),
    heute: heute(),
    beiAnlegen: async ({ spiel, format, rollen }) => {
      const id = crypto.randomUUID();
      const b = { id, spiel, format, rollen, phase: "vor", anker: null, zustand: leererZustand(), besitzer: anmeldung.lesen()?.id || null, geaendertMs: Date.now() };
      await speicher.schreiben(b, null);
      void abgleichen();
      await oeffnen(id);
    },
  });

  $("bo-anmelden").addEventListener("click", async () => {
    if (!loginDialog) return;
    const ergebnis = await loginDialog.oeffne({ grund: "Melde dich an, damit deine Notizen auch online gesichert werden." });
    if (ergebnis.status === "angemeldet") await nachAnmeldung();
  });

  async function nachAnmeldung() {
    zeigeZugang();
    await vomServerLaden();
    await zeigeBestand();
    await zeigeGespraeche();
    await abgleichen();
  }

  anmeldung.abonniere(() => { void nachAnmeldung(); });
  addEventListener("online", () => { void abgleichen(); });
  setInterval(() => { if (navigator.onLine) void abgleichen(); }, 60_000);
  await zeigeBestand();
}

void starte();
