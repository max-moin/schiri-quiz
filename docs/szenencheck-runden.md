# Szenencheck: von der Vorschau zum Rückblick

- **Am Wochenende:** Szenen auswählen und Clips bzw. Links auf die Freigabe für die Zielgruppe prüfen. Fünf Szenen sind ein Richtwert; zwei, drei oder acht gehen genauso. RBC-Jugendszenen bleiben offline und gehören auch nicht in eine Online-Testvorschau.
- **Vorab:** Lokal lassen sich die Antwortkarten sofort ausprobieren. Für einen Online-Test Start wählen (optional „Eine Woche vor Vereinsbeginn“), aktive Testkonten auswählen und ohne Vereinsstart speichern oder den Vereinsstart direkt planen. Teststimmen sind technisch getrennt. Die Tester können die Vorschau unter „Runde auswählen“ öffnen, auch wenn eine andere Vereinsrunde offen ist.
- **Im Verein:** Der Obmann bestimmt Start und Abstimmungsende. Ab dem Start genügt die Vereinsanmeldung. Eine Pause verhindert neue Stimmen und neue Clip-Links, verschiebt aber das Ende nicht. Bereits erteilte private Links können noch bis zum Ablauf ihrer kurzen Gültigkeit funktionieren.
- **Ab Donnerstag, wenn passend:** Nach Abstimmungsende Einordnung und, falls vorhanden, die offizielle Quelle eingeben. „Rückblick jetzt veröffentlichen“ schaltet beides zusammen mit anonymen Zahlen frei. Ohne Freigabedatum bleibt der Rückblick bis dahin verborgen. Einen automatischen Termin nur verwenden, wenn die Fassung bis dahin fertig ist. Die Vereinsstimmen sind keine offizielle Regelentscheidung.
- **Reserve:** Bis zu vier (oder mehr) eigene Runden als Ersatz vormerken und ohne Vereinsstart auf dem Server sichern. Im Bedarfsfall eine davon auswählen und mit konkretem neuen Zeitfenster freigeben. Nichts rotiert oder veröffentlicht sich automatisch. Bereits freigegebene Runde nicht überschreiben: falls nötig ausdrücklich pausieren oder zurückziehen.

## Getrennter Rollout

Migration für die zusätzlichen privaten Tabellen und RPC lokal prüfen, dann die Edge Function und zum Schluss Website und Obmann-App in der Freigabeumgebung testen. Der Pilot hat weiterhin seinen eigenen Code, separat gespeicherte Stimmen und eine separate Verwaltung. Testkonten einer zweiten Gruppe lassen sich nur mit deren eigenem Obmann-Zugang ausdrücklich auswählen und haben nach Vereinsstart keinen Zugriff mehr.

Die lokale Prüfsuite nutzt ausschließlich synthetische Daten: `node tests/szenencheck-v2.local.mjs /absoluter/pfad/zu/pglite/dist/index.js`. Website-Tests: `node --test tests/*.test.js`.

### Online-Wochenplanung und Teilnahme

- Szenen bei „Szenenbestand“ einmal im vorhandenen gemeinsamen Katalog anlegen. Das Wochen-Plus fügt Bestandsszenen der gewählten KW hinzu. Ein privater Clip kann an der eingeplanten Szene hinterlegt werden und gehört weiterhin zur Runde seines Vereins.
- Wochenplanung, Teilnahme und Standardauswahl liegen auf dem Server. Der Obmann eines anderen Vereins muss dessen Zugang einmal zur Verbindung bestätigen; das Passwort wird nicht in der Verbindung hinterlegt. Verbinden allein schaltet keine Runde frei.
- Eine Runde kann ganze verbundene Vereine, einzelne Mitglieder oder Ausnahmen umfassen. Nur angemeldete, noch aktive Mitglieder sind teilnahmeberechtigt. Laden, signierte Clip-Links und Abgabe prüfen diese Rechte auf dem Server. Eine Sperre löscht keine vorhandenen Stimmen; bereits ausgestellte Clip-Links laufen wie bisher nach kurzer Zeit ab.
- Bestehende Runden ohne ausgewählte Zielgruppe bleiben auf ihren bisherigen Verein beschränkt. Szenenfassungen mit laufendem Test oder Vereinsstart bleiben fest; die Teilnahme an einer noch nicht beendeten Runde kann ausdrücklich geändert werden.
- Reihenfolge vor Freigabe: Migration und Edge Function `szenencheck` in einer Testumgebung prüfen, dann passende App bauen. Die neue App-Aktion `v2-wochenplanen` ist absichtlich separat: Eine alte Edge Function soll keinen Wochenauftrag in eine unverknüpfte Runde umwandeln.

