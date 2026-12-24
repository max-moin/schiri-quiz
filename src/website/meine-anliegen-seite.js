// ============================================================
//  Meine Anliegen: persoenlicher, datensparsamer Rueckkanal
// ============================================================
//  Diese Seite fuehrt nur persoenlich gefilterte RPCs zusammen. Antworten
//  des Obmanns werden als solche angezeigt; interne Verwaltungsnotizen,
//  Stammdaten und fremde Vorgaenge bleiben ausgeschlossen.

import { istRegelfrage, regelfrageStatus } from "../features/regelfrage.js";
import { DATENBANK } from "../../verein.config.js";
import { verlaufAusProzess, nachId } from "./prozess-linie.js";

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
const $ = (id) => document.getElementById(id);

const STATUS = {
  offen: ["Eingegangen", "offen"],
  eingereicht: ["Eingegangen", "offen"],
  gelesen: ["Gesehen", "offen"],
  in_arbeit: ["In Prüfung", "in-pruefung"],
  in_pruefung: ["In Prüfung", "in-pruefung"],
  aenderung_erbeten: ["Rückfrage", "rueckfrage"],
  angenommen: ["Angenommen", "angenommen"],
  beantwortet: ["Beantwortet", "erledigt"],
  im_quiz: ["Kommt ins Wochenquiz", "angenommen"],
  erledigt: ["Erledigt", "erledigt"],
  abgelehnt: ["Nicht übernommen", "abgelehnt"],
};
const FILTER = [
  ["alle", "Alle"],
  ["anliegen", "Anliegen"],
  ["ausruestung", "Ausrüstung"],
  ["quiz", "Quiz-Feedback"],
  ["frage", "Fragenideen"],
  ["termin", "Termine"],
];

// Die Gegenstandsliste kommt aus src/features/profile-requests.js, das
// diese Seite ohnehin laedt. Ein zweiter Katalog hier wuerde beim naechsten
// neuen Gegenstand auseinander laufen; faellt das Modul aus, steht statt
// eines Wortes der rohe Schluessel - das ist immer noch lesbar.
const AUSRUESTUNG = globalThis.SchiriAusruestung || null;
const AERMEL_WORT = { kurz: "Kurzarm", lang: "Langarm" };
const WEG_WORT = {
  weg1_obmann_besorgt: "Der Verein besorgt es",
  weg2_schiri_besorgt: "Du besorgst es und reichst die Rechnung ein",
};

// Ausruestungsanfragen und persoenliche Anliegen liegen in derselben
// Tabelle. Geprueft wird auf "nicht anliegen" statt auf "ausruestung",
// weil aeltere Zeilen keinen Typ tragen muessen - genauso filtern
// src/website/ausruestung-seite.js und src/features/profile-requests.js.
const istAnliegen = (zeile) => zeile.typ === "anliegen";

let vorgaenge = [];
let aktiverFilter = "alle";

function datum(wert) {
  if (!wert) return "";
  const d = new Date(wert);
  return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("de-DE", {
    day: "2-digit", month: "2-digit", year: "numeric",
  }).format(d);
}

function text(value) {
  return String(value ?? "").trim();
}

