# Gestaltung der Vereinsseite – Regeln für Menschen und KI

Stand 16.12.2026. Gilt für Claude, Codex und jede weitere Hilfe am Code.
Ausführliche Begründung, Quellen und Prüfvorgehen stehen im kanonischen
UI-Skill im Vault (`03 Resources/Skills/max-ui-design.md`). Diese Datei ist
die kurze, codenahe Fassung.

## Richtung

- **Produkt:** Arbeits- und Lernseite der Schiedsrichter des FV Löbtauer Kickers.
  Nutzer kommen mit einer Aufgabe (Quiz machen, absagen, Termin zusagen,
  Ausrüstung anfragen), nicht zum Stöbern.
- **Charakter:** sportlich, verlässlich, vereinsnah. Kein Start-up-Look.
- **Welt:** Rasen, Linien, Karten, Pfeife. Vereinsgrün und Anthrazit tragen die
  Marke. Gelb und Rot gehören den Karten und Rückmeldungen.
- **Starke Momente:** der Aufmacher der Startseite und der Wochenquiz-Einstieg.
  Alles andere bleibt ruhig.
- **Signatur:** das Vereinswappen und echte Spielszenen, keine austauschbaren
  Illustrationen.

## Entscheidungen von Max (16.12.2026)

- **Blau** ist die Farbe des Wochenquiz, der wichtigsten Aktion der Seite. **Anthrazit** ist überall sonst die Hauptaktion.
- **Quiz, Hausregeltest und Entscheiden** bekommen bewusst je ein eigenes Gesicht, damit man sofort sieht, in welchem Modus man ist.
- **Umfrage, Freigabe-Seite (Vorstandslink) und Obmann-Webzugang** bekommen ebenfalls je ein eigenes Gesicht (Entscheidung 16.12.2026). Auch eigene Gesichter nutzen die Tokens aus `stil/basis.css`, und Blau bleibt dem Wochenquiz vorbehalten.
- **Trainingsspiele (testphase.html: Stellungsspiel, Blickfeld)** bekommen ein eigenes Gesicht (21.12.2026): dunkle Spielfläche, helle Karten zum Lesen und Bewerten, Handy zuerst. Die Spiele sind eigenständige Bausteine (`src/website/stellungsspiel-ansicht.js`, `src/website/blickfeld.js`, `stil/testphase.css`), die nur Tokens und Rückrufe brauchen, damit sie später auch außerhalb der Vereinsseite laufen können. Im Stellungsspiel (22.12.2026): Angreifer gelb, Abwehr hellblau (`--trikot-hellblau`); im Standbild vor dem Abspielen leuchtet ein oranger Ring (`--ball-markierung`) um den Ball, danach nicht mehr, Schiri und Assistenten schwarz wie auf dem Platz; Rot nur für die Fahne. Über dem Feld steht, worum es in der Szene geht, keine Bedienhinweise; der Abspielknopf liegt unter dem Feld, nie darauf. Deckungsschatten erscheinen in der Auflösung als dunkle Keile. Abspielen und Stellen laufen im Vollbild (Szenenbeschreibung über dem Feld, Knöpfe unten fest, Schließen mit dem X), damit Wischen zum Scrollen nicht den Schiri verschiebt; die Auflösung steht danach auf der normalen Seite. Assistenten zieht man auch über die gestrichelte freie Hälfte ihrer Seitenlinie. Steht ein Assistent an der Torlinie, erscheint unter dem Feld der Knopf „… Fahne an die Strafraumlinie“ (Strafstoß). Im Rudel markieren ein Ring und das Schild „Foul“ den Foulort; Hinweise, die nicht gewertet werden, tragen in der Auflösung die Marke „Hinweis“. Das Blickfeld läuft ebenso im Vollbild: quadratische Fläche so groß wie möglich, Kartenknöpfe behalten ihren Platz (nur unsichtbar), damit die Fläche zwischen den Schritten nicht springt; X oder Escape öffnet die Pause (Weiter, Später weitermachen, Runde abbrechen; Neu starten nur in den ersten zwei Durchgängen), beim App-Wechsel pausiert der Test von selbst; eine unterbrochene Runde setzt man auf der Seite mit „Teil … fortsetzen“ fort. Vor dem ersten Bild läuft ein großer Countdown 3-2-1 mit einem Satz, was gleich passiert; im Ruhebild zeigt die Fläche blass, was aufblitzt („Welche Karte?“, „Wo, nah oder weit?“). Die Studienkarte zeigt den Ablauf als Zeitstrahl (3 Tage, 4 Wochen als längster Balken, 3 Tage; grün geschafft, dunkel jetzt) und darunter die Teile von heute als Kacheln mit Haken, die klickbar bleiben.
- **Beobachten (beobachten.html)** bekommt ein eigenes Gesicht (21.12.2026): live ein Vollbild-Werkzeug ohne Website-Kopf, hell mit hohem Kontrast als Standard, dunkel als Wahl für Flutlicht. Feste Plätze, große Flächen, Bewertung Stark/Lernpunkt/Unklar ohne Rot und Gelb (die gehören den Karten). Bausteine in `src/beobachten/`, Stil in `stil/beobachten.css`.
- **Gliederung (21.12.2026):** fünf Reiter nach Aufgaben, keine zweite Menüebene. **Termine** · **Spieltag** (Spiel absagen, Regeln, Spesen, Spielbericht, rote Karte, DFBnet, Unterlagen) · **Training** (Regelwissen, Auf dem Platz, Mein Fortschritt) · **Mitreden** (Umfragen, Treff-Themen, Quizfragen, Website-Feedback) · **Hilfe** (Nachschlagelexikon; dort auch „Anliegen an den Obmann“ = `mitreden.html#anliegen`). „Zum Quiz“ führt direkt zu den Fragen dieser Woche. Unterseiten gliedern die Übersichtsseiten selbst. Die Zuordnung steht einmal in `GRUPPEN` (`src/ui/kopf-navigation.js`) und im Baum (`src/ui/wegweiser.js`); alte Adressen `modus.html` und `melden.html` leitet `vercel.json` weiter.
- **Alle anderen Seiten** (Start, Termine, Spieltag, Spiel absagen, Hilfe, Unterlagen, Regeln, Spesen, persönlicher Bereich, Formulare, Rechtstexte) sehen gleich aus: gleiche Kopfzeile, gleiche Knöpfe, Felder, Listenzeilen, Abstände.
- Vereinheitlicht wird die **ganze** Seite, jedes Untermenü und jede Zeile, nicht nur die Startseite.