## Spieleransicht im Querformat

Die offene Runde startet über „Runde starten“ in einer bildschirmfüllenden Ansicht.
Auf schmalen Touchgeräten bittet ein eigener Bildschirm um Querformat. Als
bedienbare Rückfallebene bleibt „Im Hochformat fortfahren“ verfügbar. Echtes
Browser-Vollbild wird beim Start angefragt; falls das Gerät es nicht unterstützt,
füllt die Ansicht das verfügbare Browserfenster. Eine Rotation wird nicht erzwungen.
Die tatsächliche sichtbare Höhe wird über den Visual Viewport für alle Schritte
berücksichtigt. Bei eingeblendeten Safari-Leisten entfällt redundante Metainformation;
die Karten behalten mindestens 44 Pixel hohe Tippflächen. Bei extrem wenig Höhe
scrollt nur der Mittelbereich, ohne die untere Leiste zu überdecken.

Vollbild wird beim Start direkt innerhalb des Klickhandlers für das gesamte
Dokument angefragt (`navigationUI: hide`). Standard- und ältere WebKit-Element-APIs
werden anhand ihrer tatsächlichen Verfügbarkeit erkannt. Ein Vollbildknopf bei
Video und Antworten erlaubt erneutes Aktivieren und Verlassen, ohne den Player
oder den Antwortentwurf neu aufzubauen. Browserseitige Ablehnung und ein Verlassen
über Systemtasten bleiben erlaubt. Beim Schließen der Runde wird nur selbst
geöffnetes Vollbild verlassen.

Auf dem iPhone ist Element-Vollbild in normalen Browser-Tabs nicht zuverlässig
verfügbar. Natives Video-Vollbild wird nicht als Ersatz verwendet: Dort wären die
eigenen Bedienelemente und Antwortflächen nicht Teil der Ansicht. Der Einstieg
verweist deshalb auf die vorhandene Installationsanleitung. Die Website ist mit
`display: standalone` im Manifest und den Apple-Web-App-Metadaten für den Start
über das Home-Bildschirm-Symbol ohne URL-/Tableiste konfiguriert. Unter iOS 26 muss
„Als Web-App öffnen“ beim Hinzufügen eingeschaltet bleiben. Das Manifest erzwingt
kein Querformat für die übrige Vereinswebsite.

- YouTube nutzt denselben Großbild-Player wie Wochenquiz und Duell, einschließlich
  eigener Pause-/Wiederholungstasten und automatischem Ausschnittende. Nur der
  Szenencheck wechselt am Clipende direkt zur Entscheidung; die bisherigen
  Quiz-/Duell-Endkarten bleiben unverändert. Private Clips behalten kurzlebige
  signierte URLs und erhalten eigene HTML5-Steuertasten.
- Pfiff: links Weiterspielen, rechts Foul. Karten: links keine, oben Gelb,
  rechts Gelb-Rot, unten Rot. Jede Antwort ist direkt antippbar; Wischen startet
  auf der gesamten Antwortfläche, auch auf den Antwortknöpfen. Die Karte folgt
  der Bewegung und blendet beim Loslassen kurz in Wischrichtung aus. Diagonale, zu kurze oder abgebrochene
  Gesten wählen nichts. Die Pfeiltasten sind eine zusätzliche Alternative.
- Bei „detail“ folgen Pfiff und Karte getrennt aufeinander. Multiple Choice zeigt
  große Tippflächen für genau eine der angebotenen Optionen. Freitext hat eine
  eigene Schreibansicht mit bis zu 1200 Zeichen und ohne Drehsperre beim Tippen.
- Die Auswahl wird vor dem Speichern zusammengefasst. Erst „Speichern“
  sendet eine vollständige Antwort im bisherigen Gateway-Format. „Nicht
  beurteilbar“ wird ebenfalls erst nach Bestätigung gespeichert.