function alsListe(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function rufeListe(name, person) {
  const { data, error } = await rpc.rpc(name, {
    p_schiedsrichter_id: person.id,
    p_pin: person.pin,
  });
  if (error) throw new Error(name);
  return Array.isArray(data) ? data : [];
}

function statusVon(wert) {
  return STATUS[wert] || [text(wert) || "Eingegangen", "offen"];
}

// Statusfarbe der einheitlichen Marke (stil/einheit.css). Das Wort trägt
// die Bedeutung, die Farbe unterstützt nur.
const MARKE = { rueckfrage: "b-marke-offen", angenommen: "b-marke-gut", erledigt: "b-marke-gut", abgelehnt: "b-marke-fehler" };

function detailZeile(titel, wert) {
  if (!text(wert)) return null;
  const p = document.createElement("p");
  const stark = document.createElement("strong");
  stark.textContent = titel + ": ";
  p.append(stark, document.createTextNode(text(wert)));
  return p;
}

// Ein Vorgang wird bewusst in zwei Teile zerlegt. Testperson B suchte beim
// Aufklappen zuerst ihren eigenen Fall und danach den Verlauf; die frühere
// gemischte Liste aus Angaben und Antworten hat sie nicht als Verlauf
// gelesen, sondern fuer die Antwort des Obmanns gehalten.
function fallBlock(vorgang) {
  const block = document.createElement("div");
  block.className = "meine-fall";
  const titel = document.createElement("h3");
  titel.textContent = "Das hast du geschildert";
  block.appendChild(titel);
  let leer = true;
  for (const zeile of vorgang.fall || []) {
    const element = detailZeile(zeile[0], zeile[1]);
    if (element) {
      block.appendChild(element);
      leer = false;
    }
  }
  if (leer) {
    const p = document.createElement("p");
    p.textContent = "Du hast dazu keinen eigenen Text mitgeschickt.";
    block.appendChild(p);
  }
  return block;
}

// Auch ein Verlauf ohne Antwort wird gezeigt: "noch keine Antwort" ist eine
// ehrliche Auskunft, eine leere Flaeche waere keine.
function verlaufBlock(vorgang) {
  const block = document.createElement("div");
  block.className = "meine-verlauf";
  const titel = document.createElement("h3");
  titel.textContent = "Verlauf";
  block.appendChild(titel);
  const liste = document.createElement("ol");
  for (const schritt of vorgang.verlauf || []) {
    const eintrag = document.createElement("li");
    eintrag.className = "meine-schritt " + (schritt.wer || "stand");
    const kopf = document.createElement("p");
    kopf.className = "meine-schritt-kopf";
    const wer = document.createElement("strong");
    wer.textContent = schritt.titel;
    kopf.appendChild(wer);
    const zeitpunkt = datum(schritt.zeit);
    if (zeitpunkt) {
      const zeit = document.createElement("span");
      zeit.textContent = zeitpunkt;
      kopf.appendChild(zeit);
    }
    if (schritt.neu) kopf.appendChild(neuMarke("Neu"));
    eintrag.appendChild(kopf);
    if (text(schritt.text)) {
      const inhalt = document.createElement("p");
      inhalt.className = "meine-schritt-text";
      inhalt.textContent = text(schritt.text);
      eintrag.appendChild(inhalt);
    }
    liste.appendChild(eintrag);
  }
  block.appendChild(liste);
  if (text(vorgang.hinweis)) {
    const hinweis = document.createElement("p");
    hinweis.className = "meine-verlauf-hinweis";
    hinweis.textContent = text(vorgang.hinweis);
    block.appendChild(hinweis);
  }
  return block;
}

// Der letzte Schritt sagt immer, wie es gerade steht - auch dann, wenn der
// Obmann noch gar nicht reagiert hat.
function standSchritt(status, wartetext) {
  const offen = ["offen", "eingereicht", "gelesen", "entwurf"].includes(status);
  return {
    wer: "stand",
    titel: "Aktueller Stand: " + statusVon(status)[0],
    text: offen ? wartetext : "",
  };
}

// Ein Wort statt eines blossen Punkts: "Neue Antwort" ist auch ohne Farbe
// und fuer Screenreader eindeutig.
function neuMarke(wort) {
  const marke = document.createElement("span");
  marke.className = "b-marke b-marke-neu";
  marke.textContent = wort;
  return marke;
}

function vorgangElement(vorgang) {
  const details = document.createElement("details");
  details.className = "b-karte b-aufklapper meine-vorgang";
  details.dataset.art = vorgang.art;
  if (vorgang.id) details.id = vorgang.id;
  // Eine neue Antwort soll man nicht erst suchen muessen.
  if (vorgang.neu) details.open = true;

  const summary = document.createElement("summary");
  const titel = document.createElement("span");
  titel.className = "meine-vorgang-titel";
  const art = document.createElement("span");
  art.className = "meine-vorgang-art";
  art.textContent = vorgang.artName;
  const name = document.createElement("span");
  name.className = "meine-vorgang-name";
  name.textContent = vorgang.titel;
  titel.append(art, name);

  const meta = document.createElement("span");
  meta.className = "meine-vorgang-meta";
  const status = statusVon(vorgang.status);
  const statusBadge = document.createElement("span");
  statusBadge.className = ("b-marke " + (MARKE[status[1]] || "")).trim();
  statusBadge.textContent = status[0];
  const zeit = document.createElement("span");
  zeit.className = "meine-vorgang-datum";
  zeit.textContent = datum(vorgang.zeit);
  if (vorgang.neu) meta.appendChild(neuMarke("Neue Antwort"));
  meta.append(statusBadge, zeit);
  titel.append(meta);
  summary.append(titel);

  const inhalt = document.createElement("div");
  inhalt.className = "meine-vorgang-inhalt";
  inhalt.append(fallBlock(vorgang), verlaufBlock(vorgang));
  if (vorgang.bearbeiten) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "b-knopf-neben";
    button.textContent = "Eigenen Hinweis bearbeiten";
    button.addEventListener("click", () => vorgang.bearbeiten(inhalt));
    inhalt.appendChild(button);
  }
  if (vorgang.link) {
    const a = document.createElement("a");
    a.className = "b-knopf-neben";
    a.href = vorgang.link;
    a.textContent = vorgang.linkText || "Öffnen";
    inhalt.appendChild(a);
  }
  details.append(summary, inhalt);
  return details;
}

