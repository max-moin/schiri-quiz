// ============================================================
//  Profil-Fenster - einmal gebaut, von jeder Seite aufrufbar
// ============================================================
//  Max am 30.08.2026, woertlich: "Dieses 'Angemeldet als Max Mueller' und
//  dieses 'Ausruestung anfragen / Anliegen melden / Meine Anfragen' - das
//  muessen halt alles auch mit auf die Hauptwebseite. Das hat ja mit dem
//  Quiz gar nichts mehr zu tun."
//
//  Bis dahin stand dieses Markup fest in quiz.html. Damit gab es die
//  Ausruestungs-Anfrage, das Anliegen und "Meine Anfragen" ausschliesslich
//  dort - obwohl keines davon etwas mit Regelfragen zu tun hat.
//
//  Dieselbe Loesung wie beim Anmeldefenster (src/ui/login-dialog.js): das
//  Markup lebt hier und wird in die Seite gehaengt, die es braucht. Die
//  Kennungen der Elemente sind unveraendert uebernommen, damit
//  src/features/profile-requests.js weiter genau diese Fenster bedient -
//  eine zweite Fassung waere genau die Doppelung, die spaeter auseinander
//  laeuft.
//
//  Gestaltung: auf der Quizseite style.css, auf den Vereinsseiten
//  stil/profil.css. Getrennt aus demselben Grund, aus dem basis.css und
//  style.css getrennt sind (siehe Kopf von stil/basis.css): das Quiz
//  laeuft und wird benutzt, eine gemeinsame Datei hiesse, dass jede
//  Aenderung an der Vereinsseite es kaputtmachen kann.
// ============================================================

