// ============================================================
//  Kontoknopf im schlanken Quiz-Kopf (22.12.2026)
// ============================================================
//  Rund, mit den Initialen der angemeldeten Person. Er ersetzt die
//  Namenszeile unter dem Kopf und den freistehenden Hilfe-Knopf: beides
//  steht jetzt in einem kleinen Menue. "Problem melden" fuehrt zu den
//  Anliegen an den Obmann - Max will erfahren, wenn etwas nicht klappt.
//  Abmelden steht bewusst nicht hier, sondern im Kontomenue der
//  Vereinsseite (siehe quiz.html, Kommentar an der Angemeldet-Leiste).
// ============================================================

(function stelleQuizKontoBereit(global) {
  "use strict";

  function initialen(name) {
    const teile = String(name || "").replace(/\./g, " ").trim().split(/\s+/).filter(Boolean);
    return teile.slice(0, 2).map((t) => t[0].toUpperCase()).join("") || "?";
  }

  function montiereQuizKonto({ problemAdresse = "mitreden.html#anliegen" } = {}) {
    const doc = global.document;
    const knopf = doc.getElementById("quiz-konto-knopf");
    const leiste = doc.getElementById("angemeldet-leiste");
    const name = doc.getElementById("angemeldet-name");
    if (!knopf || !leiste || !name) return null;

    const el = (tag, klasse, text) => {
      const e = doc.createElement(tag);
      if (klasse) e.className = klasse;
      if (text !== undefined) e.textContent = text;
      return e;
    };

    function abgleichen() {
      const angemeldet = !leiste.hidden && Boolean(name.textContent.trim());
      knopf.hidden = !angemeldet;
      doc.body.classList.toggle("quiz-konto-da", angemeldet);
      knopf.textContent = initialen(name.textContent);
      knopf.setAttribute("aria-label", `${name.textContent.trim()}: Menü mit Hilfe`);
    }

    function oeffnen() {
      const dialog = el("dialog", "quiz-konto-menue");
      dialog.setAttribute("aria-labelledby", "quiz-konto-titel");
      const kopf = el("div", "quiz-konto-kopf");
      const titel = el("h2", "", name.textContent.trim());
      titel.id = "quiz-konto-titel";
      const zu = el("button", "quiz-x");
      zu.type = "button";
      zu.setAttribute("aria-label", "Menü schließen");
      zu.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"></path></svg>';
      kopf.append(titel, zu);

      const hilfe = el("button", "quiz-konto-eintrag", "Hilfe zum Quiz");
      hilfe.type = "button";
      hilfe.addEventListener("click", () => {
        dialog.close();
        doc.querySelector("[data-seitenhilfe]")?.click();
      });
      const melden = el("a", "quiz-konto-eintrag", "Problem melden");
      melden.href = problemAdresse;

      dialog.append(kopf, hilfe, melden);
      zu.addEventListener("click", () => dialog.close());
      dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
      dialog.addEventListener("close", () => { dialog.remove(); knopf.focus(); }, { once: true });
      doc.body.append(dialog);
      dialog.showModal();
    }

    knopf.addEventListener("click", oeffnen);
    const beobachter = new global.MutationObserver(abgleichen);
    beobachter.observe(leiste, { attributes: true, attributeFilter: ["hidden"] });
    beobachter.observe(name, { childList: true, characterData: true, subtree: true });
    abgleichen();
    return Object.freeze({ abgleichen });
  }

  global.SchiriQuizKonto = Object.freeze({ montiereQuizKonto, initialen });
})(globalThis);
