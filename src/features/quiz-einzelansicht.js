// ============================================================
//  Wochenquiz: eine Frage pro Bildschirm (22.12.2026)
// ============================================================
//  Max: Die lange Liste war vor allem fuer die Aelteren muehsam. Nach dem
//  Abschicken schrumpfte die Icon-Karte, die Seite blieb stehen und man
//  landete unten statt bei der Aufloesung. Jetzt steht immer genau eine
//  Frage auf dem Bildschirm:
//
//   - oben eine Leiste mit einer Kachel je Frage (Nummer, Haken/Kreuz,
//     grau/gruen/rot, die aktuelle fett umrandet) - antippen springt hin;
//   - unten eine feste Aktionsleiste. Der grosse Knopf sagt immer, was als
//     Naechstes zu tun ist: "Antwort abgeben", danach "Weiter zu Frage 4",
//     zum Schluss "Zur Übersicht". Wer nur ihn drueckt, kommt durch alles.
//   - Wischen nach links/rechts blaettert.
//   - Fehlt beim Abgeben noch etwas, steht direkt ueber dem Knopf, was -
//     samt Weg zum Obmann, falls es trotzdem klemmt.
//
//  Bewusst eine Schicht UEBER den Antwortmodulen: Die Karten entstehen wie
//  bisher in #fragen-liste, der grosse Knopf loest nur den Absendeknopf der
//  aktiven Karte aus. Die erprobte Antwortlogik bleibt unberuehrt.
// ============================================================

