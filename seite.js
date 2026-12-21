// ============================================================
//  Gemeinsames Skript aller Vereinsseiten.
//
//  Zwei Aufgaben:
//  1. Das Menü für schmale Bildschirme (stand vorher wortgleich in
//     jeder einzelnen Seite - genau die Doppelung, die man später
//     an vier Stellen nachziehen müsste).
//  2. Die Werte aus verein.config.js in die Seite schreiben.
//
//  Punkt 2 ist der eigentliche Grund für diese Datei: verein.config.js
//  behauptet, die einzige Stelle mit Vereinsspezifischem zu sein. Solange
//  Name und Kürzel fest im HTML stehen, stimmt das nicht - ein anderer
//  Verein müsste doch wieder alle Seiten durchsuchen. Alles, was hier
//  gesetzt wird, trägt im HTML ein "data-verein"-Attribut.
//
//  Das HTML enthält bewusst trotzdem sinnvolle Vorgabewerte. Fällt das
//  Skript aus, steht immer noch der richtige Vereinsname da statt einer
//  leeren Fläche.
// ============================================================

import { VEREIN, BILDER, DATENBANK } from "./verein.config.js";
import { montiereKontoBereich } from "./src/ui/konto-bereich.js";
import { ladeFunktionsfreigaben } from "./src/website/funktionsfreigaben.js";
import { waehleBildmotiv } from "./src/website/bild-motive.js";
import {
  setzeFunktionsfreigaben,
  vereinheitlicheHauptnavigation,
  zeigeQuizKnopfImmer,
  zeigeSeitenname,
} from "./src/ui/kopf-navigation.js";
import { montiereWegweiser } from "./src/ui/wegweiser.js";
import { montiereSeitenhilfe } from "./src/ui/seitenhilfe.js";

// ---------- Vereinswerte einsetzen ----------

const WERTE = {
  name: VEREIN.name,
  kurz: VEREIN.kurz,
  abteilung: VEREIN.abteilung,
  kuerzel: VEREIN.kuerzel,
  // Bleibt leer, solange in der Konfiguration keine Adresse steht. Dann
  // greift der Vorgabewert im HTML ("[E-Mail eures Obmanns]") - besser
  // eine sichtbare Lücke als eine private Adresse, die ungefragt auf
  // einer öffentlichen Seite landet.
  obmannMail: VEREIN.kontakt?.email,
};

function setzeVereinswerte(wurzel = document) {
  wurzel.querySelectorAll("[data-verein]").forEach((el) => {
    const schluessel = el.dataset.verein;
    if (WERTE[schluessel]) el.textContent = WERTE[schluessel];
  });
}
setzeVereinswerte();

// Links, die je Verein anders sind.
document.querySelectorAll("[data-verein-link]").forEach((el) => {
  const ziel = VEREIN.links[el.dataset.vereinLink];
  if (ziel) {
    el.setAttribute("href", ziel);
  } else {
    // Kein Link hinterlegt: Eintrag stillschweigend entfernen statt ins
    // Leere zeigen zu lassen.
    el.remove();
  }
});

// Wappen und Tab-Symbol aus der Konfiguration setzen.
//
// Vorher stand hier eine Ersetzung von "{VEREIN}" im Seitentitel - den
// Platzhalter benutzte aber keine einzige Seite, der Code war also tot.
// Das eigentliche Problem lag woanders: "bilder/logo.png" stand je Seite
// zweimal fest im HTML, obwohl VEREIN.logo existiert. Genau das hätte ein
// anderer Verein wieder in allen Dateien suchen müssen.
if (VEREIN.logo) {
  document.querySelectorAll("img.wappen").forEach((el) => {
    el.setAttribute("src", VEREIN.logo);
  });
  const symbol = document.querySelector('link[rel="icon"]');
  if (symbol) symbol.setAttribute("href", VEREIN.logo);
}

