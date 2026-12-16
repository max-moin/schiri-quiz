# Inventar der Oberfläche (Ist-Stand 16.12.2026)

Schritt 1 aus der Übergabe vom 16.12. Grundlage für das Vereinheitlichen
(`docs/gestaltung.md`). Nur Befund, noch keine Änderung.

**Bildschirmfotos:** `werkzeuge/ui-pruefung/ergebnis/inventar-ist-2026-12-16/`
(216 Bilder: 36 Seiten × 390/1440 px × abgemeldet/angemeldet/freigeschaltet,
gemockte Daten). Übersichtsbögen im Unterordner `boegen/`.
Automatische Prüfung: 3 Befunde (Fußlinks auf `szenencheck.html` unter 24 px).

## 1. Seitenfamilien

| Familie | Seiten | Gesicht |
| --- | --- | --- |
| **A Vereinsseiten** | index, termine, vorlagen, regeluebersicht, spesenrechner, informationen, melden, frage-vorschlagen, hilfe, installieren, schiri-werden, modus | einheitlich |
| **B Persönlicher Bereich** | einstellungen, meine-daten, meine-anliegen, meine-statistik, sammlung, mitteilungen, ausruestung | einheitlich |
| **C DFBnet-Hilfe** | dfbnet, rote-karte, spielbericht, spielersperren, sperrtermine, schiri-beobachtung | einheitlich (Inhalt darf Schritte/Phasen behalten) |
| **D Rechtstexte** | datenschutz, impressum, nutzungsbedingungen | einheitlich, hängen noch an der alten `style.css` |
| **E Eigene Gesichter (Max, 16.12.)** | quiz + duell (blau), hausregeltest, entscheiden + szenencheck, umfragen (Stimmungsbild), freigabe (Vorstandslink), obmann (Webzugang Obmann) | eigen, aber Tokens; Blau nur im Quiz |

Unteransichten, die mit umgestellt werden müssen:
- Hauptmenü (7 Punkte: Termine, Absagen, Regeln, Spesen, Unterlagen, Ideen, Hilfe) mit Zustand „In Prüfung“, Kontomenü, „Dein Einstieg“-Checkliste (einstellungen, mitteilungen).
- Quiz-Reiter Quiz / Quiz-Statistik / Sammlung (modus, meine-statistik, sammlung).
- DFBnet-Seiten: Umschalter Kurzüberblick / Mit Erklärungen, Phasen-Reiter (rote-karte), Erklärung-Aufklapper.
- Spesenrechner: Übersicht / Abrechnung erstellen, 11 Klassen-Aufklapper.
- Regelübersicht: 3-Schritt-Auswahl, „Wo das herkommt“.
- Obmann: 9 Bereiche (website, termine, vorlagen, regeln, spesen, unterlagen, hausregeltest, freigabe, sichtbarkeit).
- Dialoge: Anmeldung, Seitenhilfe/Tour, Termin, Melden, Verlassen, Video, Joker, Abzeichen, Rücknahme (14 eigene Dialog-Klassenfamilien).

## 2. Bausteine und ihre Varianten

