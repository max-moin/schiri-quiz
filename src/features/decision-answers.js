(function stelleEntscheidungsAntwortenBereit(global) {
  "use strict";

  const ORTE = [
    "Ort des Vergehens",
    "Wo der Ball zuletzt gespielt wurde",
    "Nächster Punkt auf der Seitenlinie",
    "Torraumlinie",
    "Strafstoßmarke",
    "Mittelpunkt",
  ];

  // Haengt an die Loesungszeile, welcher Antworttyp das war. Das
  // Feedback-Fenster bietet danach die passenden Bezuege an.
  function mitBezug(zeile, bezug) {
    if (zeile && zeile.dataset) zeile.dataset.bezug = bezug;
    return zeile;
  }

  function erstelleEntscheidungsAntworten({
    getZugang, zeigeFehler, versteckeFehler, frageAnsicht,
    baueVideoEinbettungModal, baueVorlesenButton, baueWarumButton,
    beiWochenfrageBeantwortet,
    vorWochenantwort = null,
    entscheidungSenden = null,
    nachEntscheidung = null,
    quizJoker = null,
  }) {
    let optionen = null;

    async function bereiteVor() {
      if (!optionen) {
        const [auswahl, orte] = await Promise.all([
          import("../website/entscheidungs-optionen.js"),
          import("../shared/ausfuehrungsorte.js"),
        ]);
        optionen = { ...auswahl, ...orte };
      }
      return optionen;
    }

    function festerOrt(frage) {
      return frage?.antwortoptionen?.ortsauswahl_version === 1;
    }

    function ortMoeglich(frage, fortsetzung) {
      return festerOrt(frage)
        ? Boolean(fortsetzung && fortsetzung !== "weiterspielen")
        : optionen.brauchtOrt(fortsetzung);
    }

    // ============================================================
    //  Was verlangt diese Frage ueberhaupt? (v101/v102)
    // ============================================================
    //  Max am 31.08.2026: "Dass man das alles selektieren kann und sagen
    //  kann: die Antwortoptionen, die musst du nicht mit angeben."
    //
    //  Die Schalter kommen mit wochen_fragen aus der Datenbank. Fehlen
    //  sie (aeltere Datenbank oder eine Frage ohne Icon-Loesung), gilt
    //  der alte Zustand: alles verlangt. Lieber zu streng als
    //  stillschweigend nachlaessig - eine zu strenge Oberflaeche faellt
    //  sofort auf, eine zu lasche erst bei der Auswertung.
    function verlangt(frage, name) {
      return frage?.[name] !== false;
    }

    // Die Trikotfarben sind Darstellung, keine Antwort. Aus, wenn die
    // Frage keine Farben nennt - dann steht dort nur "Heim" und "Gast".
    function zeigtTrikotfarben(frage) {
      return frage?.zeigt_trikotfarben !== false;
    }

    // ============================================================
    //  Mehrere persoenliche Strafen (v104, 31.08.2026)
    // ============================================================
    //  Max' Fall: der Einwechselspieler bekommt erst eine Verwarnung
    //  fuer das Betreten des Feldes und danach Gelb-Rot fuer das
    //  Unterbinden eines verheissungsvollen Angriffs. Zwei Strafen in
    //  einer Szene - vorher passte in das Formular genau eine.
    //
    //  Zwei Entscheidungen von Max stecken in der Datenstruktur:
    //  - Reihenfolge egal: Gelb+Gelb-Rot zaehlt wie Gelb-Rot+Gelb. Die
    //    Bewertung sortiert beide Listen, hier genuegt eine Reihe.
    //  - Je Strafe eine eigene Person: Mannschaft, Rolle und
    //    Rueckennummer stehen im Eintrag, nicht an der Frage.
    //
    //  "keine" ist KEIN Listeneintrag - keine Strafe ist die leere
    //  Liste. Weil die leere Liste aber auch "noch nichts gewaehlt"
    //  heisst, merkt keine_strafe die ausdrueckliche Wahl "Keine".
    //  Ohne diese Unterscheidung waere der Absenden-Knopf sofort frei,
    //  obwohl die Frage unbeantwortet ist.
    const HOECHSTENS_STRAFEN = 4;   // die Datenbank laesst position 1..4

    function neueWahl() {
      return {
        spielfortsetzung: null,
        fortsetzung_fuer: null,
        fortsetzung_ort: "",
        begruendung: "",
        strafen: [],
        keine_strafe: false,
      };
    }

    function neueStrafe(schluessel) {
      return {
        strafe: schluessel,
        fuer_mannschaft: null,
        strafe_fuer_rolle: "feldspieler",
        rueckennummer: null,
      };
    }

    function kopf(frage, container) {
      const badges = frageAnsicht.baueBadges(frage);
      if (badges) container.appendChild(badges);
      const titel = document.createElement("div");
      titel.className = "frage-text";
      titel.textContent = frage.frage_text;
      const zeile = document.createElement("div");
      zeile.className = "frage-text-zeile";
      zeile.appendChild(titel);
      const vorlesen = baueVorlesenButton(frage.frage_text);
      if (vorlesen) zeile.appendChild(vorlesen);
      container.appendChild(zeile);
      const bild = frageAnsicht.baueFrageBild?.(frage);
      if (bild) container.appendChild(bild);
      const video = baueVideoEinbettungModal(
        frage.video_url, frage.video_start_sekunden, frage.video_end_sekunden,
        frage.video_stumm, frage.antwort_hinweis
      );
      if (video) container.appendChild(video);
    }

    function feldset(titel) {
      const feld = document.createElement("fieldset");
      feld.className = "entscheidung-block";
      const legend = document.createElement("legend");
      legend.textContent = titel;
      feld.appendChild(legend);
      return feld;
    }

    function auswahlButton({ text, wert, aktiv, icon, klasse = "", langtext }, beiKlick) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `entscheidung-knopf ${klasse}${aktiv ? " aktiv" : ""}`;
      button.setAttribute("aria-pressed", aktiv ? "true" : "false");
      // Abgekuerzt wird nur, was man sieht. Wer vorlesen laesst, hoert
      // weiterhin "Schiedsrichter-Ball" statt "SR-Ball".
      if (langtext && langtext !== text) {
        button.title = langtext;
        button.setAttribute("aria-label", langtext);
      }
      if (icon) {
        const symbol = document.createElement("span");
        symbol.className = "entscheidung-symbol";
        symbol.innerHTML = icon;
        button.appendChild(symbol);
      }
      const label = document.createElement("span");
      label.textContent = text;
      button.appendChild(label);
      button.dataset.wert = wert;
      button.addEventListener("click", beiKlick);
      return button;
    }

    function trikotButton(frage, seite, aktiv, beiKlick) {
      const button = auswahlButton({
        text: optionen.mannschaftLabel(seite), wert: seite, aktiv, klasse: "mannschaft",
      }, beiKlick);
      // Ohne Farbangabe in der Frage waere eine Farbflaeche eine
      // Information, die die Frage nie gegeben hat.
      if (!zeigtTrikotfarben(frage)) return button;
      const farbe = frage.trikot_heim && seite === "heim" ? frage.trikot_heim
        : frage.trikot_gast && seite === "gast" ? frage.trikot_gast
        : frage.entscheidung_darstellung?.[`trikot_${seite}`]
          || (seite === "heim" ? "#e4032e" : "#1d4ed8");
      const trikot = document.createElement("span");
      trikot.className = "entscheidung-trikot";
      trikot.style.setProperty("--trikot", farbe);
      button.prepend(trikot);
      return button;
    }

    function zeichneForm(frage, container, wahl) {
      container.schiriAntwortLesen = () => baueAntwort(frage, wahl);
      const alt = container.querySelector(".entscheidung-form");
      const form = document.createElement("div");
      form.className = "entscheidung-form";

      if (verlangt(frage, "fordert_fortsetzung")) {
      const fortsetzung = feldset("Wie geht es weiter?");
      fortsetzung.dataset.pflicht = "fortsetzung";
      const fortRaster = document.createElement("div");
      fortRaster.className = "entscheidung-raster fortsetzungen";
      for (const eintrag of optionen.FORTSETZUNGEN) {
        fortRaster.appendChild(auswahlButton({
          // Kurzform auf dem Knopf, voller Name fuer Vorleseprogramme.
          text: optionen.fortsetzungKurz(eintrag.schluessel),
          langtext: eintrag.label,
          wert: eintrag.schluessel,
          aktiv: wahl.spielfortsetzung === eintrag.schluessel,
          icon: eintrag.icon,
        }, () => {
          wahl.spielfortsetzung = eintrag.schluessel;
          if (!optionen.brauchtRichtung(eintrag.schluessel)) wahl.fortsetzung_fuer = null;
          if (!ortMoeglich(frage, eintrag.schluessel)) wahl.fortsetzung_ort = "";
          zeichneForm(frage, container, wahl);
        }));
      }
      fortsetzung.appendChild(fortRaster);
      form.appendChild(fortsetzung);

      if (optionen.brauchtRichtung(wahl.spielfortsetzung)
          && verlangt(frage, "fordert_fortsetzung_fuer")) {
        const richtung = feldset("Für welche Mannschaft?");
        richtung.dataset.pflicht = "richtung";
        const reihe = document.createElement("div");
        reihe.className = "entscheidung-raster zwei";
        ["heim", "gast"].forEach((seite) => reihe.appendChild(trikotButton(
          frage, seite, wahl.fortsetzung_fuer === seite,
          () => { wahl.fortsetzung_fuer = seite; zeichneForm(frage, container, wahl); }
        )));
        richtung.appendChild(reihe);
        form.appendChild(richtung);
      }

      if (ortMoeglich(frage, wahl.spielfortsetzung)
          && verlangt(frage, "fordert_fortsetzung_ort")) {
        // Sechs Knopfreihen plus Textfeld haben die Frage auf dem iPhone
        // ewig lang gemacht - Max am 31.08.2026: "Das mit 'Wo wird
        // fortgesetzt' wuerde ich eher als Drop-down-Menue machen, weil
        // sonst die Liste zu lang wird. Stell dir mal vor, das ist auf
        // dem iPhone, und das zieht sich ja dann alles ewig lang."
        //
        // Das Freitextfeld bleibt und erscheint nur, wenn "Anderer Ort"
        // gewaehlt ist. Es ersatzlos zu streichen waere falsch: der Ort
        // ist eine freie Antwort, die die KI bewertet, und sechs
        // Vorgaben decken nicht jede Szene ab.
        const ort = feldset("Wo wird fortgesetzt?");
        ort.dataset.pflicht = "ort";
        const eigenerOrt = wahl.fortsetzung_ort !== "" && !ORTE.includes(wahl.fortsetzung_ort);

        const auswahl = document.createElement("select");
        auswahl.className = "entscheidung-ort-auswahl";
        auswahl.setAttribute("aria-label", "Wo wird fortgesetzt?");
        const leer = document.createElement("option");
        leer.value = "";
        leer.textContent = "Bitte wählen …";
        auswahl.appendChild(leer);
        for (const { id, label: text } of festerOrt(frage)
          ? optionen.ortsauswahlFuerRegel(frage.regel_nummer)
          : ORTE.map(label => ({ id: label, label }))) {
          const option = document.createElement("option");
          option.value = id;
          option.textContent = text;
          option.selected = wahl.fortsetzung_ort === id;
          auswahl.appendChild(option);
        }
        if (festerOrt(frage)) {
          const weitere = document.createElement("optgroup");
          weitere.label = "Weitere Orte";
          const vorne = new Set(optionen.ortsauswahlFuerRegel(frage.regel_nummer).map(o => o.id));
          for (const { id, label: text } of optionen.ortsauswahlFuerRegel(null)) {
            if (vorne.has(id)) continue;
            const option = document.createElement("option");
            option.value = id;
            option.textContent = text;
            option.selected = wahl.fortsetzung_ort === id;
            weitere.appendChild(option);
          }
          if (weitere.childElementCount) auswahl.appendChild(weitere);
          auswahl.addEventListener("change", () => {
            wahl.fortsetzung_ort = auswahl.value;
            aktualisiereSenden(form, wahl, frage);
          });
          ort.appendChild(auswahl);
          form.appendChild(ort);
        } else {
        const anderer = document.createElement("option");
        anderer.value = "__anderer__";
        anderer.textContent = "Anderer Ort – selbst formulieren";
        anderer.selected = eigenerOrt;
        auswahl.appendChild(anderer);
        ort.appendChild(auswahl);

        const label = document.createElement("label");
        label.className = "entscheidung-anderer-ort";
        label.hidden = !eigenerOrt;
        label.append("Eigene Formulierung");
        const input = document.createElement("input");
        input.type = "text";
        input.maxLength = 180;
        input.placeholder = "z. B. dort, wo das Foul passiert ist";
        input.value = eigenerOrt ? wahl.fortsetzung_ort : "";
        input.addEventListener("input", () => {
          wahl.fortsetzung_ort = input.value;
          aktualisiereSenden(form, wahl, frage);
        });
        label.appendChild(input);
        ort.appendChild(label);

        auswahl.addEventListener("change", () => {
          if (auswahl.value === "__anderer__") {
            // Nicht neu zeichnen, sonst verliert das Textfeld sofort den
            // Fokus und die Tastatur klappt auf dem Handy wieder zu.
            wahl.fortsetzung_ort = input.value;
            label.hidden = false;
            input.focus();
          } else {
            wahl.fortsetzung_ort = auswahl.value;
            label.hidden = true;
          }
          aktualisiereSenden(form, wahl, frage);
        });
        form.appendChild(ort);
        }
      }

      }   // Ende: fordert_fortsetzung

      if (verlangt(frage, "fordert_strafe")) {
      // Die obere Reihe bleibt der Einstieg und entscheidet nur ueber die
      // ERSTE Karte: "Keine" heisst keine Bloecke, jede Karte legt den
      // ersten Block an. Wer nur eine Karte gibt - der Normalfall - tippt
      // also genau einmal, wie vorher auch.
      //
      // Max zur Bedienung: "Du hast so einen Button 'Weitere
      // persoenliche Strafe hinzufuegen'. Du klickst darauf, dann kommt
      // nochmal das Fenster auf, und dann klickst du auf 'Gelbe Karte'."
      const strafe = feldset("Persönliche Strafe?");
      strafe.dataset.pflicht = "strafe";
      const strafRaster = document.createElement("div");
      strafRaster.className = "entscheidung-raster strafen";
      for (const eintrag of optionen.STRAFEN) {
        const kartenIcon = `<span class="entscheidung-karte ${eintrag.art}"></span>`;
        const istKeine = eintrag.schluessel === "keine";
        strafRaster.appendChild(auswahlButton({
          text: eintrag.label, wert: eintrag.schluessel,
          aktiv: istKeine ? wahl.keine_strafe === true
            : wahl.keine_strafe !== true && wahl.strafen[0]?.strafe === eintrag.schluessel,
          icon: kartenIcon,
        }, () => {
          if (istKeine) {
            wahl.keine_strafe = true;
            wahl.strafen = [];
          } else {
            wahl.keine_strafe = false;
            if (wahl.strafen.length === 0) wahl.strafen.push(neueStrafe(eintrag.schluessel));
            else wahl.strafen[0].strafe = eintrag.schluessel;
          }
          zeichneForm(frage, container, wahl);
        }));
      }
      strafe.appendChild(strafRaster);

      const strafliste = document.createElement("div");
      strafliste.className = "entscheidung-strafliste";
      wahl.strafen.forEach((eintrag, stelle) => {
        strafliste.appendChild(strafblock(frage, container, form, wahl, eintrag, stelle));
      });
      strafe.appendChild(strafliste);

      if (wahl.strafen.length > 0 && wahl.strafen.length < HOECHSTENS_STRAFEN) {
        const mehr = document.createElement("button");
        mehr.type = "button";
        mehr.className = "entscheidung-strafe-mehr";
        mehr.textContent = "Weitere persönliche Strafe hinzufügen";
        mehr.addEventListener("click", () => {
          // Ohne Karte: der neue Block fragt zuerst nach ihr - genau das
          // "Fenster", das Max beschreibt.
          wahl.strafen.push(neueStrafe(null));
          zeichneForm(frage, container, wahl);
        });
        strafe.appendChild(mehr);
      } else if (wahl.strafen.length >= HOECHSTENS_STRAFEN) {
        // Kein stummer Knopf, der nichts tut: lieber sagen, warum hier
        // Schluss ist.
        const grenze = document.createElement("p");
        grenze.className = "entscheidung-strafe-grenze";
        grenze.textContent = `Mehr als ${HOECHSTENS_STRAFEN} persönliche Strafen sind nicht vorgesehen.`;
        strafe.appendChild(grenze);
      }
      form.appendChild(strafe);
      }   // Ende: fordert_strafe

      if (frage.fordert_begruendung === true) {
        const block = feldset('Warum entscheidest du so?');
        block.dataset.pflicht = 'begruendung';
        const text = document.createElement('textarea');
        text.className = 'entscheidung-begruendung';
        text.setAttribute('aria-label', 'Begründung deiner Entscheidung');
        text.maxLength = 600;
        text.rows = 3;
        text.value = wahl.begruendung || '';
        text.required = true;
        const zaehler = document.createElement('small');
        zaehler.className = 'entscheidung-begruendung-zaehler';
        const aktualisieren = () => { wahl.begruendung = text.value; zaehler.textContent = `${text.value.length} / 600`; aktualisiereSenden(form, wahl, frage); };
        text.addEventListener('input', aktualisieren);
        block.append(text, zaehler);
        form.append(block);
        aktualisieren();
      }
      const senden = document.createElement("button");
      senden.type = "button";
      senden.className = "absenden-button entscheidung-absenden";
      senden.textContent = "Entscheidung abschicken";
      senden.addEventListener("click", () => abschicken(frage, container, wahl, senden));
      form.appendChild(senden);
      const feedback = document.createElement("p");
      feedback.className = "feedback entscheidung-feedback";
      feedback.setAttribute("role", "status");
      feedback.setAttribute("aria-live", "polite");
      feedback.hidden = true;
      form.appendChild(feedback);
      if (alt) alt.replaceWith(form); else container.appendChild(form);
      aktualisiereSenden(form, wahl, frage);
    }

    // ============================================================
    //  Ein Block = eine Strafe = eine Person
    // ============================================================
    //  Mannschaft, Rolle und Rueckennummer stehen IM Block, nicht einmal
    //  fuer die ganze Frage. In Max' Fall trifft es zweimal denselben
    //  Einwechselspieler, in anderen Szenen trifft die zweite Karte
    //  jemand anderen - eine gemeinsame Person waere dort schlicht
    //  falsch, ohne dass man es am Bildschirm saehe.
    //
    //  Die Kartenwahl steht erst ab dem zweiten Block IM Block: die des
    //  ersten ist die Reihe oben, damit der haeufige Fall "eine Karte"
    //  ein einziges Tippen bleibt. In den weiteren Bloecken fehlt
    //  "Keine" - keine Strafe ist die leere Liste, kein Listeneintrag.
    function strafblock(frage, container, form, wahl, eintrag, stelle) {
      const block = document.createElement("div");
      block.className = "entscheidung-strafblock";

      const kopfzeile = document.createElement("div");
      kopfzeile.className = "entscheidung-strafblock-kopf";
      const titel = document.createElement("span");
      titel.className = "entscheidung-strafblock-titel";
      titel.textContent = `${stelle + 1}. persönliche Strafe`;
      const weg = document.createElement("button");
      weg.type = "button";
      weg.className = "entscheidung-strafe-entfernen";
      weg.textContent = "Entfernen";
      weg.setAttribute("aria-label", `${stelle + 1}. persönliche Strafe entfernen`);
      weg.addEventListener("click", () => {
        wahl.strafen.splice(stelle, 1);
        // Den letzten Block zu entfernen heisst NICHT "keine Strafe",
        // sondern "noch nichts gewaehlt". Dafuer gibt es den Knopf
        // "Keine" - sonst gaebe ein Fehlgriff stillschweigend eine
        // Antwort ab, die niemand gemeint hat.
        if (wahl.strafen.length === 0) wahl.keine_strafe = false;
        zeichneForm(frage, container, wahl);
      });
      kopfzeile.append(titel, weg);
      block.appendChild(kopfzeile);

      if (stelle > 0) {
        const raster = document.createElement("div");
        raster.className = "entscheidung-raster strafen-weitere";
        raster.dataset.pflicht = `karte-${stelle}`;
        for (const karte of optionen.STRAFEN.filter((k) => k.schluessel !== "keine")) {
          raster.appendChild(auswahlButton({
            text: karte.label, wert: karte.schluessel,
            aktiv: eintrag.strafe === karte.schluessel,
            icon: `<span class="entscheidung-karte ${karte.art}"></span>`,
          }, () => {
            eintrag.strafe = karte.schluessel;
            zeichneForm(frage, container, wahl);
          }));
        }
        block.appendChild(raster);
      }

      const willMannschaft = verlangt(frage, "fordert_strafe_mannschaft");
      const willRolle = verlangt(frage, "fordert_strafe_rolle");
      // Die Rueckennummer haengt an ihrem EIGENEN Schalter und ist nur an,
      // wenn die Frage sie ausdruecklich nennt.
      const willNummer = frage?.fordert_strafe_nummer === true;

      if (willMannschaft || willRolle || willNummer) {
        const hinweis = document.createElement("p");
        hinweis.className = "entscheidung-strafblock-hinweis";
        hinweis.textContent = "Wen trifft die Strafe?";
        block.appendChild(hinweis);
      }

      if (willMannschaft) {
        const teams = document.createElement("div");
        teams.className = "entscheidung-raster zwei";
        teams.dataset.pflicht = `mannschaft-${stelle}`;
        ["heim", "gast"].forEach((seite) => teams.appendChild(trikotButton(
          frage, seite, eintrag.fuer_mannschaft === seite,
          () => { eintrag.fuer_mannschaft = seite; zeichneForm(frage, container, wahl); }
        )));
        block.appendChild(teams);
      }

      const details = document.createElement("div");
      details.className = "entscheidung-person";
      if (willRolle) {
        const rollenLabel = document.createElement("label");
        rollenLabel.dataset.pflicht = `rolle-${stelle}`;
        rollenLabel.append("Rolle");
        const select = document.createElement("select");
        Object.entries(optionen.ROLLEN).forEach(([wert, text]) => {
          if (wert === "trainer" && eintrag.strafe_fuer_rolle !== "trainer") return;
          const opt = document.createElement("option");
          opt.value = wert; opt.textContent = text; opt.selected = eintrag.strafe_fuer_rolle === wert;
          select.appendChild(opt);
        });
        select.addEventListener("change", () => {
          eintrag.strafe_fuer_rolle = select.value;
          aktualisiereSenden(form, wahl, frage);
        });
        rollenLabel.appendChild(select);
        details.appendChild(rollenLabel);
      }
      if (willNummer) {
        const nummerLabel = document.createElement("label");
        nummerLabel.dataset.pflicht = `nummer-${stelle}`;
        nummerLabel.append("Rückennummer");
        const nummer = document.createElement("input");
        nummer.type = "number"; nummer.min = "1"; nummer.max = "99"; nummer.inputMode = "numeric";
        nummer.value = eintrag.rueckennummer == null ? "" : String(eintrag.rueckennummer);
        nummer.addEventListener("input", () => {
          // Nicht neu zeichnen: sonst verliert das Feld bei jeder Ziffer
          // den Fokus und die Tastatur klappt auf dem Handy zu.
          eintrag.rueckennummer = nummer.value ? Number(nummer.value) : null;
          aktualisiereSenden(form, wahl, frage);
        });
        nummerLabel.appendChild(nummer);
        details.appendChild(nummerLabel);
      }
      if (details.childElementCount > 0) block.appendChild(details);
      return block;
    }

    function istRueckennummer(wert) {
      return Number.isInteger(wert) && wert >= 1 && wert <= 99;
    }

    // Prueft nur, was die Frage verlangt. Der Server prueft dasselbe noch
    // einmal (v101).
    //
    // 26.09.2026 - Liste statt ja/nein. Die Wochenauswertung zeigte: Icon-
    // Fragen mit Video wurden nur zu 70 % beantwortet, alle anderen Arten
    // zu 95-100 %. Nach "Direkter Freistoss" und "Rote Karte" erscheinen
    // drei weitere Pflichtangaben (Mannschaft, Ort, wen trifft es) - und
    // der Knopf blieb einfach grau, ohne zu sagen, warum. Wer das nicht
    // fand, ging zur naechsten Frage und kam nicht wieder.
    //
    // Jetzt bleibt der Knopf tippbar. Fehlt etwas, werden genau die
    // offenen Bloecke rot umrandet und der erste rueckt ins Bild - ohne
    // zusaetzlichen Text (Max, 26.09.: "Einfach nur das Feld rot
    // markieren. Das reicht."). Der Name je Block ist nur fuer
    // Screenreader (siehe src/ui/pflichtfeld.js).
    function istVollstaendig(wahl, frage) {
      if (verlangt(frage, "fordert_strafe") && wahl.strafen.length > HOECHSTENS_STRAFEN) return false;
      return fehlendeAngaben(wahl, frage).length === 0;
    }

    function fehlendeAngaben(wahl, frage) {
      const fehlt = [];
      if (frage.fordert_begruendung === true && !String(wahl.begruendung || '').trim()) {
        fehlt.push(['begruendung', 'Bitte begründe deine Entscheidung.']);
      }
      if (verlangt(frage, "fordert_fortsetzung") && !wahl.spielfortsetzung) {
        fehlt.push(["fortsetzung", "Bitte wähle, wie es weitergeht."]);
      }
      if (verlangt(frage, "fordert_fortsetzung") && verlangt(frage, "fordert_fortsetzung_fuer")
          && optionen.brauchtRichtung(wahl.spielfortsetzung) && !wahl.fortsetzung_fuer) {
        fehlt.push(["richtung", "Bitte wähle, für welche Mannschaft es weitergeht."]);
      }
      if (verlangt(frage, "fordert_fortsetzung") && verlangt(frage, "fordert_fortsetzung_ort")
          && ortMoeglich(frage, wahl.spielfortsetzung) && !String(wahl.fortsetzung_ort || "").trim()) {
        fehlt.push(["ort", "Bitte wähle, wo fortgesetzt wird."]);
      }
      if (verlangt(frage, "fordert_strafe")) {
        if (!wahl.keine_strafe && wahl.strafen.length === 0) {
          fehlt.push(["strafe", "Bitte wähle eine persönliche Strafe oder Keine."]);
        }
        wahl.strafen.forEach((eintrag, stelle) => {
          if (!eintrag.strafe || eintrag.strafe === "keine") {
            fehlt.push([`karte-${stelle}`, `Bitte wähle die Karte der ${stelle + 1}. Strafe.`]);
          }
          if (verlangt(frage, "fordert_strafe_mannschaft") && !eintrag.fuer_mannschaft) {
            fehlt.push([`mannschaft-${stelle}`, "Bitte wähle, welche Mannschaft die Strafe trifft."]);
          }
          if (verlangt(frage, "fordert_strafe_rolle") && !eintrag.strafe_fuer_rolle) {
            fehlt.push([`rolle-${stelle}`, "Bitte wähle die Rolle."]);
          }
          const nummerFehlt = frage?.fordert_strafe_nummer === true && !istRueckennummer(eintrag.rueckennummer);
          const nummerFalsch = eintrag.rueckennummer != null && !istRueckennummer(eintrag.rueckennummer);
          if (nummerFehlt || nummerFalsch) {
            fehlt.push([`nummer-${stelle}`, "Bitte gib eine Rückennummer von 1 bis 99 ein."]);
          }
        });
      }
      return fehlt;
    }

    // Rot umranden, was fehlt; entfernen, was inzwischen da ist. Erst nach
    // dem ersten Tippen auf "abschicken" (wahl.versucht) - vorher waere
    // ein halb leeres Formular voller roter Rahmen nur Laerm.
    function markiereFehlendes(form, wahl, frage, { fokus = false } = {}) {
      const pflicht = global.SchiriPflichtfeld;
      if (!pflicht) return;
      const fehlt = new Map(fehlendeAngaben(wahl, frage));
      let erstes = true;
      form.querySelectorAll("[data-pflicht]").forEach((block) => {
        const text = fehlt.get(block.dataset.pflicht);
        if (!text) { pflicht.loesche(block); return; }
        pflicht.melde(block, text, { fokus: fokus && erstes });
        erstes = false;
      });
    }

    function aktualisiereSenden(form, wahl, frage) {
      const button = form.querySelector(".entscheidung-absenden");
      const fertig = istVollstaendig(wahl, frage);
      if (button) {
        // Nicht mehr "disabled": ein gesperrter Knopf nimmt keinen Tipp an
        // und kann deshalb auch nicht zeigen, was fehlt. Optisch bleibt er
        // blass. Bewusst auch KEIN aria-disabled - Vorleseprogramme
        // kuendigen den Knopf sonst als nicht bedienbar an, obwohl er genau
        // das Richtige tut: er fuehrt zur offenen Angabe.
        button.classList.toggle("unvollstaendig", !fertig);
      }
      if (wahl.versucht) markiereFehlendes(form, wahl, frage);
    }

    // ============================================================
    //  Der Vertrag mit dem Server (v104)
    // ============================================================
    //  Neu ist das Feld "strafen": eine Liste mit gelb | gelb_rot | rot.
    //  "keine" steht dort nie - keine Strafe ist die leere Liste.
    //
    //  Mannschaft, Rolle und Rueckennummer gehen nur mit, wenn die Frage
    //  sie verlangt. Ein Wert, nach dem nie gefragt wurde, waere eine
    //  Behauptung ueber die Szene - und die Datenbank wuerde ihn beim
    //  naechsten Umkonfigurieren als Altlast nicht mehr erkennen.
    function baueAntwort(frage, wahl) {
      const strafen = wahl.strafen.map((eintrag) => {
        const raus = { strafe: eintrag.strafe };
        if (verlangt(frage, "fordert_strafe_mannschaft")) raus.fuer_mannschaft = eintrag.fuer_mannschaft;
        if (verlangt(frage, "fordert_strafe_rolle")) raus.strafe_fuer_rolle = eintrag.strafe_fuer_rolle;
        if (frage?.fordert_strafe_nummer === true) {
          raus.rueckennummer = eintrag.rueckennummer == null ? null : String(eintrag.rueckennummer);
        }
        return raus;
      });
      const erste = strafen[0];
      return {
        ...(frage.fordert_begruendung === true ? { begruendung: String(wahl.begruendung || '').trim() } : {}),
        spielfortsetzung: wahl.spielfortsetzung,
        fortsetzung_fuer: wahl.fortsetzung_fuer,
        fortsetzung_ort: ortMoeglich(frage, wahl.spielfortsetzung) ? wahl.fortsetzung_ort : "",
        strafen,
        // Die erste Strafe steht zusaetzlich in den alten Einzelfeldern.
        // Bewertet wird ausschliesslich "strafen" - aber die Klartextzeile
        // der Antwort (entscheidung_anzeige in der Datenbank) liest
        // weiterhin diese Felder. Ohne den Spiegel stuende in der
        // Historie "Keine Strafangabe", obwohl eine Karte gegeben wurde.
        persoenliche_strafe: erste ? erste.strafe : "keine",
        strafe_fuer_mannschaft: erste?.fuer_mannschaft ?? null,
        strafe_fuer_rolle: erste?.strafe_fuer_rolle ?? null,
        strafe_rueckennummer: erste?.rueckennummer ?? null,
      };
    }

    async function abschicken(frage, container, wahl, button) {
      if (button.disabled) return;
      if (!istVollstaendig(wahl, frage)) {
        wahl.versucht = true;
        const form = button.closest(".entscheidung-form");
        if (form) markiereFehlendes(form, wahl, frage, { fokus: true });
        const feedback = container.querySelector(".entscheidung-feedback");
        if (feedback) {
          feedback.hidden = false;
          feedback.classList.add("falsch");
          feedback.textContent = "Noch nicht abgeschickt: " + fehlendeAngaben(wahl, frage).map(([, text]) => text).join(" ");
        }
        return;
      }
      versteckeFehler();
      button.disabled = true;
      button.textContent = "Wird geprüft …";
      const feedback = container.querySelector(".entscheidung-feedback");
      if (feedback) { feedback.hidden = true; feedback.classList.remove("falsch"); }
      try {
        let daten;
        const gegebeneAntwort = baueAntwort(frage, wahl);
        if (typeof entscheidungSenden === "function") {
          daten = await entscheidungSenden(frage, gegebeneAntwort);
        } else {
          if (vorWochenantwort) await vorWochenantwort(frage.id);
          const zugang = getZugang();
          const anfrage = async () => {
          const antwort = await fetch("/api/entscheidung-bewerten", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              schiedsrichterId: zugang.schiedsrichterId,
              frageId: frage.id,
              pin: zugang.pin,
              antwort: gegebeneAntwort,
              joker: Boolean(quizJoker),
              nachfrageBeantworten: wahl.nachfrage === true,
            }),
          });
          daten = await antwort.json();
          if (!antwort.ok) throw new Error(daten.fehler || "Unbekannter Fehler");
          return daten;
          };
          daten=quizJoker?await quizJoker.bewertet(frage.id,anfrage):await anfrage();
        }
        if(daten.nachbesserung_offen){
          container.replaceWith(baueNachfrageElement(frage,daten));
          beiWochenfrageBeantwortet(frage.id); return;
        }
        if(quizJoker?.fortsetzen(container,daten)){button.disabled=false;button.textContent='Entscheidung abschicken';return;}
        const beantworteteKarte = baueBeantworteteFrageElement(frage, {
          korrekt: daten.korrekt,
          entscheidung: { antwort: daten.antwort, loesung: daten.loesung, ergebnis: daten.ergebnis },
        });
        container.replaceWith(beantworteteKarte);
        quizJoker?.markiere(beantworteteKarte,daten);
        if (typeof nachEntscheidung === "function") {
          nachEntscheidung(frage, daten, beantworteteKarte);
        } else {
          beiWochenfrageBeantwortet(frage.id);
        }
      } catch (fehler) {
        feedback.hidden = false;
        feedback.classList.add("falsch");
        feedback.textContent = fehler.message;
        button.disabled = false;
        button.textContent = "Entscheidung abschicken";
        aktualisiereSenden(button.closest(".entscheidung-form") || container, wahl, frage);
      }
    }

    function baueFrageElement(frage) {
      const container = document.createElement("div");
      container.className = "frage-karte frage-karte-entscheidung";
      container.dataset.frageId = frage.id;
      kopf(frage, container);
      zeichneForm(frage, container, neueWahl());
      return container;
    }

    function baueNachfrageElement(frage, daten) {
      const container=document.createElement('div'); container.className='frage-karte frage-karte-entscheidung nachfrage-karte';container.dataset.frageId=frage.id;
      kopf(frage,container);
      const h=document.createElement('h3');h.textContent='Deine Begründung ergänzen';
      const text=document.createElement('p');text.textContent=daten.ki_nachfrage || 'Was ist der entscheidende Grund für deine Entscheidung?';text.className='entscheidung-nachfrage-text';
      const hinweis=document.createElement('p');hinweis.textContent='Die Auflösung bleibt bis zu deiner Ergänzung verborgen.';hinweis.className='entscheidung-nachfrage-kurz';
      const a=daten.antwort || {}, wahl={...neueWahl(),...a,keine_strafe:!a.strafen?.length,nachfrage:true};
      const ursprung=document.createElement('details'),summary=document.createElement('summary'),original=document.createElement('p');summary.textContent='Deine erste Begründung';original.textContent=a.begruendung || '';ursprung.append(summary,original);
      const label=document.createElement('label');label.textContent='Deine Ergänzung';
      const eingabe=document.createElement('textarea');eingabe.className='entscheidung-begruendung';eingabe.maxLength=600;eingabe.rows=3;eingabe.required=true;eingabe.setAttribute('aria-label','Deine Ergänzung zur Begründung');
      eingabe.addEventListener('input',()=>{wahl.begruendung=eingabe.value;});
      label.append(eingabe);
      const button=document.createElement('button');button.type='button';button.className='absenden-button entscheidung-absenden';button.textContent='Ergänzung abschicken';
      const feedback=document.createElement('p');feedback.className='entscheidung-feedback';feedback.setAttribute('role','status');feedback.hidden=true;
      button.addEventListener('click',()=>{if(!eingabe.value.trim()){eingabe.reportValidity();return;}void abschicken(frage,container,wahl,button);});
      container.append(h,text,hinweis,ursprung,label,button,feedback);return container;
    }

    function ergebnisZeile(label, richtig, deins, korrekt) {
      const li = document.createElement("li");
      li.className = `entscheidung-ergebnis-zeile ${richtig ? "gut" : "schlecht"}`;
      const marke = document.createElement("span");
      marke.className = "entscheidung-ergebnis-marke";
      marke.textContent = richtig ? "✓" : "✗";
      const text = document.createElement("span");
      const stark = document.createElement("strong");
      stark.textContent = label;
      text.append(stark, document.createTextNode(`: ${deins || "—"}`));
      if (!richtig) {
        const loesung = document.createElement("small");
        loesung.textContent = `Richtig: ${korrekt || "—"}`;
        text.appendChild(loesung);
      }
      li.append(marke, text);
      return li;
    }

    function antwortTexte(wert) {
      const fortsetzungen = Array.isArray(wert?.spielfortsetzungen_gueltig)
        && wert.spielfortsetzungen_gueltig.length
        ? wert.spielfortsetzungen_gueltig
        : [wert?.spielfortsetzung].filter(Boolean);
      const fortsetzung = fortsetzungen.map((eintrag) =>
        optionen.fortsetzungLabel(eintrag)
        + (optionen.brauchtRichtung(eintrag) && wert?.fortsetzung_fuer
          ? ` für ${optionen.mannschaftLabel(wert.fortsetzung_fuer)}` : "")
      ).join(" oder ");
      return {
        fortsetzung,
        ort: wert?.fortsetzung_ort?.startsWith("ort:v1:")
          ? optionen.ausfuehrungsortLabel(wert.fortsetzung_ort)
          : optionen.brauchtOrt(wert?.spielfortsetzung) ? wert?.fortsetzung_ort : "Entfällt",
      };
    }

    // null heisst "war nicht gefragt" (v101), nicht "falsch". Nur ein
    // ausdrueckliches false ist ein Fehler - sonst zeigte die Aufloesung
    // ein rotes Kreuz bei einem Bestandteil, nach dem nie gefragt wurde.
    function teilnoteOk(...werte) {
      return werte.every((wert) => wert !== false);
    }

    // Die Strafen kommen seit v104 als Liste - die eigene Antwort als
    // antwort.strafen, die Loesung als loesung.strafen. Aeltere Antworten
    // haben nur die vier Einzelfelder; die Historie muss lesbar bleiben,
    // sonst stuende bei jeder alten Antwort "keine Strafe".
    function strafenAusAntwort(wert) {
      if (Array.isArray(wert?.strafen)) return wert.strafen;
      const einzeln = wert?.persoenliche_strafe;
      if (!einzeln || einzeln === "keine") return [];
      return [{
        strafe: einzeln,
        fuer_mannschaft: wert.strafe_fuer_mannschaft,
        strafe_fuer_rolle: wert.strafe_fuer_rolle,
        rueckennummer: wert.strafe_rueckennummer,
      }];
    }

    function strafeText(eintrag) {
      const rolle = eintrag?.strafe_fuer_rolle;
      const nummer = eintrag?.rueckennummer;
      const person = rolle
        ? ` (${optionen.ROLLEN[rolle] || rolle}${nummer ? `, Nr. ${nummer}` : ""})`
        : nummer ? ` (Nr. ${nummer})` : "";
      return optionen.strafeLabel(eintrag?.strafe)
        + (eintrag?.fuer_mannschaft ? ` für ${optionen.mannschaftLabel(eintrag.fuer_mannschaft)}` : "")
        + person;
    }

    function strafenListeElement(liste) {
      const ul = document.createElement("ul");
      ul.className = "entscheidung-strafen-anzeige";
      const eintraege = liste.length ? liste.map(strafeText) : ["Keine persönliche Strafe"];
      for (const text of eintraege) {
        const li = document.createElement("li");
        li.textContent = text;
        ul.appendChild(li);
      }
      return ul;
    }

    // Eine eigene Zeile statt ergebnisZeile: mehrere Strafen in einer
    // Textzeile aneinanderzuhaengen ist auf 390 px nicht mehr lesbar.
    // Untereinander sieht man sofort, welche Karte gefehlt hat.
    function strafenZeile(richtig, deine, korrekte) {
      const li = document.createElement("li");
      li.className = `entscheidung-ergebnis-zeile ${richtig ? "gut" : "schlecht"}`;
      const marke = document.createElement("span");
      marke.className = "entscheidung-ergebnis-marke";
      marke.textContent = richtig ? "✓" : "✗";
      const text = document.createElement("span");
      const stark = document.createElement("strong");
      stark.textContent = Math.max(deine.length, korrekte.length) > 1
        ? "Persönliche Strafen" : "Persönliche Strafe";
      text.append(stark, strafenListeElement(deine));
      if (!richtig) {
        const hinweis = document.createElement("small");
        hinweis.textContent = "Richtig:";
        text.append(hinweis, strafenListeElement(korrekte));
      }
      li.append(marke, text);
      return li;
    }

    function baueBeantworteteFrageElement(frage, antwort) {
      const details = antwort.entscheidung || {};
      if(details.nachbesserung_offen || antwort.nachbesserung_offen) return baueNachfrageElement(frage,{...details,ki_nachfrage:details.ki_nachfrage || antwort.ki_nachfrage});
      const gegeben = details.antwort || {};
      const loesung = details.loesung || {};
      const e = details.ergebnis || {};
      const container = document.createElement("div");
      container.className = `frage-karte frage-karte-entscheidung beantwortet ${antwort.korrekt ? "richtig-karte" : "falsch-karte"}`;
      container.dataset.frageId = frage.id;
      kopf(frage, container);
      const liste = document.createElement("ul");
      liste.className = "entscheidung-ergebnis";
      const deins = antwortTexte(gegeben);
      const richtig = antwortTexte(loesung);
      liste.appendChild(ergebnisZeile("Spielfortsetzung",
        teilnoteOk(e.fortsetzung_richtig, e.richtung_richtig), deins.fortsetzung, richtig.fortsetzung));
      liste.appendChild(ergebnisZeile("Ausführungsort",
        teilnoteOk(e.ort_richtig), deins.ort, richtig.ort));
      liste.appendChild(strafenZeile(
        teilnoteOk(e.strafe_richtig, e.strafziel_richtig, e.rolle_richtig, e.rueckennummer_richtig),
        strafenAusAntwort(gegeben), strafenAusAntwort(loesung)));
      if (loesung.fordert_begruendung === true && e.begruendung_richtig == null) {
        // Stufe 2 (17.12.2026): Pflichtbegründung ohne Bewertung. Der Schiri
        // sieht seinen Text neutral; die Lösung zeigen die Zeilen darüber,
        // die Erklärung kommt über "Erklär mir".
        const li = document.createElement('li');
        li.className = 'entscheidung-ergebnis-zeile offen';
        const text = document.createElement('span');
        const stark = document.createElement('strong');
        stark.textContent = 'Deine Begründung';
        text.append(stark, document.createTextNode(`: ${gegeben.begruendung || '—'}`));
        li.append(text);
        liste.appendChild(li);
      } else if (loesung.fordert_begruendung === true) {
        liste.appendChild(ergebnisZeile('Begründung', e.begruendung_richtig === true,
          gegeben.begruendung || 'Keine Begründung', loesung.begruendung_muster || ''));
        if (e.begruendung_feedback) {
          const feedback = document.createElement('p');
          feedback.className = 'entscheidung-begruendung-feedback';
          feedback.textContent = e.begruendung_feedback;
          container.appendChild(feedback);
        }
      }
      container.appendChild(liste);
      if (e.ort_feedback) {
        const hinweis = document.createElement("p");
        hinweis.className = "entscheidung-ort-feedback";
        hinweis.textContent = e.ort_feedback;
        container.appendChild(hinweis);
      }
      const aktionen = mitBezug(baueWarumButton(frage.id, false), "entscheidung");
      // Welche Teile die Frage abfragt - das Feedback-Fenster bietet nur
      // diese an (Max, 22.12.2026: Ort fehlte, Begruendung oft unnoetig).
      if (aktionen && aktionen.dataset) {
        const teile = [];
        if (verlangt(frage, "fordert_fortsetzung")) teile.push("fortsetzung");
        if (verlangt(frage, "fordert_fortsetzung") && verlangt(frage, "fordert_fortsetzung_ort")) teile.push("ort");
        if (verlangt(frage, "fordert_strafe")) teile.push("strafe");
        if (frage.fordert_begruendung === true) teile.push("begruendung");
        aktionen.dataset.teile = teile.join(" ");
      }
      container.appendChild(aktionen);
      return container;
    }

    return Object.freeze({ bereiteVor, baueFrageElement, baueBeantworteteFrageElement });
  }

  global.SchiriQuizDecisionAnswers = Object.freeze({ erstelleEntscheidungsAntworten });
})(globalThis);