// ---------- Bilder: Foto nur, wenn es wirklich lädt ----------
//
// Das Ersatzmotiv steht seit dem 22.08.2026 direkt als "src" im HTML und
// nicht mehr erst hier. Grund aus dem Review: Vorher hatten sechs <img>
// gar kein src-Attribut. Ohne JavaScript - oder schon bei einem
// Tippfehler in verein.config.js, die beide Module laden - waren alle
// Bilder leer. Das widerspricht genau der Zusage im Kopf dieser Datei.
//
// Diese Schleife hat deshalb nur noch eine Aufgabe: das Motiv gegen ein
// Foto tauschen, sobald das Foto nachweislich geladen ist. Am 21.08.2026
// blieben Kacheln leer, weil geratene Foto-Adressen ins Leere zeigten -
// so kann daraus höchstens noch "kein Foto" werden, nie "kein Bild".

// Seit dem 12.09.2026 tauscht die Redaktion diese Motive selbst aus
// (Obmann-Bereich "Bilder"). Welche der drei Quellen gewinnt, entscheidet
// src/website/bild-motive.js: veroeffentlichtes Bild, sonst das Foto aus
// verein.config.js, sonst das SVG, das schon im HTML steht.

let bilderRunde = 0;

function setzeBilder(motive = {}) {
  // Jeder Durchgang bekommt eine Nummer. Der zweite - der mit den
  // veroeffentlichten Bildern - startet spaeter, seine Adresse kann aber
  // schneller geladen sein als das Foto aus dem ersten. Ohne die Nummer
  // wuerde das langsamere, aeltere Bild das neuere wieder ueberschreiben.
  bilderRunde += 1;
  const runde = bilderRunde;
  document.querySelectorAll("img[data-bild]").forEach((el) => {
    const eintrag = BILDER[el.dataset.bild];
    if (!eintrag) return;
    const wahl = waehleBildmotiv(eintrag, motive[el.dataset.bild]);
    // Ersatzmotiv nachtragen, falls im HTML doch keins steht.
    if (!el.getAttribute("src") && wahl.ersatz) el.src = wahl.ersatz;
    // Einen Alternativtext gibt es nur, wenn die Redaktion einen gesetzt
    // hat. Sonst bleibt das alt="" der Seite stehen - die Motive
    // schmuecken, und fuer Schmuckbilder ist das die richtige Angabe.
    if (wahl.alt) el.alt = wahl.alt;
    if (!wahl.quelle) return;
    const probe = new Image();
    probe.onload = () => { if (runde === bilderRunde) {
      el.src = wahl.quelle;
      const marke=el.parentElement.querySelector('.ki-bildmarke');
      if(marke)marke.hidden=!String(wahl.quelle).includes('bilder/startfotos/');
    } };
    probe.src = wahl.quelle;
  });
}

setzeBilder();

// Den veroeffentlichten Stand holen nur Seiten, die ueberhaupt ein Motiv
// zeigen - sonst schickte jede Unterseite eine Abfrage fuer nichts.
//
// Nachgeladen statt oben importiert: content-defaults.js traegt die
// Ausgangsstaende aller Redaktionsbereiche und hat im ersten Bildaufbau
// jeder Vereinsseite nichts zu suchen. Geht dabei etwas schief, bleibt
// die Seite genau so, wie sie ohne diesen Bereich waere.
if (document.querySelector("img[data-bild]")) {
  void (async () => {
    try {
      const [{ ladeWebsiteInhalt }, { BILDER_STANDARD }] = await Promise.all([
        import("./src/website/content-config.js"),
        import("./src/website/content-defaults.js"),
      ]);
      const stand = await ladeWebsiteInhalt({
        datenbank: DATENBANK,
        seitenschluessel: VEREIN.seitenschluessel,
        bereich: "bilder",
        fallback: BILDER_STANDARD,
      });
      setzeBilder(stand.konfiguration.motive);
    } catch (fehler) {
      console.warn("Bilder: veroeffentlichter Stand nicht erreichbar, ausgeliefertes Motiv bleibt.", fehler);
    }
  })();
}