(function stelleProfilFensterBereit(global) {
  "use strict";

  const GERUEST = `
  <!-- Anfrage-Formular (12.07.2026, Baustein 5a: Anfragen-System, Baustein A
       der Backlog-Spec) - Ausrüstungs-Anfrage stellen, erreichbar über das
       neue Profil-Panel. -->
  <div id="anfrage-formular-overlay" class="erklaerung-overlay profil-fenster" hidden>
    <div class="erklaerung-popup" role="dialog" aria-modal="true" aria-labelledby="anfrage-formular-titel">
      <div class="erklaerung-kopf">
        <h3 id="anfrage-formular-titel">Ausrüstung anfragen 📋</h3>
        <button id="anfrage-formular-schliessen-button" class="erklaerung-schliessen-button x-knopf" type="button" aria-label="Schließen">✕</button>
      </div>

      <div id="anfrage-formular-inhalt">
        <label for="anfrage-kategorie-auswahl">Was brauchst du?</label>
        <select id="anfrage-kategorie-auswahl">
          <option value="">– bitte auswählen –</option>
        </select>

        <fieldset id="anfrage-farbe-bereich" class="ausruestungs-farbblock" hidden>
          <legend>Farbe (optional)</legend>
          <div id="anfrage-farbwahl" class="ausruestungs-farbwahl"></div>
          <input id="anfrage-andere-farbe" type="text" autocomplete="off" placeholder="Andere Farbe" hidden />
          <input id="anfrage-farbe-eingabe" type="hidden" />
        </fieldset>

        <div id="anfrage-groesse-bereich" hidden>
          <label for="anfrage-groesse-eingabe">Größe (optional)</label>
          <input id="anfrage-groesse-eingabe" type="text" autocomplete="off" placeholder="z. B. L oder 42" />
        </div>

        <div id="anfrage-preis-bereich" hidden>
          <label for="anfrage-preis-eingabe">Was kostet es ungefähr? (optional)</label>
          <input id="anfrage-preis-eingabe" type="text" inputmode="decimal" autocomplete="off"
                 placeholder="z. B. 35 oder 35,50" />
          <small id="anfrage-preis-hinweis">Wenn du ein bestimmtes Produkt im Blick hast, hilft
            der Preis bei der Freigabe. Lass es sonst einfach leer.</small>
        </div>

        <div id="anfrage-aermellaenge-bereich" hidden>
          <label for="anfrage-aermellaenge-auswahl">Ärmellänge</label>
          <select id="anfrage-aermellaenge-auswahl">
            <option value="">– bitte auswählen –</option>
            <option value="kurz">Kurzarm</option>
            <option value="lang">Langarm</option>
          </select>
        </div>

        <fieldset class="anfrage-beschaffung">
          <legend>Wie möchtest du die Ausrüstung bekommen?</legend>
          <label class="anfrage-beschaffung-option">
            <input id="anfrage-beschaffung-selbst" type="radio" name="anfrage-beschaffungsweg" value="weg2_schiri_besorgt" checked />
            <span><strong>Ich kaufe sie selbst</strong><small>Standard · Nach der Freigabe reichst du den Beleg ein.</small></span>
          </label>
          <label class="anfrage-beschaffung-option">
            <input type="radio" name="anfrage-beschaffungsweg" value="weg1_obmann_besorgt" />
            <span><strong>Der Verein soll sie bestellen</strong><small>Größe und Ausführung bitte möglichst genau angeben.</small></span>
          </label>
          <p>Das ist dein Wunsch. Der Obmann kann den Weg bei der Prüfung noch anpassen.</p>
        </fieldset>

        <label for="anfrage-anmerkung-eingabe">Anmerkung zu diesem Stück (optional)</label>
        <textarea id="anfrage-anmerkung-eingabe" rows="2" maxlength="1000"
                  placeholder="z. B. Ersatz für ein verschlissenes Trikot"></textarea>
        <button id="anfrage-position-hinzufuegen" class="sekundaer-button" type="button">Dieses Stück übernehmen</button>
        <button id="anfrage-position-bearbeiten-abbrechen" class="sekundaer-button" type="button" hidden>Bearbeitung abbrechen</button>

        <section class="anfrage-sammelkorb" aria-labelledby="anfrage-sammelkorb-titel">
          <h4 id="anfrage-sammelkorb-titel">Deine Anfrage <span id="anfrage-positionen-anzahl">Noch kein Stück</span></h4>
          <ul id="anfrage-positionen-liste"></ul>
          <p id="anfrage-positionen-leer">Übernimm dein erstes Stück mit dem Button oben. Danach kannst du weitere hinzufügen.</p>
        </section>

        <label for="anfrage-gesamt-anmerkung">Anmerkung zur gesamten Anfrage (optional)</label>
        <textarea id="anfrage-gesamt-anmerkung" rows="2" maxlength="1500"
                  placeholder="Was sollen wir zur ganzen Anfrage wissen?"></textarea>

        <p id="anfrage-formular-hinweis" class="hinweis" hidden></p>
        <button id="anfrage-absenden-button" type="button">Anfrage absenden</button>
      </div>

      <div id="anfrage-formular-erfolg" hidden>
        <h3>Anfrage gesendet</h3>
        <p>Alle Stücke wurden gemeinsam eingereicht; dein gewünschter Beschaffungsweg wurde mitgeschickt. Der Obmann prüft sie, und der Verein kann über jedes Stück einzeln entscheiden.</p>
        <p>Wenn du selbst einkaufst, kannst du den Kauf nach der Freigabe bestätigen und die Rechnung sofort oder später hochladen. Bewahre den Originalbeleg bis zur Erstattung auf.</p>
        <button id="anfrage-formular-erfolg-schliessen-button" class="sekundaer-button" type="button">Schließen</button>
      </div>
    </div>
  </div>

  <!-- Rechnungs-Upload (12.07.2026, Baustein 5c: Baustein D, Weg 2) - nur
       erreichbar über eine Zeile in "Meine Anfragen", die angenommen ist
       UND wo der Obmann "Schiri besorgt es selbst" gewählt hat. Foto wird
       vor dem Hochladen im Browser verkleinert (siehe app.js
       "komprimiereBildAufBase64"), damit auch normale Handyfotos
       problemlos als Base64 übertragen werden können. -->
  <div id="rechnung-upload-overlay" class="erklaerung-overlay profil-fenster" hidden>
    <div class="erklaerung-popup" role="dialog" aria-modal="true" aria-labelledby="rechnung-upload-titel">
      <div class="erklaerung-kopf">
        <h3 id="rechnung-upload-titel">Rechnung hochladen 🧾</h3>
        <button id="rechnung-upload-schliessen-button" class="erklaerung-schliessen-button x-knopf" type="button" aria-label="Schließen">✕</button>
      </div>

      <div id="rechnung-upload-inhalt">
        <p class="hinweis">Mach ein Foto von der Rechnung oder wähle eins aus deiner Galerie. Bewahre den Originalbeleg trotzdem auf, bis der Verein bestätigt hat, dass das Foto ausreicht.</p>
        <input id="rechnung-datei-eingabe" type="file" accept="image/*" />
        <img id="rechnung-vorschau-bild" alt="Vorschau der Rechnung" hidden />
        <p id="rechnung-upload-hinweis" class="hinweis" hidden></p>
        <button id="rechnung-hochladen-button" type="button" disabled>Hochladen</button>
      </div>

      <div id="rechnung-upload-erfolg" hidden>
        <p>Danke, die Rechnung ist beim Schiri-Obmann angekommen!</p>
        <button id="rechnung-upload-erfolg-schliessen-button" class="sekundaer-button" type="button">Schließen</button>
      </div>
    </div>
  </div>
`;

  // Idempotent: mehrfaches Aufrufen darf die Fenster nicht verdoppeln.
  // Aufgerufen wird aus zwei Welten (app.js im Quiz, seite.js auf den
  // Vereinsseiten) - und auf training.html laufen beide Skripte nebeneinander.
  function sorgeFuerFenster() {
    if (document.getElementById("anfrage-formular-overlay")) return;
    const halter = document.createElement("div");
    halter.innerHTML = GERUEST;
    while (halter.firstChild) document.body.appendChild(halter.firstChild);
  }

  global.SchiriProfilFenster = Object.freeze({ sorgeFuerFenster });
})(globalThis);