| Baustein | Varianten heute | Auffällig |
| --- | --- | --- |
| **Kopf** | 7: Standardkopf (Wappen, Quiz, Konto, Menü + Seitenname darunter) · dunkler Balken mit Fußball-Emoji (Rechtstexte, Quiz) · blauer Verlauf (Duell) · Obmann („Zur Vereinsseite“) · Freigabe (Wappen + Text) · Umfrage (dunkelblaues Band, unterstrichener Link) · eigene Köpfe Hausregeltest/Szenencheck | Seitenname-Zeile unter dem Kopf wiederholt die H1 |
| **Zurück + Hilfe** | Pille „‹ Start“ + Pille „? Hilfe“ (Standard) · gleiche Pille, aber anders gesetzt (Rechtstexte) · eckig „← Quizübersicht“ (Szenencheck) · grauer Text „Zurück zur Auswahl“ (Entscheiden leer) · Zurück im Kopf (Duell, Quiz) | Startseite hat „Hilfe“ allein rechts |
| **Seitentitel** | H1 + grauer Untertitel · grüne Großbuchstaben-Dachzeile (informationen, mitteilungen, obmann, DFBnet-Seiten, schiri-werden, „Noch in Prüfung“) · H1 + Illustration rechts (DFBnet) · Vorzeile normal klein (installieren) · H1 + zweite Überschrift (vorlagen) | Dachzeilen stehen auf der Verbotsliste; 43 `uppercase` im CSS |
| **Hauptknopf** | anthrazit Pille · anthrazit eckig · **blau außerhalb des Quiz** (Einstieg-Checkliste „Öffnen“/„Tour starten“, Hilfe „Einführungstour“) · dunkelblau (Umfrage) · weiße Pille mit Schatten („Zur Startseite“, „Ausrüstung anfragen“) | Blau-Regel verletzt |
| **Nebenknopf** | Umriss eckig („Neuer Vorschlag“, „Erklärung anzeigen“) · grüner Umriss (Szenencheck) · Umriss-Pille (Reiter) · fast Browser-Standard („Erneut laden“ auf meine-daten) | gleiche Aktion heißt „Erneut versuchen / laden / prüfen / Status neu laden“ |
| **Felder** | grau gefüllt (frage-vorschlagen, duell) · weiß mit Rand (obmann, hilfe) · kleines natives Select (Saison, meine-daten) · Radio als Pille | Platzhalter mit Mittelpunkt-Kette („Für Listen · 3–6 Wörter“) |
| **Listenzeile** | Einstellungszeile (Symbol, Titel, Unterzeile, ›) – gutes Vorbild · gleiche Zeile kleiner (meine-daten) · „Für dich“ mit grünem Rand links · Unterlagen mit blauem Rand links · Absagen-Infokarten mit dunklem Rand links · Ideen-Karten ohne › | einseitige Akzentränder stehen auf der Verbotsliste |
| **Karte** | weiß ohne Rand · weiß mit Rand · schwarz gerahmt (Duell) · graublauer Behälter mit Karten drin (DFBnet, sperrtermine, spielersperren) · rosa Fläche mit Karten drin (rote-karte) · gelbe Fläche (spielersperren) | Karten in Karten |
| **Status/Marke** | grau „Noch gesperrt“ · blau „Neue Antwort“/„Neu“ · grün „Erledigt“ · blaue Großbuchstaben „STADTVERBAND“ · grüner Punkt „Vereinsintern“ · „KI-generiert“ · „In Prüfung“ im Menü · Ebene-Marken im Spesenrechner | > 80 Status-Klassen |
| **Aufklapper** | natives schwarzes Dreieck (installieren „Weitere Anleitungen“, mitteilungen „Hilfe zur Einrichtung“) · Zeile mit + (ausruestung, regeln) · „i“-Pille (informationen) · Chevron-Kopf (Spesen-Klassen, Einstieg) | Dreieck hat Max ausdrücklich verboten |
| **Leer-Zustand** | gestaltete Box mit Symbolen und Aktion (ausruestung – Vorbild) · grauer Satz („Du hast noch nichts angefragt“, „Zurzeit steht kein Termin an“) · Karte mit Satz (Quiz) · H1 als Leermeldung (entscheiden) | |
| **Fehler-Zustand** | Karte mit Satz + Knopf · **rohe Technikmeldung** („Cannot read properties of undefined (reading 'fragen')“ Hausregeltest, „Failed to fetch“ Szenencheck, „Ungültiger Punktestand.“) | Ausgelöst durch unvollständige Testdaten, zeigt aber: Fehlertexte gehen ungefiltert an Nutzer |
| **Fußzeile** | Standard (Links in zwei Reihen + Vereinszeile) · zentriert mit Punkten (Quiz, Duell) · unterstrichen (Freigabe, Hausregeltest, Szenencheck, Umfrage) | |
| **Inhaltsbreite Desktop** | ca. 4 verschiedene Breiten (ausruestung schmal, dfbnet breit, frage-vorschlagen zweispaltig, Rechtstexte Karte) | |

Weitere Einzelbefunde aus den Fotos:
- Emoji als Symbole: Fußball im Kopf (Rechtstexte, Quiz), Schlüssel und gekreuzte Schwerter (Duell).
- Startseite zeigt im Test noch das Ball-Motiv im Aufmacher (live: Eckfahne laut Max prüfen).
- Regelübersicht: Silbentrennung bricht „Wettkampfausschreibunge‑n“ in der Hinweiskarte; Kleinsttext-Absätze unter der Auswahl.
- Spesenrechner: langer grauer Fließtext mit Links vor der Tabelle, Kleinsttext am Ende.

## 3. Zahlen aus dem CSS

- 48 Stildateien, 8.735 Zeilen in `stil/`, dazu 3.412 Zeilen alte `style.css` (Quiz, Rechtstexte).
- Feste Farben: 1.383 (meiste: szenencheck 139, style.css 111, freigabe 94, spielbericht 76, abzeichen-sammlung 71, hausregeltest 69, umfragen 64, seitenhilfe 60, obmann 59, rote-karte 53).
- Schriftstärken: 12 Werte (400, 450, 500, 550, 600, 650, 680, 700, 750, 760, 800, 850) statt 5.
- Eckenradien: 42 Einzelwerte (häufig 10, 12, 11, 14, 9, 8, 20, 1rem, .65rem …) statt 5.
- Schriftgrößen: 175 verschiedene Angaben.
- Knopf-Klassen: rund 100 (`knopf`, `knopf-haupt`, `knopf-primaer`, `haupt-knopf`, `meine-hauptknopf`, `bestand-knopf-haupt`, `rk-knopf-haupt`, `sekundaer-button`, `neben-knopf` …).
- Google Fonts noch auf 23 Seiten.

## 4. Vorschlag für Schritt 2 (Reihenfolge der Umstellung)

1. Bausteine in `stil/bausteine.css`: Seitenkopf-Zeile (Zurück + Hilfe), Seitentitel ohne Dachzeile, Knopf (Haupt/Neben/leise), Feld, Listenzeile, Karte, Marke, Aufklapper, Leer- und Fehlerkasten, Fußzeile. Vorbilder: Einstellungszeile, Ausrüstungs-Leerbox.
2. Familie B (persönlicher Bereich) zuerst: wenige Seiten, viele Bausteine, kaum Inhaltsfragen.
3. Familie A, dabei Regeln und Spesen inhaltlich mit Max.
4. Familie C (DFBnet), dann D (Rechtstexte von `style.css` lösen), dann E nur auf Tokens.
5. Fehlertexte: eine gemeinsame Übersetzung technischer Fehler in einen verständlichen Satz.