function zeichneFilter() {
  const filter = $("meine-filter");
  filter.replaceChildren();
  for (const [wert, label] of FILTER) {
    const anzahl = wert === "alle" ? vorgaenge.length : vorgaenge.filter((v) => v.art === wert).length;
    if (wert !== "alle" && anzahl === 0) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "b-knopf-leise";
    button.dataset.filter = wert;
    button.setAttribute("aria-pressed", String(wert === aktiverFilter));
    button.textContent = `${label} (${anzahl})`;
    button.addEventListener("click", () => {
      aktiverFilter = wert;
      zeichneFilter();
      zeichneVorgaenge();
    });
    filter.appendChild(button);
  }
  filter.hidden = vorgaenge.length === 0;
}

function zeichneVorgaenge() {
  const liste = $("meine-vorgangsliste");
  const sichtbar = aktiverFilter === "alle" ? vorgaenge : vorgaenge.filter((v) => v.art === aktiverFilter);
  liste.replaceChildren();
  if (!sichtbar.length) {
    const leer = document.createElement("p");
    leer.className = "b-leer";
    leer.textContent = vorgaenge.length ? "In diesem Bereich gibt es noch nichts." : "Du hast noch keine persönlichen Vorgänge.";
    liste.appendChild(leer);
    return;
  }
  sichtbar.forEach((v) => liste.appendChild(vorgangElement(v)));
}

// Zu Anliegen und Ausruestungsanfragen liefert die Datenbank keinen fuer
// den Schiedsrichter sichtbaren Antworttext - nur den Stand. Statt das zu
// verschweigen, sagt der Hinweis unter dem Verlauf es offen.
const OHNE_ANTWORTTEXT = "Auf diesem Weg meldet sich der Obmann über den Bearbeitungsstand zurück, nicht mit einem geschriebenen Text.";

function ausAnliegen(zeilen) {
  return zeilen.filter(istAnliegen).map((a) => ({
    art: "anliegen",
    artName: "Persönliches Anliegen",
    titel: text(a.anmerkung) || "Anliegen an den Obmann",
    status: a.status,
    zeit: a.erstellt_am,
    fall: [["Dein Text", a.anmerkung]],
    verlauf: [
      { wer: "du", titel: "Von dir eingereicht", zeit: a.erstellt_am, text: a.anmerkung },
      standSchritt(a.status, "Der Obmann hat dein Anliegen noch nicht entschieden."),
    ],
    hinweis: OHNE_ANTWORTTEXT,
  }));
}