- Entwürfe bleiben im Arbeitsspeicher, auch nach Wiederholung oder Schließen der
  Spielansicht. Sie sind nach Neuladen der Seite weg. Konto-, Runden- und
  Testphasenwechsel verwerfen alte Entwürfe. Netzwerkfehler erhalten die Auswahl;
  bei abgelaufenen oder gewechselten Phasen ist ein erneuter Rundenabruf nötig.
- Die Übersicht zeigt gespeicherte Antworten und erlaubt Korrekturen. Keine
  Sofortbewertung, keine Quizpunkte und kein Gruppenvergleich vor dem Rückblick.

Diese Änderung benötigt keine Datenbankmigration und ändert weder Runden noch
gespeicherte Stimmen beim bloßen Öffnen der Seite.

## Ein gemeinsamer Einstieg „Entscheiden“

1. **Orientierung:** Ein Einstieg in der App, getrennte Ansichten „Szenen“ und
   „Rundenplanung“. Bisherige bewertete Szenarien bleiben über einen Unterpunkt
   erreichbar. Der vorhandene Geräteentwurf ist noch kein dauerhafter Katalog.
2. **Katalog und Erstellung:** Titel, Kontext, Medienquelle, Antwortfelder und
   Einordnung nach dem Muster des Katalogeditors anbieten; die gewohnte Optik des
   Szenario-Editors übernehmen. Eine Szene unabhängig von einer Runde speichern,
   wiederfinden und auswählen. Bewertete Altfragen nicht automatisch als
   Vereinsabstimmung importieren.
3. **Rundenplanung:** Szenen aus dem Katalog auswählen und in Wochen einplanen;
   Testvorlauf, variable Szenenzahl, Reserve, Pause, Rückblick und Quellen
   beibehalten. Eine veröffentlichte Runde erhält eine feste Kopie der Szenen und
   wird durch Bearbeitungen im Katalog nicht verändert.
4. **Website und Backend:** Vor dem Umschalten Daten- und Rechtepfade inventarisieren
   und die Runden-Erweiterung samt Edge Function in der Zielumgebung prüfen.
   Alte Links mit lesbarem Einstieg erhalten, historische Bewertungen und
   Teststimmen niemals mit regulären Vereinsstimmen zusammenfassen. Kein
   stilles Umschalten laufender Runden; RBC-Material bleibt offline.


## Nächster Schritt: verständliche Bedienung mit weniger Text

Der Entscheiden-Modus setzt die Richtung für weitere Ansichten: bekannte Symbole
für Wiederholen und Zurück, kurze Beschriftungen bei fachlichen Antworten,
Bedienhinweise erst auf Wunsch. Die normale Ansicht zeigt Aufgabe, Antworten und
nächsten Schritt. Auswahl bleibt sichtbar markiert und vor dem Senden korrigierbar.
Wischen startet überall auf der Antwortkarte; kein Ziehen von einem festen Griff.
Tippen und Tastatur bleiben gleichwertig. Bei reduzierter Bewegung entfällt die
Wischanimation. Wenn die Antwortfläche vertikal scrollen muss, hat das Scrollen
Vorrang vor vertikalen Gesten; die Karten bleiben antippbar.

Als Orientierung dienen die Interaktionsprinzipien aus ISO 9241-110: Aufgabenbezug,
Selbstbeschreibung, Erwartungskonformität, Erlernbarkeit, Steuerbarkeit und Umgang
mit Fehlern sowie eine angenehme Nutzung. Das ist eine Gestaltungsrichtung und
keine Aussage über eine geprüfte Normkonformität.

Für spätere Änderungen jeweils eine Ansicht bearbeiten und auf echten Geräten
prüfen: zuerst Einstieg/Anmeldung und Navigation, danach Wochenquiz, dann Rückblick
und Planung. Wiederholte Erklärungen entfernen; nötige Fristen, Fehler und
Datenschutzhinweise dort belassen, wo sie eine Entscheidung beeinflussen. Icons nur
für bekannte Aktionen einsetzen; fachlich mehrdeutige Aktionen kurz beschriften.
Screenreader-Namen, sichtbarer Tastaturfokus und ausreichende Tippflächen erhalten.
