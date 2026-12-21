# Konzept: Schiri-Spiel, einfachere Website, Laufdaten von der Uhr

Stand 20.12.2026. Am Ende stehen die Entscheidungen, die Max treffen muss. Zu
allem anderen gibt es eine Empfehlung.

---

## 1. Schiri-Spiel

### Stand nach Max' Rückmeldung (20.12.)

- Keine Tagesfrage, kein Zwang zu „einmal am Tag“. Das Spiel soll zum Zocken
  sein.
- Das Stellungsspiel gefällt (Ablauf, Bewegung vorab, Idealzone, Punkte).
  Problem: 100–150 Szenen von Hand zu bauen (Laufwege, Schiri-Position) ist
  nicht machbar, und handgebaute Zonen sind fehleranfällig (Szene 3 hatte den
  Assistenten falsch).

### Lösung: Szenen aus Regeln erzeugen statt von Hand

Der Prototyp erzeugt jetzt jede Szene aus einer Nummer (gleiche Nummer = gleiche
Szene). Damit gibt es beliebig viele Szenen, und keine muss jemand zeichnen.

- **Assistenten werden gerechnet, nicht geschätzt.** Höhe des vorletzten
  Verteidigers oder des Balls, je nachdem, was näher an der Torlinie ist. Steht
  keiner davon in der eigenen Hälfte: Mittellinie. Genau Max' Einwand zu Szene 3
  ist damit automatisch richtig. Geprüft mit 600 erzeugten Szenen.
- **Schiri-Zone ist eine Faustregel:** schräg hinter dem Spiel, auf der Seite
  weg vom aktiven Assistenten, etwa 13 m vom Ball, nicht tief im Strafraum.
  Das stimmt für offenes Spiel gut, für Sonderfälle nicht immer.
- **Standards** (Eckstoß, Freistoß, Strafstoß, Abstoß) bleiben Vorlagen. Die
  Eckstoß-Szene, die Max gut fand, ist eine davon und wird gespiegelt. Pro
  Standard reicht eine Vorlage mit Zufallsvarianten, also etwa 5 statt 150 Stück.
- **Qualität sichern:** Jede Szene hat eine Nummer. Ein Knopf „Passt nicht“
  sperrt diese Nummer. Max prüft also nur Stichproben, statt alles zu bauen.

### Zweite Spielidee: Abseits-Blitz (im Prototyp spielbar)

Kurzer Anlauf, Pass, Standbild. Drei Sekunden für „Abseits“ oder „Kein Abseits“.
Jede richtige Antwort verlängert die Serie, die Abstände werden mit der Serie
knapper (von 2,5 m bis unter 0,5 m). Ein Fehler beendet die Serie.

- Läuft komplett aus Regeln, also unendlich viele Aufgaben ohne Pflegeaufwand.
- Schnell, mit Bestwert, gut zum „nur noch eine Runde“. Das ist der Teil, der
  zum Zocken taugt.
- Gleiche Technik wie das Stellungsspiel, beide passen auf eine Seite.

### Weitere Ideen, die auf derselben Technik aufbauen

| Idee | Kurz | Pflegeaufwand |
| --- | --- | --- |
| **Vorteil oder Pfiff** | Szene läuft, Foul passiert. Man tippt im richtigen Moment „Pfiff“ oder lässt laufen. Punkte für das richtige Fenster. | mittel (Foulmomente als Vorlagen) |
| **Laufweg** | Man zieht den Laufweg des Schiris während einer 10-Sekunden-Szene mit dem Finger. Bewertet wird, wie oft man in der Zone war. | niedrig (aus Regeln) |
| **Duell** | Zwei Leute bekommen dieselben Nummern, wer mehr Punkte hat, gewinnt. Teilen per Link mit Nummer. | niedrig |

### Wo es laufen soll

| | Teil von schiri-quiz | Eigene Seite mit eigenem Namen |
| --- | --- | --- |
| Start | sofort, gleiche Anmeldung | neue Domain, neues Erscheinungsbild |
| Datenschutz | Vereinsdaten und Spieldaten liegen zusammen | sauber getrennt, kein Vereinsbezug |
| Vermarktung | schwer, die Seite ist ein Vereinsangebot | möglich |
| Rückweg zum Quiz | direkt | über einen Link „Für deinen Verein“ |

**Empfehlung:** Erst als Modus auf der Vereinsseite ausprobieren (Abseits-Blitz
plus Stellung, ohne Anmeldung, Bestwert nur im Browser). Trägt es, zieht es auf
eine eigene Seite mit eigenem Supabase-Projekt um. Der Code ist dafür schon
eigenständig, er braucht keine Vereinsdaten.

**Spielbarer Prototyp** (privat, nur für Max):
https://claude.ai/artifact/Fz4M7ZtQyGZv8UwJMG1ZKZ

---

### Stand 20.12. (nach zweiter Rückmeldung)