// Testperson A hat ihre gerade abgeschickte Ausruestungsanfrage hier
// gesucht und nicht gefunden. Die Zeilen kamen schon immer mit - sie wurden
// nur weggefiltert, weil "Meine Anliegen" ausschliesslich den Typ
// "anliegen" gezeigt hat.
function ausAusruestung(zeilen, prozesse) {
  return zeilen.filter((a) => !istAnliegen(a)).map((a) => {
    // Der Verlauf kommt aus der serverseitigen Schrittliste (v153) - aus
    // derselben Quelle wie die Ausruestungsseite, die Obmann-App und die
    // Vorstandsseite. Vorher hat jede Oberflaeche ihre eigene Kette aus
    // Status und Booleans gebaut; genau deshalb stand hier etwas anderes
    // als dort. Faellt der Aufruf aus, bleibt der alte, grobe Weg als
    // Rueckfalllinie - lieber wenig als nichts.
    const vorgang = prozesse?.get(String(a.id)) || null;
    const wort = AUSRUESTUNG?.findeKategorie?.(a.kategorie)?.wort || text(a.kategorie) || "Ausrüstung";
    const merkmale = [
      text(a.groesse) ? "Größe " + text(a.groesse) : "",
      text(a.farbe),
      AERMEL_WORT[a.aermellaenge] || text(a.aermellaenge),
    ].filter(Boolean).join(" · ");
    const verlauf = [{
      wer: "du",
      titel: "Von dir angefragt",
      zeit: a.erstellt_am,
      text: [wort, merkmale].filter(Boolean).join(" · "),
    }];
    if (a.rechnung_hochgeladen_am) {
      verlauf.push({ wer: "du", titel: "Rechnung von dir hochgeladen", zeit: a.rechnung_hochgeladen_am });
    }
    verlauf.push(standSchritt(a.status, "Der Obmann hat die Anfrage noch nicht entschieden."));
    if (a.erstattet) {
      verlauf.push({ wer: "stand", titel: "Erstattet", text: "Der Verein hat dir die Kosten erstattet." });
    }
    const schritte = vorgang ? verlaufAusProzess(vorgang) : [];
    return {
      art: "ausruestung",
      artName: "Ausrüstungsanfrage",
      titel: wort + (merkmale ? " · " + merkmale : ""),
      status: vorgang?.schiri_abgeschlossen ? "erledigt" : a.status,
      zeit: a.erstellt_am,
      fall: [
        ["Angefragt", wort],
        ["Merkmale", merkmale],
        ["Dein Text", a.anmerkung],
        ["Beschaffung", WEG_WORT[a.beschaffungsweg]],
      ],
      verlauf: schritte.length ? schritte : verlauf,
      hinweis: OHNE_ANTWORTTEXT,
      link: "ausruestung.html",
      linkText: "Ausrüstungsanfrage verwalten",
    };
  });
}

function ausQuizFeedback(zeilen) {
  return zeilen.map((m) => {
    const eintraege = alsListe(m.eintraege);
    const letzter = eintraege.at(-1);
    const frage = text(m.frage_text) || "Rückmeldung zu einer Quizfrage";
    const nummer = Number.isFinite(Number(m.frage_nummer)) ? `Frage ${m.frage_nummer}: ` : "";
    const editierbar = letzter?.id && ["offen", "gelesen"].includes(letzter?.status || m.status);
    return {
      art: "quiz",
      id: `feedback-${m.meldung_id}`,
      artName: "Quiz-Feedback",
      titel: nummer + frage,
      status: m.status,
      zeit: m.aktualisiert_am || m.erstellt_am,
      // Seit 25.09.2026 datiert der Server jede Obmann-Antwort und merkt
      // sich, ob sie schon gesehen wurde. "Neu" gilt genau fuer diesen
      // Besuch; danach quittiert ladeVorgaenge() den Lesestand.
      neu: eintraege.some((e) => e.rueckmeldung_neu === true),
      fall: [
        ["Die Frage", m.frage_text],
        ["Woche", m.runde_bezeichnung],
      ],
      verlauf: [
        ...eintraege.flatMap((e, index) => {
          const schritte = [{
            wer: "du",
            titel: eintraege.length > 1 ? `Dein Hinweis ${index + 1}` : "Dein Hinweis",
            zeit: e.erstellt_am,
            text: e.text,
          }];
          if (text(e.rueckmeldung_obmann)) {
            schritte.push({
              wer: "obmann",
              titel: "Antwort des Obmanns",
              zeit: e.rueckmeldung_am,
              text: e.rueckmeldung_obmann,
              neu: e.rueckmeldung_neu === true,
            });
          }
          return schritte;
        }),
        standSchritt(m.status, "Der Obmann hat auf deinen Hinweis noch nicht geantwortet."),
      ],
      bearbeiten: editierbar ? (inhalt) => oeffneFeedbackBearbeitung(inhalt, m, letzter) : null,
    };
  });
}

