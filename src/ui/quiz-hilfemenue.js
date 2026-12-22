// ============================================================
//  Fragezeichen im schlanken Quiz-Kopf (22.12.2026)
// ============================================================
//  Erst war hier ein Knopf mit den Initialen. Max: "Warum sollte man auf
//  MM klicken, wenn dann Hilfe kommt?" Also ein Fragezeichen - es sagt,
//  was dahinter liegt. Das Menue hat zwei Kacheln wie das Feedback-
//  Fenster: Hilfe zur Seite und "Problem melden" an den Obmann.
//  Abmelden steht bewusst nicht hier, sondern im Kontomenue der
//  Vereinsseite (siehe quiz.html, Kommentar an der Angemeldet-Leiste).
// ============================================================

(function stelleHilfemenueBereit(global) {
  "use strict";

  const SYMBOL = {
    hilfe: '<circle cx="12" cy="12" r="9"></circle><path d="M9.5 9.5a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.8"></path><path d="M12 17.2v.1"></path>',
    melden: '<path d="M5 21V4"></path><path d="M5 4h11l-2 4 2 4H5"></path>',
  };

  function montiereHilfemenue({ problemAdresse = "mitreden.html#anliegen" } = {}) {
    const doc = global.document;
    const knopf = doc.getElementById("quiz-hilfe-knopf");
    if (!knopf) return null;

    const el = (tag, klasse, text) => {
      const e = doc.createElement(tag);
      if (klasse) e.className = klasse;
      if (text !== undefined) e.textContent = text;
      return e;
    };

    function kachel(tag, symbol, wort) {
      const k = el(tag, "quiz-hilfe-kachel");
      const bild = el("span", "quiz-hilfe-kachel-symbol");
      bild.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${SYMBOL[symbol]}</svg>`;
      k.append(bild, el("span", "quiz-hilfe-kachel-wort", wort));
      return k;
    }

    function oeffnen() {
      const dialog = el("dialog", "quiz-hilfe-menue");
      dialog.setAttribute("aria-labelledby", "quiz-hilfe-titel");
      const kopf = el("div", "quiz-fenster-kopf");
      const titel = el("h2", "", "Brauchst du Hilfe?");
      titel.id = "quiz-hilfe-titel";
      const zu = el("button", "x-knopf");
      zu.type = "button";
      zu.setAttribute("aria-label", "Menü schließen");
      kopf.append(titel, zu);

      const hilfe = kachel("button", "hilfe", "So geht das Quiz");
      hilfe.type = "button";
      hilfe.addEventListener("click", () => {
        dialog.close();
        doc.querySelector("[data-seitenhilfe]")?.click();
      });
      const melden = kachel("a", "melden", "Problem melden");
      melden.href = problemAdresse;
      const kacheln = el("div", "quiz-hilfe-kacheln");
      kacheln.append(hilfe, melden);

      dialog.append(kopf, kacheln);
      zu.addEventListener("click", () => dialog.close());
      dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
      dialog.addEventListener("close", () => { dialog.remove(); knopf.focus(); }, { once: true });
      doc.body.append(dialog);
      dialog.showModal();
    }

    knopf.addEventListener("click", oeffnen);
    return Object.freeze({ oeffnen });
  }

  global.SchiriQuizHilfemenue = Object.freeze({ montiereHilfemenue });
})(globalThis);