// ---------- Redaktionelle Texte ----------
// Genau wie bei den Bildern: nur Seiten, die ueberhaupt einen Haken
// tragen, fragen nach. Bis die Antwort da ist, steht der Text aus dem
// HTML da - kein Flackern von leer nach voll, und bei einem Fehler
// bleibt er einfach stehen.
if (document.querySelector("[data-text]")) {
  void (async () => {
    try {
      const [{ ladeWebsiteInhalt }, { TEXTE_STANDARD }, { wendeTexteAn }] = await Promise.all([
        import("./src/website/content-config.js"),
        import("./src/website/redaktionstexte-standard.js"),
        import("./src/website/redaktionstexte.js"),
      ]);
      const stand = await ladeWebsiteInhalt({
        datenbank: DATENBANK,
        seitenschluessel: VEREIN.seitenschluessel,
        bereich: "texte",
        fallback: TEXTE_STANDARD,
      });
      // Ein frisch eingesetztes <span data-verein="name"> ist noch leer -
      // die Vereinswerte wurden oben schon gesetzt. Deshalb je ersetztem
      // Element noch einmal nachtragen.
      wendeTexteAn(document, stand.konfiguration, setzeVereinswerte);
    } catch (fehler) {
      console.warn("Texte: veroeffentlichter Stand nicht erreichbar, ausgelieferter Text bleibt.", fehler);
    }
  })();
}

// Der Redaktionszugang ist kein Sicherheitsgeheimnis und wird deshalb nicht
// durch einen kryptischen URL-Trick versteckt. Er bleibt im Footer bewusst
// leise, waehrend Auth, TOTP und RLS den eigentlichen Schutz uebernehmen.
document.querySelectorAll(".seiten-fuss .fuss-innen").forEach((fuss) => {
  if (fuss.querySelector('[href="obmann.html"]')) return;
  // Auf obmann.html selbst waere es ein Verweis auf die aktuelle Seite.
  if (location.pathname.endsWith("obmann.html")) return;
  const link = document.createElement("a");
  link.href = "obmann.html";
  link.textContent = "Obmann-Zugang";
  link.className = "fuss-obmann";
  const zeile = fuss.querySelector(".fuss-zeile");
  fuss.insertBefore(link, zeile || null);
});

// ---------- Eine Navigation für alle öffentlichen Seiten ----------

const kopfInnen = document.querySelector(".seiten-kopf .kopf-innen");
const hauptnavigation = vereinheitlicheHauptnavigation(kopfInnen);

function zeigeGesperrteFunktion(inhalt, funktion) {
  const name = funktion === "spesen" ? "Spesenrechner" : "Regelübersicht";
  inhalt.hidden = false;
  inhalt.classList.add("funktions-sperre");
  // 26.09.2026 (UI-Pruefung): Den alten Inhalt nur verstecken, nicht
  // wegwerfen. Das Seitenskript von Regeluebersicht und Spesenrechner
  // laeuft nach dem Laden der Inhalte weiter und sucht seine Felder
  // (#ebeneFilter, #alter). Fehlten sie, warf es auf der gesperrten
  // Seite einen TypeError in die Konsole.
  const versteckt = document.createElement("div");
  versteckt.hidden = true;
  versteckt.append(...inhalt.childNodes);
  inhalt.replaceChildren();
  const kicker = document.createElement("span");
  kicker.className = "kicker";
  kicker.textContent = "Noch in Prüfung";
  const titel = document.createElement("h1");
  titel.className = "seiten-titel";
  titel.textContent = name;
  const text = document.createElement("p");
  text.className = "seiten-unter";
  text.textContent = "Dieser Bereich wird gerade fachlich geprüft und ist deshalb vorübergehend nicht freigeschaltet.";
  const zurueck = document.createElement("a");
  zurueck.className = "knopf knopf-haupt";
  zurueck.href = "index.html";
  zurueck.textContent = "Zur Startseite";
  inhalt.append(kicker, titel, text, zurueck, versteckt);
}