function oeffneFeedbackBearbeitung(inhalt, meldung, eintrag) {
  if (inhalt.querySelector(".meine-bearbeitungsformular")) return;
  const formular = document.createElement("form");
  formular.className = "meine-bearbeitungsformular b-feld";
  const label = document.createElement("label");
  label.textContent = "Dein korrigierter Hinweis";
  const feld = document.createElement("textarea");
  feld.maxLength = 1000;
  feld.rows = 4;
  feld.value = text(eintrag.text);
  label.appendChild(feld);
  const aktionen = document.createElement("div");
  aktionen.className = "b-knopfreihe";
  const speichern = document.createElement("button");
  speichern.type = "submit";
  speichern.className = "b-knopf";
  speichern.textContent = "Änderung speichern";
  const abbrechen = document.createElement("button");
  abbrechen.type = "button";
  abbrechen.className = "b-knopf-leise";
  abbrechen.textContent = "Abbrechen";
  abbrechen.addEventListener("click", () => formular.remove());
  const hinweis = document.createElement("p");
  hinweis.className = "meine-formular-hinweis";
  aktionen.append(speichern, abbrechen);
  formular.append(label, aktionen, hinweis);
  formular.addEventListener("submit", async (event) => {
    event.preventDefault();
    const person = anmeldung.lesen();
    const neuerText = feld.value.trim();
    if (!person || !neuerText) {
      hinweis.textContent = "Der Hinweis darf nicht leer sein.";
      return;
    }
    speichern.disabled = true;
    const { error } = await rpc.rpc("meine_frage_meldung_bearbeiten", {
      p_schiedsrichter_id: person.id,
      p_pin: person.pin,
      p_meldung_id: meldung.meldung_id,
      p_eintrag_id: eintrag.id,
      p_text: neuerText,
    });
    if (error) {
      speichern.disabled = false;
      hinweis.textContent = error.message || "Die Änderung konnte nicht gespeichert werden.";
      return;
    }
    hinweis.textContent = "Gespeichert.";
    await ladeVorgaenge(person);
  });
  inhalt.appendChild(formular);
  feld.focus();
}

function ausFragen(zeilen) {
  return zeilen.map((v) => {
    const kurz = istRegelfrage(v);
    const status = kurz ? regelfrageStatus(v) : v.status;
    return {
    art: "frage",
    artName: kurz ? "Regelfrage" : "Fragenidee",
    titel: text(v.frage_text) || "Frage ohne Kurztitel",
    status,
    zeit: v.aktualisiert_am || v.erstellt_am,
    fall: [
      ["Deine Frage", v.frage_text],
      ["Deine Begründung", v.begruendung],
      ["Dein Regelbeleg", v.beleg],
    ],
    verlauf: [
      { wer: "du", titel: kurz ? "Von dir gefragt" : "Von dir vorgeschlagen", zeit: v.erstellt_am, text: v.frage_text },
      ...(text(v.rueckmeldung_obmann)
        ? [{ wer: "obmann", titel: "Antwort des Obmanns", zeit: v.aktualisiert_am, text: v.rueckmeldung_obmann }]
        : []),
      standSchritt(status, `Der Obmann hat ${kurz ? "die Frage" : "den Vorschlag"} noch nicht beantwortet.`),
    ],
    link: `frage-vorschlagen.html?vorschlag=${encodeURIComponent(v.id)}`,
    linkText: ["entwurf", "aenderung_erbeten"].includes(v.status)
      ? (kurz ? "Frage ergänzen" : "Vorschlag weiterbearbeiten") : (kurz ? "Frage ansehen" : "Vorschlag ansehen"),
    };
  });
}