## Tokens statt fester Werte

Alle Tokens stehen in `stil/basis.css` unter `:root`.

| Zweck | Token | Regel |
| --- | --- | --- |
| Abstände | `--abstand-1` … `--abstand-16` (4-px-Raster) | Innerhalb einer Gruppe kleiner als zwischen Gruppen. Keine Einzelwerte wie 13px oder 7px. |
| Ecken | `--radius-marke` 6, `--radius-steuer` 10, `--radius-karte` 14, `--radius-flaeche` 18, `--radius-pille` | Verschachtelt: innen = außen minus Innenabstand, nie unter 4px. |
| Schriftstärke | `--gewicht-text` 400, `--gewicht-betont` 500, `--gewicht-stark` 600, `--gewicht-titel` 700, `--gewicht-aufmacher` 800 | Keine Zwischenwerte (650, 750 …). 800 nur im Aufmacher. |
| Farben | `--text`, `--text-leise`, `--flaeche`, `--flaeche-ruhig`, `--linie`, `--marke*`, `--green*`, `--red*`, `--karte-gelb*`, `--blau*` | Neue Farben nur als Token. Grün/Rot = Rückmeldung, Gelb/Rot = Karten, Blau = Wochenquiz. Bedeutung nie nur über Farbe. |
| Bewegung | `--bewegung`, `--dauer-kurz` 150 ms, `--dauer-mittel` 200 ms | Nur Farbe, Hintergrund, Rand, Deckkraft, Transform animieren. |

## Dunkelmodus (seit 22.12.2026)

Max' Entscheidung: Die Seite bekommt ein echtes dunkles Design, das der
Einstellung des Geräts folgt. Vorher hat Chrome auf Android die Seite selbst
abgedunkelt (schwarzer Knopf auf dunklem Grund).

- Die dunklen Werte stehen in `stil/basis.css` (und für das Quiz in
  `style.css`) im Block `@media screen and (prefers-color-scheme: dark)`.
  Gedruckt wird immer hell.
- Jede HTML-Seite trägt `<meta name="color-scheme" content="light dark">`.
- `--marke*` sind **Flächen** (Knöpfe, Aufmacher) mit weißer Schrift. Als
  Schriftfarbe nimmt man `--text-marke*`, nie `color: var(--marke)`.
- Weiß auf dunklen Flächen ist `--weiss`, nicht `--flaeche` oder `--card`
  (die werden im Dunkeln dunkel). Dunkle Figuren in Spielgrafiken: `--schwarz`.