export const websiteFunktionsfreigaben = ladeFunktionsfreigaben({
  datenbank: DATENBANK,
  seitenschluessel: VEREIN.seitenschluessel,
});
void websiteFunktionsfreigaben.then((freigaben) => {
  setzeFunktionsfreigaben(hauptnavigation, freigaben);
  // Kacheln auf der Spieltag-Seite: Noch ungeprüfte Bereiche bleiben
  // erreichbar (die Zielseite erklärt den Stand), tragen aber den Hinweis.
  for (const kachel of document.querySelectorAll("[data-funktion-kachel]")) {
    if (freigaben[kachel.dataset.funktionKachel] === true || kachel.querySelector("small")) continue;
    const hinweis = document.createElement("small");
    hinweis.textContent = "In Prüfung";
    kachel.querySelector("strong")?.append(" ", hinweis);
  }
  const inhalt = document.querySelector("[data-funktionsinhalt]");
  if (!inhalt) return;
  const funktion = inhalt.dataset.funktionsinhalt;
  if (freigaben[funktion] === true) inhalt.hidden = false;
  else zeigeGesperrteFunktion(inhalt, funktion);
});

// ---------- Menü für schmale Bildschirme ----------

const navKnopf = document.getElementById("nav-knopf");
const navBereich = document.getElementById("haupt-nav");

if (navKnopf && navBereich) {
  navKnopf.addEventListener("click", () => {
    const offen = navBereich.classList.toggle("offen");
    navKnopf.setAttribute("aria-expanded", String(offen));
    navKnopf.setAttribute("aria-label", offen ? "Menü schließen" : "Menü öffnen");
  });

  const schliessen = (zurueckAufKnopf) => {
    if (!navBereich.classList.contains("offen")) return;
    navBereich.classList.remove("offen");
    navKnopf.setAttribute("aria-expanded", "false");
    navKnopf.setAttribute("aria-label", "Menü öffnen");
    if (zurueckAufKnopf) navKnopf.focus();
  };

  // Mit Escape schließen - für Tastatur und externe Tastaturen am Tablet.
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") schliessen(true);
  });

  // Auf dem Handy gibt es keine Escape-Taste. Dort sind das hier die
  // beiden Wege, die man tatsächlich benutzt: daneben tippen und einen
  // Menüpunkt antippen. Ohne sie sitzt man im offenen Menü fest, sobald
  // das Ziel ein Anker auf derselben Seite ist.
  document.addEventListener("click", (e) => {
    if (!navBereich.classList.contains("offen")) return;
    if (navBereich.contains(e.target) || navKnopf.contains(e.target)) return;
    schliessen(false);
  });

  navBereich.addEventListener("click", (e) => {
    if (e.target.closest("a")) schliessen(false);
  });
}

// ============================================================
//  Anmeldung fuer die ganze Vereinsseite (29.08.2026)
// ============================================================
//  Max' Vorgabe an diesem Tag, sinngemaess: der Login soll nicht mehr nur
//  auf der Quizseite liegen, sondern fuer die ganze Seite gelten - "aber
//  nicht so, dass, wenn du direkt die Seite besuchst, du dich dann
//  anmelden musst, sondern so, dass du rechts oben einen Login-Button
//  siehst". Und beim Quiz: "wenn du dich vorher schon angemeldet hast,
//  wirst du gleich weitergeleitet ... wenn du dich noch nicht eingeloggt
//  hast, kommt da dann nochmal das Login-Fenster".
//
//  Der Knopf wird hier eingesetzt statt in jede Seite geschrieben - aus
//  demselben Grund wie beim Menue und beim Vereinsnamen: sonst muesste man
//  ihn in sechs Dateien nachziehen. Anders als beim Fusszeilen-Link gibt es
//  hier bewusst KEINEN Vorgabewert im HTML: ein Anmeldeknopf, der ohne
//  JavaScript sichtbar waere, aber nichts tun kann, waere schlechter als
//  gar keiner.
// ============================================================