function ausTerminen(zeilen) {
  return zeilen.map((v) => ({
    art: "termin",
    artName: "Terminvorschlag",
    titel: text(v.titel) || "Terminvorschlag",
    status: v.status,
    zeit: v.erstellt_am,
    fall: [
      ["Vorgeschlagen für", [datum(v.datum), text(v.beginn_zeit).slice(0, 5), v.ort].filter(Boolean).join(" · ")],
      ["Deine Begründung", v.begruendung],
    ],
    verlauf: [
      { wer: "du", titel: "Von dir vorgeschlagen", zeit: v.erstellt_am, text: v.begruendung },
      ...(text(v.obmann_rueckmeldung)
        ? [{ wer: "obmann", titel: "Antwort des Obmanns", text: v.obmann_rueckmeldung }]
        : []),
      standSchritt(v.status, "Der Obmann hat den Terminvorschlag noch nicht beantwortet."),
    ],
    link: "termine.html",
    linkText: "Zu den Terminen",
  }));
}

async function ladeVorgaenge(person) {
  const aufrufe = await Promise.allSettled([
    rufeListe("schiri_anfragen_liste", person),
    rufeListe("schiri_prozess_liste", person),
    rufeListe("meine_frage_meldungen", person),
    rufeListe("schiri_fragenvorschlaege_liste", person),
    rufeListe("meine_termin_vorschlaege", person),
  ]);

  const prozesse = nachId(aufrufe[1].status === "fulfilled" ? aufrufe[1].value : []);

  vorgaenge = [
    ...(aufrufe[0].status === "fulfilled" ? ausAnliegen(aufrufe[0].value) : []),
    ...(aufrufe[0].status === "fulfilled" ? ausAusruestung(aufrufe[0].value, prozesse) : []),
    ...(aufrufe[2].status === "fulfilled" ? ausQuizFeedback(aufrufe[2].value) : []),
    ...(aufrufe[3].status === "fulfilled" ? ausFragen(aufrufe[3].value) : []),
    ...(aufrufe[4].status === "fulfilled" ? ausTerminen(aufrufe[4].value) : []),
  ].sort((a, b) => new Date(b.zeit || 0) - new Date(a.zeit || 0));

  zeichneFilter();
  zeichneVorgaenge();

  // Das Push-Ziel enthaelt nur eine Meldungs-ID im Fragment. Keine PIN,
  // kein Antworttext und keine Server-URL-Query. Die eigene RPC liefert
  // ohnehin nur Vorgänge dieser Person; fremde IDs öffnen nichts.
  const ziel = /^#feedback=([0-9a-f-]{36})$/i.exec(globalThis.location?.hash || "");
  if (ziel) {
    const karte = $("feedback-" + ziel[1]);
    if (karte) {
      karte.open = true;
      karte.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }

  if (aufrufe.some((ergebnis) => ergebnis.status === "rejected")) {
    const hinweis = document.createElement("p");
    hinweis.className = "b-fehler";
    hinweis.textContent = "Ein Teil deiner Vorgänge konnte gerade nicht geladen werden. Versuch es später noch einmal.";
    $("meine-vorgangsliste").appendChild(hinweis);
  }

  // Der vorhandene Neuigkeiten-Punkt bezieht sich auf Anfragen und alte
  // persoenliche Anliegen. Nach dem Oeffnen dieser Seite gilt beides als
  // gesehen. Andere Vorgaenge haben bewusst keinen versteckten Lesestatus.
  void rpc.rpc("schiri_anfragen_als_gesehen_markieren", {
    p_schiedsrichter_id: person.id,
    p_pin: person.pin,
  });

  // Neue Obmann-Antworten zum Quiz-Feedback: Sie sind jetzt angezeigt
  // (mit "Neu"), also gelten sie ab dem naechsten Besuch als gelesen.
  // Damit geht auch der blaue Punkt im Kontomenue aus.
  if (vorgaenge.some((v) => v.neu)) {
    void rpc.rpc("meine_antworten_gelesen", {
      p_schiedsrichter_id: person.id,
      p_pin: person.pin,
    });
  }
}

function starte() {
  const person = anmeldung.lesen();
  if (!person) {
    $("meine-zugang").hidden = false;
    $("meine-inhalt").hidden = true;
    return;
  }
  $("meine-zugang").hidden = true;
  $("meine-inhalt").hidden = false;
  void ladeVorgaenge(person);
}

$("meine-anmelden")?.addEventListener("click", async () => {
  if (!loginDialog) return;
  const ergebnis = await loginDialog.oeffne({
    grund: "Melde dich an, um deine persönlichen Vorgänge zu sehen.",
  });
  if (ergebnis.status === "angemeldet") starte();
});

starte();