- Stellungsspiel: Max will keine „KI-Mutmaßung“ als Ideallösung. Die Quellen
  (IFAB, KVF Meißen, IG Schiedsrichter) geben für offenes Spiel nur Bereiche
  und Grundsätze her. Exakt ist nur die Assistenten-Höhe. Sonderfälle (Konter,
  Spiel an der Eckfahne, Torwart draußen, Abseitsfalle) und das Pfeifen ohne
  Assistenten stehen dort nicht konkret. Weg nach vorn, falls weiterverfolgt:
  Zonen nur von einem Lehrwart freigegeben, nach der Abgabe die Punkte der
  anderen als graue Wolke zeigen (Max' Idee), Szenen „mit“ und „ohne
  Assistenten“ (dann Fähnchen sichtbar, aber fest).
- Abseits-Blitz, „Die Linie halten“, Spielbericht: verworfen.
- Neue Richtung: **Wahrnehmungstraining** mit Spielmechanik.

### Richtung „Schiri-Fokus“: Wahrnehmung trainieren

**Was Schiris kognitiv brauchen** (Forschung zu Schiedsrichtern):
Aufmerksamkeit verteilen (Ball, Zweikampf, Assistent, Raum), periphere
Wahrnehmung, Antizipation, Entscheiden unter Zeitdruck, Konzentration über
90 Minuten, Arbeitsgedächtnis.

**Was die Forschung zur Wirkung sagt (ehrlich):**
- Videobasiertes Entscheidungstraining verbessert Schiri-Entscheidungen
  nachweislich (Meta-Analyse 2025). Das macht das Wochenquiz mit Videos schon.
- Allgemeines Verfolgungstraining (Multiple Object Tracking) wird besser in
  genau dieser Aufgabe. Übertragung auf das echte Spiel ist kaum belegt.
- Folgerung: Rundumblick als **Aktivierung und Spaß** verkaufen, nicht als
  „macht dich zum besseren Schiri“.

**Rundumblick (spielbarer Prototyp):** https://claude.ai/artifact/7uo2MijwbBGuPuLmEoWcfA
Spieler merken, verfolgen, nebenbei die Fahne am Rand erkennen, am Ende
antippen. Stufen von Kreisklasse bis WM-Finale, Auf- und Abstieg je nach
Fehlern. Alles aus Zufall erzeugt, kein Inhalt zu pflegen.

**Weitere Übungen auf derselben Technik:**
- Pfiff-Reflex: Zweikämpfe blitzen auf, nur bei Foul tippen (Reaktion und
  Impulskontrolle).
- Blickwechsel: Ball in der Mitte verfolgen, gleichzeitig wechselnde
  Rückennummern am Rand ablesen.
- Gedächtnis: Nummernfolge von Gelb-Sündern merken, steigende Länge.

**Spielmechanik (Inkrementell-Elemente):** Punkte aus den Übungen sind die
Währung. Damit schaltet man Stufen frei, baut seine „Schiri-Laufbahn“ aus und
holt sich Abzeichen. Tägliche Aktivierung zählt als Serie, darf aber nie Pflicht
sein.

### Aufwärmen am Spieltag (ohne Spiel)

Fürs Hilfemenü: FIFA 11+ Referees ist das einzige strukturierte
Aufwärmprogramm für Schiris (Verletzungen nachweislich seltener). Darauf
aufbauend ein Ablauf mit Zeitangaben, plus zwei Minuten Rundumblick als
geistige Aktivierung in der Kabine.

### Stand 20.12. (dritte Rückmeldung): drei Säulen statt einem Spiel

Max: Rundumblick macht Spaß, Ligen-Aufstieg und Leertaste gefallen, aber der
Trainingseffekt fürs echte Spiel ist offen. Schwerpunkt soll auf das
nachweislich wirksame Entscheidungstraining. Dazu: echte Aktivierung vor dem
Spiel und Konzentration über 90 Minuten.

**Was die Forschung dazu hergibt:**

| Ziel | Beleglage | Folgerung |
|---|---|---|
| Entscheiden | 6 randomisierte Studien, 163 Schiris: Videotraining verbessert Entscheidungen deutlich (großer Effekt). Übertragung aufs echte Spiel kaum untersucht, aber am naheliegendsten. | Hauptsäule. |
| Wohin schauen | Spitzen-Schiris schauen länger auf den Körperteil im Zweikampf und tasten schneller ab, ohne festes Blickmuster. Untere Klassen schauen öfter auf Unwichtiges. | Übung, die den Blick auf die Kontaktzone lenkt. |
| Aktivierung | Kurze, mittelschwere Denkaufgaben zusammen mit dem körperlichen Aufwärmen verbessern Reaktion und Leistung danach. Zu lang macht müde. 15 Minuten Pause danach lassen den Effekt verpuffen. Keine Studie mit Schiris. | Rundumblick passt, aber nur 3–4 Minuten und direkt vor dem Rausgehen. |
| 90 Minuten | Widersprüchlich: Einige Studien finden mehr Fehler in der zweiten Halbzeit oder den letzten 10 Minuten, andere nicht. Ursache unklar. Achtsamkeitstraining für Schiris nur in Einzelfällen untersucht. | Kein Spiel, sondern eine feste Routine mit Fokus-Ankern. |

**Säule 1: Blitzentscheid (Kern, neu bauen)**
- Echte Spielszene läuft, endet genau im Moment des Kontakts. So muss man auch
  auf dem Platz entscheiden: ohne Wiederholung. Das ist etwas anderes als das
  Standbild beim Abseits-Blitz, weil die Szene bis zum Entscheidungsmoment
  läuft.
- 3 Sekunden: Pfiff oder weiter. Danach Strafe (keine, Gelb, Rot) und
  Spielfortsetzung.
- Sofort die Auflösung mit Begründung, dann die Szene noch einmal ganz.
- Stufen wie beim Rundumblick (Kreisklasse bis WM-Finale): weniger Zeit,
  schwierigere Szenen, Szene endet früher (Vorhersagen statt Sehen).
- Inhalt: die vorhandenen Videofragen (Zeitung und eigene). Neu ist nur
  Start und Ende pro Szene, die es dafür schon gibt
  (`video_start_sekunden`, `video_end_sekunden`).

**Säule 2: Anpfiff-Check (Aktivierung, aus Rundumblick)**
- 3–4 Minuten, nach dem Lauf-Aufwärmen in der Kabine oder auf dem Weg zum Platz.
- Fester Ablauf: 1 Runde Rundumblick, 1 Runde Pfiff-Reflex (nur bei Foul
  tippen, sonst stillhalten), 5 Blitzentscheide.
- Ehrlich anschreiben: macht wach und scharf, ersetzt kein Training.

**Säule 3: Fokus-Anker (Routine fürs Hilfemenü, kein Spiel)**
- Feste Momente, an denen man bewusst neu ansetzt: Anpfiff, nach jedem Tor,
  nach der Pause, ab Minute 75, nach einem eigenen Fehler.
- Ein Satz für den Moment danach, angelehnt an Tobias Stieler (DFB-Journal
  4/2026): „Was ist jetzt wichtig?“ Der Fehler ist passiert, die nächste
  Entscheidung noch nicht.
- Später als Erinnerung auf der Uhr denkbar (leichtes Vibrieren in Minute 75).

**Punkte und Aufstieg** gelten für alle Säulen gemeinsam. Der Blitzentscheid
zählt am meisten, weil er am meisten bringt.

Quellen: [Meta-Analyse Videotraining 2025](https://pubmed.ncbi.nlm.nih.gov/40629454/),
[Blickverhalten Spitzen- vs. Amateur-Schiris](https://pmc.ncbi.nlm.nih.gov/articles/PMC5256438),
[Denkaufgaben im Aufwärmen](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11940224/),
[Pause nach dem Aufwärmen](https://pubmed.ncbi.nlm.nih.gov/35349981/),
[Aufmerksamkeit von Schiris unter Belastung](https://www.frontiersin.org/articles/10.3389/fpsyg.2019.02014/text),
[Übersicht Konzentration über das Spiel](https://www.frontiersin.org/articles/10.3389/fpsyg.2017.01479/full).

### Stand 20.12. (vierte Rückmeldung)

**Blitzentscheid:** gute Idee, aber passende Videos aus Schiri-Sicht sind
schwer zu sammeln. Bleibt vorerst Idee. **Anpfiff-Check:** offen.
**Fokus-Anker:** interessant, weiterverfolgen.

**Stellungsspiel jetzt mit DFB-Grundlage statt Schätzung.** Die
Schiri-Zeitungen stellen drei DFB-Lehrbriefe dazu vor:
Nr. 69 „Stellungsspiel von Schiedsrichter und Assistent“ (SRZ 6/2016),
„Der Schiedsrichter im Kreis und Bezirk – Laufwege und Stellungsspiel“
(SRZ 1/2019) und Nr. 116 „Stellungsspiel im laufenden Spiel“ (SRZ 4/2024).
Daraus lassen sich prüfbare Regeln für die Bewertung ableiten, ohne jede Szene
von Hand zu bauen:

| Regel aus den Lehrbriefen | Prüfung im Spiel |
|---|---|
| Seiteneinsicht: nicht direkt hinter dem Zweikampf laufen (Lehrbrief 116, Beispiel Notbremse) | Winkel zwischen Laufrichtung der Spieler und Blicklinie des Schiris, Abzug bei „von hinten“ |
| Nicht zu nah, nicht zu weit | Abstand zum Ball in einem Band, Abzug außerhalb |
| Mittelfeld zügig überbrücken, Raum vor dem Strafraum meiden, nicht in Pass- und Laufwegen | Abzug, wenn der Schiri auf einer Passlinie oder zentral vor dem Strafraum steht |
| Spiel zwischen Schiri und Assistent (mit Team) | Ball und Zweikampf liegen zwischen beiden |
| Ohne Assistenten: nie den Rücken zum Spiel, bei Abseits und Torlinie bis Richtung Grundlinie sprinten | eigene Szenen „allein“, Assistenten grau und fest |
| Bei Konflikten Diagonale verlassen und sofort hin | eigene Szenenart „Rudel“ |

Für Standards (Ecke, Freistoß, Strafstoß, Abstoß) hat der Lehrbrief
Skizzen. Die Lehrbriefe selbst bekommt man über die Lehrwarte; mit denen als
Vorlage wären auch die Standard-Positionen belegt.

Weitere Lehrbriefe, die zu Fokus und Kopf passen: Nr. 81 „Stressintelligenz als
Mittel zur Konfliktlösung“ (SRZ 5/2018), Nr. 97 „Strategie und Taktik – der
Schiedsrichter als Spielmanager“ mit „situativer Intelligenz“ (SRZ 2–3/2021),
Nr. 82 „Der Schiedsrichter als Leistungssportler“ (SRZ 6/2018).

**Abstrakter, aber untersuchter Test (Max' Idee mit bunten Lichtern):**
„Blickfeld“ nach dem Muster des Useful-Field-of-View-Tests. Mitte und Rand
blitzen gleichzeitig kurz auf, danach ein Störbild. Frage: Was war in der
Mitte, wo war der Rand-Reiz? Die Anzeigedauer sinkt, bis man an der Grenze
ist. Dieses Training ist bei älteren Erwachsenen gut untersucht
(Verarbeitungstempo, sicheres Autofahren), bei jungen Sportlern kaum.
Eigene kleine Studie im Verein möglich: Ausgangswert messen, vier Wochen
spielen, dazu vorher und nachher ein kurzer Video-Entscheidungstest. Mit wenigen
Schiris beweist das nichts, zeigt aber, ob sich überhaupt etwas tut.

**Prototypen (Stand 20.12., zum Testen mit Schiris):**
- Stellungsspiel: https://claude.ai/artifact/Fz4M7ZtQyGZv8UwJMG1ZKZ
  (acht Szenenarten: Aufbau, Angriff, Konter, Flügel, Rudel, Eckstoß, Freistoß,
  Strafstoß; je etwa ein Drittel ohne neutrale Assistenten; Torwart weit vor dem
  Tor als Sonderfall). Bewertung nach den Regeln in der Tabelle oben, jede mit
  Fundstelle und dem Hinweis, wo die genaue Meterzahl von uns stammt. Die gelbe
  Fläche wird aus den Regeln berechnet. 6000 erzeugte Szenen automatisch
  geprüft: in jeder gibt es eine Stelle mit voller Punktzahl, nichts außerhalb
  des Feldes, Assistentenhöhe immer regelgerecht.
- Blickfeld: https://claude.ai/artifact/Km7cZRjRdoChDksiHdh6zi
  (gelbe oder rote Karte in der Mitte, Ball am Rand, Störbild; Anzeigezeit
  passt sich an, 30 Durchgänge, Wert in Millisekunden mit Liga-Stufe; Verlauf
  auf dem Gerät, als Tabelle herunterladbar für die eigene Studie).
- Fundstellen aus den Zeitungen: `docs/srz-stellungsspiel.md`.

**Spaß-Spiel ohne Lernanspruch (Doodle-Jump-Idee):** weiterhin offen, noch
kein Entwurf, der Max überzeugt.

### Abgleich mit Max' erster Ideenliste (20.12.)

| Idee | Stand |
|---|---|
| Einfaches Handyspiel nur zum Spaß, damit die Seite öfter besucht wird | offen |
| Tägliches Rätsel wie Wordle, Higher-Lower | Tagesfrage abgelehnt; tägliches Spiel offen |
| Stellungsspiel-Karte | Prototyp, jetzt mit DFB-Regeln (siehe oben) |
| Quiz extern, nicht nur Löbtauer Kickers (später Vermarktung) | nicht angefangen |
| Kickbase für Amateurligen | verworfen, gibt es schon |
| Website einfacher, Hilfe auf jeder Seite | Konzept (Abschnitt 2), Gestaltung angeglichen |
| Daten aus Schiri-Uhr-Apps | Konzept (Abschnitt 3), jetzt mit Recherche |
| App: Antwort bei Fragen-Rückmeldung, Reiterleiste, Datenschutz, Verein-Status, Entscheiden wie Planung, gebündelt bestellen, Anwärter-Budget, gelaufene Fragen nach Fehlerquote | umgesetzt (19./20.12.); Geburtstage nur aus der Anzeige, Daten noch gespeichert |

---

## Schiri-Zeitungen auswerten (Plan)

- 84 Ausgaben von 2013 bis 2026 sind auf dfb.de frei verlinkt (2–12 MB je PDF).
- Plan: PDFs lokal laden, Text mit macOS-Bordmitteln auslesen, je Ausgabe
  Regelfragen und Tipps herausziehen.
- Fragen gegen die aktuellen Regeln 2025/26 prüfen (vieles von 2013 ist
  veraltet), in eigenen Worten formulieren, Quelle „dfb_schiri_zeitung“ mit
  Ausgabe, als Entwurf (`in_bearbeitung`) anlegen. Max gibt frei.
- Tipps und Tricks gebündelt in einem eigenen Dokument.
- Stand 20.12.: alle 82 Ausgaben gelesen. Max sortiert Fragen nicht automatisch
  ein, sondern legt sie selbst an (oder diktiert sie). Genutzt werden die
  Zeitungen für Hintergrund, z. B. die Lehrbriefe zum Stellungsspiel.

---

## 2. Website einfacher machen

### Befund

- 36 Seiten, das Hauptmenü hat sieben Punkte, der Obmann-Bereich neun.
- Eine Seitenhilfe gibt es schon („Hilfe zu dieser Seite“, Touren; siehe
  `docs/hilfe-konzept.md`), aber nicht auf jeder Seite gleich erreichbar.
- Viele Seiten zeigen alle Funktionen auf einmal. Für neue Schiris ist das zu viel.

### Regeln für den Umbau

1. **Jede Seite hat oben rechts dieselbe Pille „Hilfe“.** Sie öffnet immer
   dasselbe Fenster: zwei, drei Sätze „Wofür ist diese Seite?“, darunter
   „Kurze Tour“ und „Alle Hilfen“. Die Inhalte gibt es zum Teil schon in
   `src/ui/seitenhilfe.js`; es fehlen nur die Seiten, die noch keine haben.
2. **Grundfunktion zuerst.** Jede Seite zeigt oben genau das, was 80 % der
   Besuche wollen. Alles andere wandert in einen Bereich „Mehr“ (aufklappbar)
   oder auf eine Unterseite.
3. **Startseite als Wegweiser mit höchstens vier großen Kacheln:** Wochenquiz,
   Termine, Ausrüstung, Mehr. Absagen, Regeln, Spesen, Unterlagen und Ideen
   liegen unter „Mehr“.
4. **Gleiche Begriffe überall.** Zum Beispiel immer „Erneut laden“ statt vier
   Varianten (siehe Inventar, Abschnitt 2).

### Seiten nach Grundfunktion

| Seite | Oben sichtbar | Unter „Mehr“ |
| --- | --- | --- |
| Start | 4 Kacheln, nächster Termin, offenes Wochenquiz | Neuigkeiten, Einstieg-Checkliste |
| Termine | nächste Termine mit Zusage | Kalender-Abo, PDF, vergangene Termine |
| Ausrüstung | Bestand und „Anfragen“ | Budgetverlauf, alte Anfragen |
| Quiz-Übersicht | aktuelles Wochenquiz | Statistik, Sammlung, Duell, Übungen |
| Spesenrechner | Betrag ausrechnen | Klassenübersicht, Abrechnung erstellen |
| Einstellungen | Benachrichtigungen, Konto | Geräte, Einstieg, Daten |

### Vorgehen

1. Zuerst Startseite und Hauptmenü (größte Wirkung).
2. Danach die Hilfe-Pille auf allen Seiten aus Familie A und B.
3. Danach Seite für Seite „Mehr“-Bereiche, immer mit
   `werkzeuge/ui-pruefung/pruefen.py` und Bildschirmfoto.

---

## 3. Laufdaten von der Uhr (Spiele, Kilometer)

### Ziel

Schiris sollen gepfiffene Spiele und Laufstrecken sehen und mit dem Verein
teilen können, ohne dass eine eigene Schiri-Uhr-App gebaut werden muss.

### Wege

| Weg | Wie | Aufwand | Datenschutz |
| --- | --- | --- | --- |
| **1 Kurzbefehl (Apple Kurzbefehle)** | Ein geteilter Kurzbefehl liest aus Apple Health die Trainings der letzten Woche (Art, Datum, Dauer, Strecke) und schickt nur Summen an die Website (mit PIN). | niedrig | gut: die Person sieht vorher, was gesendet wird; nur Summen |
| **2 Datei hochladen** | Export aus der Uhr-App oder aus Health als Datei, Upload auf der Website, Auswertung im Browser, nur Summen gehen an den Server. | mittel | gut, aber umständlich |
| **3 Eigene iOS-App mit HealthKit** | App liest Trainings direkt. | hoch (App-Prüfung, Datenschutzangaben) | heikel, Gesundheitsdaten |
| **4 Schnittstellen der Schiri-Uhr-Apps** | Direkter Abruf bei den Anbietern. | unklar | abhängig vom Anbieter |

Recherche (20.12.):
- **„Wie steht's, Brudi?“** (DFB-Kooperation): erfasst Distanz, Tempo und Puls je
  Spielminute; die Laufauswertung läuft über Strava. Eine Exportdatei ist nicht
  beschrieben. Ob die Spiele als Training in Apple Health landen, steht nirgends.
- **REFSIX, SFRef, RefereeWatch, SocRef**: speichern das Spiel laut App Store
  als Training in Apple Health (SocRef zusätzlich als JSON-Export).
- **Strava** wäre ein fünfter Weg („Mit Strava verbinden“). Stravas
  Bedingungen für fremde Apps sind seit 2024 streng (Daten nur der Person selbst
  zeigen); eine Vereinssumme vorher prüfen.
- Folgerung: Weg 1 (Kurzbefehl über Apple Health) deckt die meisten Apps ab.
  Mit einer Uhr und Brudi einmal testen, ob das Spiel in Health erscheint.
- Max nutzt meist **SFRef**. SFRef liest laut Datenschutzerklärung Strecke und
  Energie über HealthKit während des Spiels; damit sollte das Spiel als Training
  in Apple Health stehen und Weg 1 funktionieren. Einmal mit einem echten Spiel
  prüfen.

### Empfehlung

**Weg 1 als kleiner Versuch.** Nur freiwillig, nur Summen je Woche (Anzahl
Einheiten, Kilometer, Minuten), keine Herzfrequenz und keine Ortsdaten. Auf der
Website eine Karte „Deine Saison“ und für den Obmann nur die Vereinssumme,
keine Einzelwerte. Vorher mit einer Uhr testen, ob die Spiele in Health
ankommen.

Rechtlich: Laufstrecke und Trainingsdauer sind keine Gesundheitsdaten im engen
Sinn, solange keine Herzfrequenz oder Ähnliches übertragen wird. Trotzdem gehört
es in die Datenschutzerklärung, mit Einwilligung und Löschknopf.

---

## Offen: Stand 20.12.2026 abends (hier weitermachen)

### Testseite gebaut (21.12.2026)

`testphase.html` (nicht im Menü, `noindex`, nur mit Schiri-Anmeldung) enthält Stellungsspiel und Blickfeld.

- **Stellungsspiel:** Unter jeder geprüften Szene stehen „Passt / Passt nicht“ und ein freiwilliger Satz. Gespeichert werden Szenennummer, Art, Regelstand (`REGELSTAND` in `src/website/stellungsspiel-logik.js`), die angeklickte Position und die Punkte. Ändert sich eine Regel, wird `REGELSTAND` hochgezählt.
- **Blickfeld:** Jeder fertige Durchlauf (Teil, Wert in ms, Treffer) wird pro Person gespeichert. Die Seite zeigt den eigenen Verlauf, ab sechs Durchläufen pro Teil auch „erste drei gegen letzte drei“.
- **Datenbank:** Migration `20261221151332_testphase_trainingsspiele` (live). Die Tabellen liegen in `private`, Zugriff gibt es nur über Funktionen mit PIN. Die Auswertung läuft über `obmann_stellung_rueckmeldungen(passwort)` und `obmann_blickfeld_ergebnisse(passwort)`. Im Obmann-Bereich (obmann.html, Reiter „Testphase“) zeigt `src/admin/testphase-auswertung.js` beides an, mit CSV-Download.
- **Datenschutz:** Abschnitt 12c ergänzt (21.12.).
- **Studienstand auf der Seite:** `src/website/blickfeld-studie.js` rechnet aus den gespeicherten Durchläufen, wo jemand steht (Ausgangswert 3 Tage, Training 28 Tage mit 3× Teil 3 pro Woche, Abschluss 3 Tage), und zeigt es über dem Test an.
- **Probelauf Datenbank (21.12.):** Speichern, Verlauf und Ablehnung ungültiger Urteile in einer zurückgerollten Transaktion geprüft; die Tabellen sind leer.

#### Entwurf Abschlussumfrage Blickfeld (noch nicht gebaut)

Die vorhandene Umfrage (`kickers_umfrage`) ist ein festes, einmaliges Stimmungsbild und taugt dafür nicht direkt. Gebraucht wird sie erst etwa fünf Wochen nach dem Start.

1. Wie oft hast du im Training mitgemacht? (fast immer / meistens / selten)
2. Hast du in Spielen das Gefühl gehabt, mehr am Rand mitzubekommen? (deutlich mehr / etwas mehr / kein Unterschied / weniger)
3. Gab es eine konkrete Szene, in der dir das aufgefallen ist? (freiwilliger Satz)
4. Wie anstrengend war der Test? (angenehm / geht / nervig)
5. Würdest du das als Aufwärmen vor Spielen nutzen? (ja / vielleicht / nein)
6. Was sollte anders sein? (freiwilliger Satz)

Offene Entscheidung: Wird die Umfrage mit dem Namen gespeichert, lässt sich das Gefühl neben die gemessenen Werte legen (aussagekräftiger). Anonym antworten die Leute ehrlicher. Bei rund zehn Teilnehmenden ist anonym kaum wirklich anonym.
- **Noch offen:** Den Link verteilen, Rückmeldungen auswerten und die Regeln nachschärfen.

Max' letzte Rückmeldung: Stand so lassen, später weiterbauen und eine
Testphase mit Schiris (und Familie) machen.

### Stellungsspiel
- **Rückmeldung:** Die gelben Bereiche sind viel zu groß (Szene 3: man konnte
  fast beim Torwart stehen und bekam trotzdem viele Punkte). Unrealistisch.
- **Ursache:** Die Regeln sagen nur, was man vermeiden soll (nicht dahinter,
  nicht in Passwegen, nicht vor dem Tor). Was übrig bleibt, ist oft ein Viertel
  des Feldes. Es fehlt eine positive Vorgabe, wo man *sein* soll.
- **Umgebaut am 20.12. abends** (Artefakt aktualisiert):
  - Neue Regeln im laufenden Spiel: „Nahe der Diagonale“ (flexibel: 9 m plus
    die Hälfte des Abstands vom Ball zur Diagonale, gilt bei Ball zwischen
    x = 20 und 85 m), „Nicht hinter der Abwehr“ (höchstens 2 m tiefer als der
    vorletzte Verteidiger), Ballabstand enger (10–18 m), „seitlich hinter dem
    Ball“ enger (30–105°; ohne Assistenten im letzten Drittel bis 135°, weil
    dort die Abseitslinie vorgeht).
  - Bewertung: gewichteter Schnitt mal (0,5 + 0,5 × schwächste Regel). Eine
    klar verfehlte Regel lässt sich nicht mehr ausgleichen.
  - „Ball auf meiner Seite“ richtet sich jetzt nach der Diagonale.
  - Diagonale wird nach dem Prüfen gestrichelt eingezeichnet; jede Zahl steht
    ausdrücklich unter der Regel („Die Zahl (…) haben wir festgelegt“).
  - Test mit 6000 Szenen: keine Fehler, jede Szene hat eine Stelle mit
    mindestens 85 Punkten. Gute Fläche im laufenden Spiel jetzt im Median
    1–3 % des Feldes (vorher 12–15 %). In Torwartnähe gibt es im Median nur
    noch etwa 30 Punkte (Ausnahme: Flügel, da ist der Ball selbst am Tor).
- **Dritte Rückmeldung (20.12. spät), umgesetzt am 21.12.** (Artefakt
  aktualisiert). Szenen von Max: 400699 (Flügel: Zone lag im Strafraum an der
  Grundlinie, mitten in der Flanke), 400712 und 400738 (zu weit hinter dem
  Ball, zu nah an der Seitenlinie), 400725 (Ecke: vom Strafraumeck verdeckt,
  weiter einrücken). Grundsätze von Max: alle Blickwinkel ohne Verdeckung
  abdecken; der Assistent steht fest, der Schiri ergänzt einen anderen
  Blickwinkel; nah dran, aber nicht mitten drin; in Spielrichtung
  orientieren, Laufwege realistisch; DFB-Hilfe mit drei Längszonen (Zone 2
  meistens, Zone 1 an der Seitenlinie nur kritisch, Zone 3 Mitte eher meiden;
  Fundstelle noch suchen, im frei zugänglichen DFB-Material nicht gefunden).
  Neue oder geänderte Regeln im laufenden Spiel:
  - „Freie Sicht auf Ball und Zweikampf“: kein Spieler auf der Sichtlinie zu
    Ball und den zwei Spielern am Ball (wer selbst im Pulk steht, zählt nicht).
  - „Anderer Blickwinkel als der Assistent“ (mindestens 60 Grad Unterschied
    zum Blick des aktiven Assistenten auf den Ball); ersetzt „Spiel zwischen
    dir und Assistent“.
  - „Mit dem Spiel“: höchstens 6 m hinter dem Ball in Spielrichtung, bei
    schnellem Spiel mehr (6 + halbe Meter über 8 m Ballweg).
  - „Seitlich zum Ball“ und „Mit dem Spiel“ gelten nicht mehr, wenn der Ball
    an der Grundlinie ist (x > 90): Dann kommt die Flanke, und es zählt die
    Position am Strafraum.
  - „Nicht in den Strafraum“ im laufenden Spiel.
  - Längszonen: Zone 1 (äußere 9 m) kostet viel, außer der Ball ist nah an
    derselben Seitenlinie (kritisch); Zone 3 (7 m um die Mittelachse) kostet
    Punkte, kippt die Wertung aber nicht.
  - Ohne Assistenten: Ist der Ball an der Grundlinie, entfällt „Abseits
    selbst sehen“.
  - Ecke: Ziel ist ein Punkt etwa 7 m vom Strafraumeck zur Mitte hin.
  Test mit 6000 Szenen: Max' vier Szenen passen. In etwa 1,7 % der Szenen
  erreicht keine Stelle 85 Punkte, weil sich zwei Grundsätze widersprechen
  (Bestwert dort im Median etwa 80). Die Seite sagt das in genau diesen
  Szenen offen und fragt, wo man selbst stehen würde: gute Fälle für die
  Testphase.
- **Blickfeld (Rückmeldung 20.12. spät):** gefällt, könnte wirklich gebaut
  werden. Offen: wie oft es genutzt wird und ob es hilft. Idee: Studie mit
  Umfrage unter den Schiris (lief es besser?) und Verlauf über die Zeit; bei
  Bedarf schwerer machen.
- **Ideen für später:**
  1. Grundlinie der Diagonale als Pflicht (erledigt, siehe oben): Abstand zur flexiblen Diagonale
     (Strafraumeck zu Strafraumeck) mit kleiner Toleranz, dazu der Ball-Abstand
     enger (etwa 10–18 m) und „schräg hinter dem Ball, Seite weg vom Assistenten“.
  2. Erfahrungsschatz: erfahrene Schiris oder Lehrwarte setzen in 20–30
     Szenen ihre Position; daraus Zonen mitteln statt sie zu rechnen. Passt zur
     Idee mit den grauen Punkten der anderen Antworten.
  3. Lehrbriefe 69, 109 und 116 über den Lehrwart besorgen (Skizzen).
- Prototyp und Fundstellen: siehe Abschnitt „Stand 20.12. (vierte
  Rückmeldung)“ und `docs/srz-stellungsspiel.md`.

### Blickfeld
- **Rückmeldung:** Unklar, was „ohne“ und „mit Ablenkern“ bedeutet; fühlt sich
  zu einfach an; Nutzen unklar.
- **Umgebaut am 20.12. abends** (Artefakt aktualisiert), nach dem Aufbau des
  echten UFOV-Tests in drei Teilen: Teil 1 nur Mitte (Gelb oder Gelb-Rot),
  Teil 2 Mitte und Rand (Ball in 8 Richtungen, nah oder weit außen), Teil 3
  mit vielen weißen Störscheiben, die dem Ball ähneln. Je Teil ein Satz
  Erklärung und „Beispiel in Zeitlupe“. Start bei 250 ms, 24 Durchgänge.
  Kasten „Wozu?“ mit dem, was belegt ist und was nicht. Verlauf je Teil,
  Vergleich erste drei gegen letzte drei Durchläufe, Studienablauf mit
  Vergleichsgruppe.
- Noch offen: Ob es sich jetzt schwer genug anfühlt, und ob ein Wert über
  mehrere Tage stabil genug ist (Simulation: etwa ±15 % Streuung).

### Weitere offene Ideen
- **Rundumblick:** gefällt, Trainingseffekt fraglich; Kandidat für Aktivierung
  vor dem Spiel (3–4 Minuten, direkt vor dem Rausgehen).
- **Fokus-Anker:** Routine fürs Hilfemenü (Anpfiff, nach Toren, nach der Pause,
  ab Minute 75, nach eigenem Fehler; „Was ist jetzt wichtig?“). Noch nicht gebaut.
- **Blitzentscheid:** gute Idee, scheitert an Videos aus Schiri-Sicht. Ruht.
- **Anpfiff-Check:** offen.
- **Spaß-Spiel (Doodle-Jump-Art) und tägliches Spiel:** noch keine Idee, die überzeugt.
- **Quiz extern (nicht nur Löbtauer Kickers):** nicht angefangen.
- **Website einfacher:** Konzept in Abschnitt 2, Startseite mit vier Kacheln noch offen.
- **Uhrdaten:** Kurzbefehl über Apple Health mit SFRef an einem echten Spiel testen.
- **Geburtstage:** nur aus der Anzeige genommen, in der Datenbank noch
  gespeichert (für Geburtstags-Joker und Geburtstagsmail). Löschen erst nach
  Max' Entscheidung.
- **Schiri-Zeitungen:** Fragen legt Max selbst an (oder diktiert); keine
  automatische Übernahme.
- **Integration der Prototypen in die Website:** erst nach der Testphase.

## Entscheidungen für Max

1. **Spiel:** Welche Prototypen in die Testphase (Stellungsspiel nach Umbau
   der Zonen, Rundumblick, Blickfeld)?
2. **Startseite:** Auf vier Kacheln reduzieren (Wochenquiz, Termine,
   Ausrüstung, Mehr)?
3. **Uhrdaten:** Kurzbefehl-Versuch mit einer Uhr testen, bevor etwas gebaut wird?