(function stelleEinzelansichtBereit(global) {
  "use strict";

  const SYMBOL = {
    richtig: '<path d="M5 12.5l4.5 4.5L19 7"></path>',
    falsch: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"></path>',
    wartet: '<circle cx="12" cy="12" r="8"></circle><path d="M12 7.5V12l3 2"></path>',
    links: '<path d="M15 5l-7 7 7 7"></path>',
    rechts: '<path d="M9 5l7 7-7 7"></path>',
  };
  const STATUS_TEXT = { offen: "offen", richtig: "richtig", falsch: "falsch", wartet: "wartet auf Ergänzung" };
  const svg = (inhalt) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${inhalt}</svg>`;

  function erstelleEinzelansicht({ istBeantwortet = () => false, problemAdresse = "mitreden.html#anliegen" } = {}) {
    const doc = global.document;
    const schritt = doc.getElementById("fragen-schritt");
    const liste = doc.getElementById("fragen-liste");
    const fertig = doc.getElementById("fertig-hinweis");
    const titel = doc.getElementById("quiz-kopftitel");
    if (!schritt || !liste) return null;

    const el = (tag, klasse, text) => {
      const e = doc.createElement(tag);
      if (klasse) e.className = klasse;
      if (text !== undefined) e.textContent = text;
      return e;
    };

    let aktiv = false;
    let aktivId = null;
    let aktivesElement = null;
    let uebersicht = false;
    let geplant = false;

    // ---------- Aufbau ----------
    const leiste = el("nav", "quiz-fragenleiste");
    leiste.setAttribute("aria-label", "Fragen dieser Woche");
    schritt.prepend(leiste);

    const bar = el("div", "quiz-aktionsleiste");
    bar.hidden = true;
    const hinweis = el("div", "quiz-aktionshinweis");
    hinweis.setAttribute("role", "alert");
    hinweis.hidden = true;
    const hinweisText = el("p", "quiz-aktionshinweis-text");
    const problem = el("a", "quiz-problem-link", "Klappt nicht? Dem Obmann Bescheid geben");
    problem.href = problemAdresse;
    hinweis.append(hinweisText, problem);

    const pfeil = (richtung, label) => {
      const b = el("button", "quiz-pfeil");
      b.type = "button";
      b.innerHTML = svg(SYMBOL[richtung]);
      b.setAttribute("aria-label", label);
      return b;
    };
    const zurueck = pfeil("links", "Vorherige Frage");
    const vor = pfeil("rechts", "Nächste Frage");
    const haupt = el("button", "quiz-hauptknopf");
    haupt.type = "button";
    const knoepfe = el("div", "quiz-aktionsleiste-knoepfe");
    knoepfe.append(zurueck, haupt, vor);
    bar.append(hinweis, knoepfe);
    doc.body.append(bar);

    // Zusammenfassung oben in der Uebersicht (Karte #fertig-hinweis).
    const ergebnis = el("p", "fertig-ergebnis");
    if (fertig) (fertig.querySelector(".fertig-emoji") || fertig.firstChild)?.after?.(ergebnis);

    // ---------- Zustand lesen ----------
    const karten = () => [...liste.children].filter((k) => k.classList?.contains("frage-karte") && k.dataset?.frageId);

    function status(karte) {
      if (karte.classList.contains("richtig-karte")) return "richtig";
      if (karte.classList.contains("falsch-karte")) return "falsch";
      if (istBeantwortet(karte.dataset.frageId)) return "wartet";
      return "offen";
    }

    // Offene Rueckfrage beim Freitext (Hotfix 23.12.2026): Direkt nach der
    // Erstantwort steht deren gesperrter Knopf noch davor in der Karte, nach
    // einem Neuladen gilt die Karte schon als "beantwortet". In beiden Faellen
    // zaehlt der Knopf der Ergaenzung - sonst laesst sie sich nicht abschicken.
    const ergaenzungsKnopf = (karte) =>
      karte.querySelector(".freitext-ergaenzung:not(.abgeschlossen) .absenden-button");
    const absendeKnopf = (karte) => ergaenzungsKnopf(karte)
      || [...karte.querySelectorAll(".absenden-button")].find((b) => !b.closest("[hidden]")) || null;
    const brauchtAbgabe = (karte) => Boolean(ergaenzungsKnopf(karte))
      || (!karte.classList.contains("beantwortet") && Boolean(absendeKnopf(karte)));

    function naechsteOffene(vonIndex) {
      const alle = karten();
      for (let i = 1; i <= alle.length; i += 1) {
        const k = alle[(vonIndex + i) % alle.length];
        if (brauchtAbgabe(k)) return k;
      }
      return null;
    }

    // ---------- Navigation ----------
    function nachOben() {
      const ruhig = global.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      global.scrollTo?.({ top: 0, behavior: ruhig ? "auto" : "smooth" });
    }

    function gehe(frageId) {
      aktivId = frageId;
      uebersicht = false;
      versteckeHinweis();
      zeichne();
      nachOben();
    }

    function zeigeUebersicht() {
      uebersicht = true;
      versteckeHinweis();
      zeichne();
      nachOben();
    }

    function blaettere(schrittweite) {
      const alle = karten();
      if (!alle.length) return;
      const i = alle.findIndex((k) => k.dataset.frageId === aktivId);
      const ziel = alle[(Math.max(i, 0) + schrittweite + alle.length) % alle.length];
      gehe(ziel.dataset.frageId);
    }

    // ---------- Hinweis, wenn beim Abgeben etwas fehlt ----------
    function versteckeHinweis() {
      hinweis.hidden = true;
      hinweisText.textContent = "";
    }

    function fehlerText(karte) {
      const sichtbar = (e) => e && !e.hidden && String(e.textContent || "").trim();
      const kandidaten = [
        karte.querySelector(".pflicht-meldung"),
        karte.querySelector(".entscheidung-feedback"),
        karte.querySelector(".feedback.falsch"),
        doc.getElementById("fehler-hinweis"),
      ];
      const treffer = kandidaten.find(sichtbar);
      return treffer ? String(treffer.textContent).trim().replace(/^Noch nicht abgeschickt:\s*/, "") : "";
    }

    function abgeben() {
      const karte = karten().find((k) => k.dataset.frageId === aktivId);
      const knopf = karte && absendeKnopf(karte);
      if (!knopf || knopf.disabled) return;
      versteckeHinweis();
      knopf.click();
      // Kurz warten: Erst danach steht fest, ob abgeschickt wurde oder die
      // Karte eine Pflichtangabe anmahnt.
      global.setTimeout(() => {
        if (!karte.isConnected || !brauchtAbgabe(karte) || knopf.disabled) return;
        const text = fehlerText(karte);
        if (!text) return;
        hinweisText.textContent = text;
        hinweis.hidden = false;
      }, 350);
    }

    // ---------- Zeichnen ----------
    function zeichneKachel(karte, index) {
      const st = status(karte);
      const k = el("button", "quiz-kachel");
      k.type = "button";
      k.dataset.status = st;
      const istAktiv = !uebersicht && karte.dataset.frageId === aktivId;
      if (istAktiv) k.setAttribute("aria-current", "step");
      k.setAttribute("aria-label", `Frage ${index + 1}: ${STATUS_TEXT[st]}${istAktiv ? ", gerade geöffnet" : ""}`);
      const nummer = el("span", "quiz-kachel-nummer", String(index + 1));
      const wort = el("span", "quiz-kachel-wort", "Frage");
      wort.setAttribute("aria-hidden", "true");
      nummer.setAttribute("aria-hidden", "true");
      k.append(wort, nummer);
      if (SYMBOL[st]) {
        const symbol = el("span", "quiz-kachel-symbol");
        symbol.innerHTML = svg(SYMBOL[st]);
        k.append(symbol);
      }
      k.addEventListener("click", () => gehe(karte.dataset.frageId));
      return k;
    }

    function zeichneHauptknopf(alle) {
      const index = alle.findIndex((k) => k.dataset.frageId === aktivId);
      const karte = alle[index];
      haupt.onclick = null;
      haupt.disabled = false;
      if (uebersicht || !karte) {
        haupt.textContent = "Antworten ansehen";
        haupt.onclick = () => gehe(alle[0].dataset.frageId);
        return;
      }
      if (brauchtAbgabe(karte)) {
        const knopf = absendeKnopf(karte);
        const ergaenzung = /ergänz/i.test(knopf.textContent || "");
        haupt.textContent = knopf.disabled ? (knopf.textContent || "Wird geprüft …").trim()
          : ergaenzung ? "Ergänzung abschicken" : "Antwort abgeben";
        haupt.disabled = knopf.disabled;
        haupt.onclick = abgeben;
        return;
      }
      const naechste = naechsteOffene(index);
      if (naechste) {
        const nr = alle.indexOf(naechste) + 1;
        haupt.textContent = `Weiter zu Frage ${nr}`;
        haupt.onclick = () => gehe(naechste.dataset.frageId);
      } else {
        haupt.textContent = "Zur Übersicht";
        haupt.onclick = zeigeUebersicht;
      }
    }

    function zeichne() {
      geplant = false;
      const alle = karten();
      const sollAktiv = !schritt.hidden && alle.length > 0;
      if (sollAktiv !== aktiv) {
        aktiv = sollAktiv;
        doc.body.classList.toggle("quiz-einzel", aktiv);
        bar.hidden = !aktiv;
        if (titel) titel.textContent = aktiv ? "Wochenquiz" : (titel.textContent === "Wochenquiz" ? "Quiz" : titel.textContent);
        if (!aktiv) { leiste.replaceChildren(); return; }
      }
      if (!aktiv) return;

      // Aktive Frage bestimmen: bisherige behalten, sonst erste offene.
      if (!alle.some((k) => k.dataset.frageId === aktivId)) {
        const erste = alle.find(brauchtAbgabe);
        aktivId = (erste || alle[0]).dataset.frageId;
        uebersicht = !erste;
      }
      doc.body.classList.toggle("quiz-uebersicht", uebersicht);

      alle.forEach((k) => k.classList.toggle("ist-aktiv", !uebersicht && k.dataset.frageId === aktivId));
      const aktuelleKarte = alle.find((k) => k.dataset.frageId === aktivId);
      // Nach dem Abschicken ersetzt das Antwortmodul die Karte. Dann an den
      // Anfang der Karte, damit die Aufloesung oben steht - genau der
      // Sprung, der vorher nach unten fuehrte.
      if (aktivesElement && aktuelleKarte && aktuelleKarte !== aktivesElement
        && aktivesElement.dataset?.frageId === aktuelleKarte.dataset.frageId) nachOben();
      aktivesElement = aktuelleKarte || null;

      leiste.dataset.anzahl = String(alle.length);
      leiste.replaceChildren(...alle.map(zeichneKachel));

      const richtig = alle.filter((k) => status(k) === "richtig").length;
      ergebnis.replaceChildren(el("strong", "", `${richtig} von ${alle.length}`), doc.createTextNode(" richtig"));

      zurueck.hidden = vor.hidden = alle.length < 2;
      zeichneHauptknopf(alle);
    }

    function vormerken() {
      if (geplant) return;
      geplant = true;
      (global.requestAnimationFrame || ((f) => global.setTimeout(f, 16)))(zeichne);
    }

    zurueck.addEventListener("click", () => blaettere(-1));
    vor.addEventListener("click", () => blaettere(1));
    liste.addEventListener("input", versteckeHinweis);
    liste.addEventListener("change", versteckeHinweis);

    // Wischen: waagerecht und deutlich, nie in Eingaben oder Videos.
    let start = null;
    liste.addEventListener("touchstart", (e) => {
      const t = e.touches?.[0];
      const ziel = e.target?.closest?.("input, textarea, select, video, iframe, .video-einbettung, [data-kein-wischen]");
      start = !aktiv || uebersicht || !t || ziel ? null : { x: t.clientX, y: t.clientY };
    }, { passive: true });
    liste.addEventListener("touchend", (e) => {
      const t = e.changedTouches?.[0];
      if (!start || !t) return;
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      start = null;
      if (Math.abs(dx) > 70 && Math.abs(dy) < 50) blaettere(dx < 0 ? 1 : -1);
    }, { passive: true });

    const beobachter = new global.MutationObserver(vormerken);
    beobachter.observe(liste, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "disabled", "hidden"], characterData: true });
    beobachter.observe(schritt, { attributes: true, attributeFilter: ["hidden"] });
    vormerken();

    return Object.freeze({ gehe, zeigeUebersicht, aktualisieren: vormerken });
  }

  global.SchiriQuizEinzelansicht = Object.freeze({ erstelleEinzelansicht });
})(globalThis);