- Schrift auf Tönungen: `--text-rot`, `--text-gelb`, `--text-gruen`,
  `--text-blau`, `--text-lila`; Ränder dazu `--rand-*`, Feldumrisse
  `--rand-steuer`.
- Seiten mit eigenem Gesicht (Hausregeltest, Umfrage, Szenencheck, Freigabe)
  haben eigene Farb-Tokens am Seitenanfang und einen eigenen Dunkelblock am
  Ende ihrer Stildatei. Sie bleiben in ihrer Farbwelt.
- `tests/farbschema.test.js` prüft die Regeln, die UI-Prüfung läuft hell und
  dunkel (`--farbschema hell,dunkel`).

`tests/gestaltung-drift.test.js` misst die festen Werte und lässt sie nur
sinken. Wer Werte auf Tokens umstellt, senkt dort im selben Commit die
Obergrenze.

## Bedienung

- Pro Bildschirm **eine** erkennbare Hauptaktion, höchstens eine Nebenaktion
  daneben. Zwei gleich laute Knöpfe nebeneinander gibt es nicht.
- Links navigieren, Knöpfe lösen etwas aus. Kein `div` mit Klickhandler.
- Absenden-Knöpfe bleiben anklickbar und zeigen beim Klick, was fehlt (rote
  Markierung am Feld, Fokus aufs erste fehlende Feld). Kein stummer grauer Knopf.
- Speichern zeigt „Speichert …“ und danach „Gespeichert“ nur bei echter
  Bestätigung. Bei Fehlern bleiben Eingaben erhalten.
- Hinweise, die man beim Tippen braucht, stehen als Text unter dem Label, nicht
  nur im Platzhalter (der verschwindet beim Tippen).
- Folgenreiche Aktionen (löschen, freigeben, ablehnen) sagen vorher, was passiert.
- Klick- und Tippflächen mindestens 24px, auf dem Handy etwa 44px.
- Eingabefelder auf dem Handy mit mindestens 16px Schrift (sonst zoomt iOS).

## Texte

- Wörter statt bloßer Icons. Allein stehen dürfen nur gelernte Symbole (Plus,
  Suche, Schließen, Zahnrad), mit `aria-label`.
- Kurze Verben auf Knöpfen: „Antwort speichern“, nicht „Weiter“ oder „Absenden“.
- Keine Ausrufezeichen, keine Begrüßungsüberschriften, keine Werbesätze,
  keine Versprechen, die niemand geprüft hat.
- Keine erklärenden hellgrauen Kleinsttexte unter jedem Knopf. Längere
  Erklärungen hinter einen klar benannten Aufklapper (nicht das schwarze
  Standarddreieck von `details`).
- Zahlen in Tabellen und Vergleichen mit `font-variant-numeric: tabular-nums`.
  Datum und Geld deutsch formatiert (`Intl`).

## Was wir nicht (mehr) bauen

Aus Unslop, Anthropic frontend-design, Impeccable und den Vercel Web Interface
Guidelines übernommen und auf diese Seite angepasst:

- Großbuchstaben-Dachzeilen mit Sperrung über Überschriften („SCHIEDSRICHTER · …“).
- Bunte Icon-Kacheln in vier verschiedenen Farben nebeneinander.
- Verlaufstext, Leuchtschatten, farbige Schatten, Glas-Effekte, Neonränder.
- Karten in Karten. Ein Rand in Akzentfarbe nur an einer Seite als Deko.
- Endlos pulsierende Punkte, Hüpf-Animationen, `transition: all`, Skalieren beim Überfahren von Karten.
- Emoji als Symbole. Abzeichen wie „Neu“ oder „Beta“ ohne Funktion.
- Mittelpunkt-Ketten in Platzhaltern („Wortlaut · mindestens 10 Zeichen“).
- Jede Seite mit Bild-Kopf. Ein Bild braucht einen Grund.

## Prüfen vor dem Commit

1. `npm run check` (enthält den Drift-Test).
2. `python3 werkzeuge/ui-pruefung/pruefen.py --seiten <seite>.html` für
   Tastatur, Kontrast, Überlauf und Bildschirmfotos bei 390 und 1280 px,
   hell und dunkel.
3. Optional auf dem Mac: `npx impeccable detect <seite>.html` als zweite
   Meinung zu generischen Mustern. Nur als Hinweisliste, nicht als Pflicht.
4. Bildschirmfoto ansehen. Nie „sieht gut aus“ nur aus dem Code behaupten.