if (kopfInnen && globalThis.SchiriAnmeldung && globalThis.SchiriLoginDialog) {
  const anmeldung = globalThis.SchiriAnmeldung.erstelleAnmeldung({
    adresse: DATENBANK.adresse,
    oeffentlicherSchluessel: DATENBANK.oeffentlicherSchluessel,
  });

  const loginDialog = globalThis.SchiriLoginDialog.erstelleLoginDialog({
    anmeldung,
    maskierung: globalThis.SchiriQuizMaskedInputs,
  });

  // Fuer andere Bausteine derselben Seite bereitgestellt - als naechstes
  // fuer die Termin-Anmeldung, die wissen muss, WER sich eintraegt, und
  // dafuer dasselbe Fenster oeffnen soll statt ein zweites zu bauen:
  //
  //   const { anmeldung, loginDialog } = globalThis.SchiriSeitenAnmeldung;
  //   const e = await loginDialog.oeffne({ grund: "..." });
  //   if (e.status === "angemeldet") { ... }
  //
  // oeffne() gibt bei bereits angemeldeten Personen sofort zurueck, ohne
  // das Fenster zu zeigen. Aufrufer muessen das also nicht selbst pruefen.
  globalThis.SchiriSeitenAnmeldung = Object.freeze({ anmeldung, loginDialog });

  // ---------- Profil-Punkte: dieselbe Logik wie im Quiz ----------
  //
  // Max am 30.08.2026: "Dieses 'Ausruestung anfragen / Anliegen melden /
  // Meine Anfragen' - das muessen halt alles auch mit auf die
  // Hauptwebseite. Das hat ja mit dem Quiz gar nichts mehr zu tun."
  //
  // Bewusst KEIN Nachbau: es laeuft dasselbe Modul wie im Quiz
  // (src/features/profile-requests.js) mit demselben Markup
  // (src/ui/profil-fenster.js). Nur der Weg zum Server ist ein anderer -
  // die Vereinsseiten laden supabase-js nicht, deshalb der schlanke
  // Ersatz aus src/core/rpc.js mit derselben rpc()-Form.
  //
  // Erst beim Anmelden gebaut: fuer jemanden, der nur die Startseite
  // liest, haetten vier verborgene Fenster im Dokument keinen Zweck.
  // Seit dem 08.09.2026 sind es nur noch zwei Punkte. Max: "Wenn man auf
  // diesen Konto-Button klickt, wird da nicht so viel aufgelistet."
  // "Ausruestung anfragen" und "Meine Anfragen" sind nicht weggefallen,
  // sondern umgezogen: beides steht jetzt auf der Bestandsseite, wo man
  // ohnehin nachsieht, was man hat und was fehlt. Uebrig bleibt hier der
  // Weg dorthin und der Weg in den persoenlichen Verlauf - und an dem
  // haengt der blaue Punkt, der ungesehene Neuigkeiten meldet. Der Verlauf
  // ist eine eigene Seite statt eines kleinen Pop-ups: dort passen auch
  // Frage- und Terminvorschlaege sowie die transparente Datensicht hinein.
  let profil = null;

  // Seiten, die diese vier Bausteine nicht laden, bekommen die Punkte gar
  // nicht erst ins Menue. Ein Eintrag "Ausruestung anfragen", der beim
  // Klick nichts tut, waere schlechter als keiner - und obmann.html ist
  // genau so eine Seite.
  const profilVerfuegbar = !!(
    globalThis.SchiriQuizProfileRequests &&
    globalThis.SchiriProfilFenster &&
    globalThis.SchiriQuizUtils &&
    globalThis.SchiriRpc
  );

  function holeProfil() {
    if (profil) return profil;
    if (!profilVerfuegbar) return null;
    const bausteine = globalThis.SchiriQuizProfileRequests;
    const fenster = globalThis.SchiriProfilFenster;
    const werkzeuge = globalThis.SchiriQuizUtils;
    const rpcModul = globalThis.SchiriRpc;

    fenster.sorgeFuerFenster();
    profil = bausteine.erstelleProfilAnfragen({
      sb: rpcModul.erstelleRpc({
        adresse: DATENBANK.adresse,
        oeffentlicherSchluessel: DATENBANK.oeffentlicherSchluessel,
      }),
      getZugang: () => {
        const stand = anmeldung.lesen();
        return { schiedsrichterId: stand ? stand.id : null, pin: stand ? stand.pin : null };
      },
      // Auf der Quizseite gibt es einen Fehlerbalken ueber der ganzen
      // Seite. Hier waere er hinter dem geoeffneten Fenster unsichtbar -
      // die Meldung gehoert deshalb dorthin, wo die Liste stehen wuerde.
      zeigeFehler: (text) => {
        const stelle = document.getElementById("meine-anfragen-leer-hinweis");
        if (!stelle) return;
        stelle.textContent = text;
        stelle.hidden = false;
      },
      beiStatusPunkt: (gibtNeuigkeiten) => kontoBereich.setzePunkt(gibtNeuigkeiten),
    });
    return profil;
  }

  // Auch andere Bausteine derselben Seite brauchen diese Fenster: die
  // Bestandsseite oeffnet damit "Ausruestung anfragen", statt die Maske
  // samt Rechnungs-Upload ein zweites Mal zu bauen (siehe
  // src/website/ausruestung-seite.js).
  globalThis.SchiriSeitenProfil = Object.freeze({ holeProfil });

  // ---------- Knopf und Menue in den Kopf setzen ----------

  // Erst den Aufruf-zum-Quiz aus dem Burgermenue holen, dann den
  // Kontoknopf dahinter haengen - so steht auf breiten Bildschirmen
  // wieder "Zum Quiz" und rechts daneben das Konto.
  zeigeQuizKnopfImmer(kopfInnen);

  const kontoBereich = montiereKontoBereich({
    kopfInnen,
    anmeldung,
    loginDialog,
    profilAktionen: profilVerfuegbar ? [
      { text: "Einstellungen", tun: () => { window.location.href = "einstellungen.html"; } },
      { text: "Meine Quizstatistik", tun: () => { window.location.href = "meine-statistik.html"; } },
      { text: "Meine Sammlung", tun: () => { window.location.href = "sammlung.html"; } },
      { text: "Mein Ausrüstungsbestand", tun: () => { window.location.href = "ausruestung.html"; } },
      { text: "Meine Anliegen", punkt: true, tun: () => { window.location.href = "meine-anliegen.html"; } },
    ] : [],
  });

  // Beim Anmelden einmal nachsehen, ob es unerledigte Neuigkeiten gibt -
  // dasselbe, was das Quiz beim Login tut. Ohne das wuesste man erst beim
  // Oeffnen der Liste, dass sich etwas getan hat.
  anmeldung.abonniere((stand) => {
    if (!stand) return;
    const p = holeProfil();
    if (p) void p.aktualisiereAnfragenStatusPunkt();
  });


  // Erst auf der aktuellen Seite anmelden, dann ins Quiz wechseln.
  // Bewusste Gastlinks und Übungs-/Duelllinks bleiben davon unberührt.
  document.addEventListener("click", async (event) => {
    const link = event.target.closest?.('a.nav-anmelden, .wochenquiz-einstieg a[href="quiz.html"]');
    if (!link || event.defaultPrevented || event.button !== 0
        || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || anmeldung.lesen()) return;
    event.preventDefault();
    const ziel = link.classList.contains('nav-anmelden') ? 'training.html' : 'quiz.html';
    const ergebnis = await loginDialog.oeffne({
      grund: "Melde dich für dein Wochenquiz mit Vereinskennung und persönlicher PIN an.",
      gastErlaubt: true,
    });
    if (ergebnis.status === 'angemeldet') location.assign(ziel);
    else if (ergebnis.status === 'gast') location.assign('quiz.html#gast');
  });
}

// ---------- Name der aktuellen Seite ----------
//
// Max am 03.09.2026: "dass man oben halt immer den Namen stehen hat, auf
// welcher Seite man gerade ist."
//
// Steht ganz am Ende und damit nach zeigeQuizKnopfImmer: der Aufruf-zum-Quiz
// ist dann schon aus der Navigation heraus, und der Seitenname liest
// garantiert einen Reiter statt eines Knopfes.
//
// Der Zurueck-Knopf, der bis zum 03.09.2026 an dieser Stelle eingesetzt
// wurde, ist ersatzlos entfallen (Max: "zurueck rausnehmen"). Er beantwortete
// "wie komme ich weg" - dafuer gibt es das Wappen, das zur Startseite fuehrt.
// Die offene Frage war die davor: "wo bin ich".
zeigeSeitenname(kopfInnen);

// Der Weg eine Ebene hoch. Zwingend, sobald die Seite als App vom
// Home-Bildschirm laeuft: dann gibt es keine Browserleiste, und ohne
// diesen Weg kommt man aus einer Unterseite nicht mehr heraus.
montiereWegweiser(document.querySelector("main.inhalt"));
montiereSeitenhilfe();
