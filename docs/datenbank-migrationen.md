# Datenbank-Migrationen: lokal vs. live

Stand: 16.12.2026 (Claude). Maßgeblich ist immer die **Live-Historie** in
Supabase (`supabase_migrations.schema_migrations`), nicht die Dateinamen hier.

## Die eine Regel

**Nie `supabase db push` oder „alle Migrationen neu einspielen“.**
Viele Dateien wurden live unter einer anderen Versionsnummer oder
zusammengefasst eingespielt. Ein blindes Push würde sie ein zweites Mal
ausführen. Neue Änderungen einzeln einspielen (Supabase-MCP
`apply_migration`) und danach hier eintragen, falls die Nummer abweicht.

## Abweichungen seit dem 26.09.2026

| Lokale Datei | Live-Version | Bemerkung |
| --- | --- | --- |
| `20260926190000_alte_quizseite_hinweis` | `20260926175519` | gleicher Inhalt |
| `20261005135000_wochen_bis_ende_2027` | – | per Hotfix wirksam (Runden bis 27.12.2027 vorhanden), nicht in der Historie |
| `20261021201351_beschaffung_vereinsbestellung_und_erstattung` | `20261021202014` | gleicher Inhalt |
| `20261201134151_wochenquiz_ortsauswahl_v1` | – | **bewusst noch nicht live**; erst mit dem App-Teil für `ort:v1:` einspielen |
| `20261214131214_szenencheck_wochenplanung_teilnahme` | `20261215213205` | |
| `20261215005439_vereins_saison_und_ausruestungsbudget` | `20261215213150` | |
| `20261215140334_fragenvorschlaege_entscheiden` | `20261216200409` | am 16.12. abends nachgezogen |
| `20261215144945_szenencheck_zeitfenster` | `20261215213206` | |
| `20261215225428_beschaffung_stiller_nachtrag` | `20261216125926` | zusammen mit den zwei folgenden als eine Live-Migration |
| `20261215232933_vereinsbeschaffung_kostenstellen_und_finanzstand` | `20261216125926` | s. o. |
| `20261216123111_genehmigte_vereinsbestellungen` | `20261216125926` | s. o. |
| `20261216174416_vorstandsportal_kontingent_und_abrechnungen` | `20261216183030` | |
| `20261216183118_persoenliche_auslagen_und_anwaertertopf` | `20261216183512` | |
| `20261216191449_manuelle_erstattung_sammelerinnerung` | `20261216191744` | |
| `20261217180331_begruendung_ungeprueft` | `20261217180331` | 17.12. live, Datei nachträglich auf Live-Nummer umbenannt |
| `20261217185732_vereinsregel_nachtraeglich` | `20261217185732` | 17.12. live · `obmann_vereinsregel_freigeben`: Anwärter-Trikots (max. 2) und Assistentenfahnen nachträglich ohne Vorstand freigeben |
| `20261217185843_budget_nachbuchung_saison_2026` | `20261217185843` | 17.12. live · einmalige Nachbuchung der Budget-Käufe 2026/27 vor dem Budgetstart (9 Buchungen, eine davon „pruefen“) |
| `20261217190024_freigabe_vereinsregel_liste` | `20261217190024` | 17.12. live · `freigabe_vereinsregel`: Vorstandsseite zeigt Vereinsregel-Freigaben zur Kenntnis |
| `20261217190328_gruppenkasse_events` | `20261217190328` | 17.12. live · `bestellung.gruppe_soll_jahr`, Kasse 2025 mit Soccer-Golf, `gruppenkasse_erwartet`, Grenze zählt Bestellungen mit |
| `20261218190850_peter_trikot_verein_uebernimmt` | `20261218190850` | 18.12. live · Peter G.: 32,50 € Budget, 3,50 € Verein (vor der Budgetregel angefragt) |
| `20261219003400_fehlbetrag_wahl` | `20261219003400` | 19.12. live · Fehlbetrag bei Freigabe: Verein übernimmt oder nächstes Budget |
| `20261219133441_feedback_bezug` | `20261219133441` | 19.12. live · Feedback-Kategorien Spielfortsetzung, Strafe, Begründung, Musterantwort |
| `20261219134103_schiri_stand` | `20261219134103` | 19.12. live · `obmann_schiri_stand`: offene Wochenquizfragen, Anfragen, Feedbacks je Person |
| `20261219135020_persoenliches_buendel` | `20261219135020` | 19.12. live · Sammelanfrage je Schiri, freie Anwärtertrikots (`obmann_anwaerter_stand`) |
| `20261219135526_fragen_gelaufen` | `20261219135526` | 19.12. live · `obmann_fragen_gelaufen`: Einsätze, zuletzt, richtig/falsch je Frage |
| `20261219233931_anmeldezeiten_entfernen` | `20261219233931` | 20.12. live · Anmeldezeiten gelöscht (Spalten `zuletzt_angemeldet_am`, `letzte_anmeldungen` entfernt), `schiri_anmelden` speichert nichts mehr |
| `20261221151332_testphase_trainingsspiele` | `20261221151332` | 21.12. live · Testphase Stellungsspiel/Blickfeld: `private.stellung_rueckmeldung`, `private.blickfeld_ergebnis`, Schiri-Funktionen mit PIN, Obmann-Auswertung |
| `20261221170307_beobachten_notizen` | `20261221170307` | 21.12. live · Beobachten: `private.beobachtung`, `private.beobachtung_vorgang` (einmalig je opId), `schiri_beobachtung_abgleichen`, `schiri_beobachtungen`, `schiri_beobachtung_loeschen`; nur eigene Daten per PIN, keine Obmann-Sicht. Rollback-Test: Doppelsendung, älterer Stand, fremde Person, ungültige Phase, Löschen samt Vorgängen |
| `20261221201449_beobachten_nachbesprechung` | `20261221201449` | 21.12. live · Beobachten B5/B6: `private.beobachtung_geteilt` (Momentaufnahme), `private.nachbesprechung`, Spalte `rueckmeldung`; `schiri_beobachtung_teilen`, `schiri_nachbesprechungen`, `schiri_beobachtungen` neu (mit Teilstand), `obmann_beobachtungen_geteilt`, `obmann_beobachten_nutzung` (nur Zählwerte), `obmann_beobachten_personen`, `obmann_nachbesprechung(en)_…`. Rollback-Test: fremdes Teilen, Freigabe ohne Ziel, ungeteilte Quelle, Sichtbarkeit nur für Ziel, falsches Passwort |
| `20261222105953_antworten_je_woche` | `20261222105953` | 22.12. live · Antworten je Quizwoche: `runden_fragen` Schlüssel (verein, runde, frage), `antworten.runde_id` (aus Antwortzeit befüllt, eindeutig je Person+Frage+Woche), verlorene Zuordnungen alter Wochen wiederhergestellt; Joker/Nachfragen/Hinweise mit `runde`; Trigger setzen Woche beim Speichern; ~45 Funktionen gezielt angepasst (`pg_temp.ersetze` mit Trefferzählung); `obmann_frage_verschieben`/`_neu_einordnen` ändern nur offene Wochen; `obmann_antwort_ueberschreiben` + optional `p_runde_id`. Rollback-Test: Abgabe auf Wiederholungsfrage, 37 Auswertungen, Korrektur, Planung |
| `20261222111749_joker_verlauf_je_woche` | `20261222111749` | 22.12. live · `obmann_joker_verlauf` führt Hinweis-Joker je Frage **und Woche** zusammen (`quiz_hinweis_einsaetze.runde`). Rollback-Test: Aufruf ohne Fehler |
| `20261222112627_obmann_frage_statistik` | `20261222112627` | 22.12. live · `obmann_frage_statistik(p_passwort, p_frage_id)`: Durchläufe (freigegebene, begonnene Wochen) mit richtig/falsch/offen/nicht beantwortet und Bilanz je Schiri, für die Statistik-Ansicht der Obmann-App. Rollback-Test: Strafstoß- und Einwechsel-Frage mit je 2 Durchläufen |
| `20261222120306_joker_pausieren` | `20261222120306` | 22.12. live · Joker im Wochenquiz pausiert: kein Jokerangebot nach falscher Antwort, 50/50/Zweiter Versuch/Hinweisjoker abgelehnt, `mein_jokerbestand` meldet `quiz_aktiv=false`. Boxen und Bestand bleiben. Wieder an: `private.joker_im_quiz_aktiv()` auf `true` setzen |
| `20261222123806_feedback_ort` | `20261222123806` | 22.12. live · Rückmeldekategorie `ort` (Ausführungsort) für Icon-Antworten: Check auf `frage_meldung_eintraege.kategorie` und Liste in `meldung_frage_abgeben` erweitert. Probelauf mit Rücknahme vorher grün |
| `20261224000322_regelfrage_stellen` | `20261224000322` | 24.12. live · Regelfrage ohne Lösung: `schiri_regelfrage_stellen` legt einen Fragenvorschlag mit `inhalt.nur_frage` an; Mindestlängen für Begründung und Beleg entfallen nur dafür. Probelauf mit Rücknahme vorher grün |
| `20261224014430_geburtstag_abgeschaltet` | `20261224014430` | 24.12. live · Geburtstag raus: Mail-Job, Liste und Geschenkbox entfernt, `p_geburtsdatum` wird nur noch angenommen und ignoriert. Gespeicherte Werte unverändert. Probelauf mit Rücknahme vorher grün |
| `20261224080533_geburtsdatum_geloescht` | `20261224080533` | 24.12. live · Spalte `schiedsrichter.geburtsdatum` samt 11 gespeicherten Werten nach Max' Freigabe gelöscht. Probelauf mit Rücknahme vorher grün |
| `20261225134320_fragen_falsche_antworten` | `20261225134320` | 25.12. live · Neue Obmann-Abfrage `obmann_fragen_falsche_antworten`: falsche Antworten je gelaufener Frage mit Anzahl, ohne Namen; bei Icon-Fragen je falschem Teil. Probelauf mit Rücknahme vorher grün, Summen gleich `obmann_fragen_gelaufen` |
| `20261225143721_quelle_referee_academy` | `20261225143721` | 25.12. live · Fragenquelle `referee_academy` angelegt, `oss_app` archiviert (48 Fragen waren schon deaktiviert). Nur Katalogdaten, keine Frage geändert |
| `20261226143931_fragen_pruefliste` | `20261226143931` | 26.12. live · Tabelle `frage_pruefung` (kein direkter Zugriff), `obmann_fragen_pruefliste` und `obmann_frage_pruefen` für „Zu prüfende Fragen“ in der App; 48 OSS-Fragen eingetragen, Freigeben setzt `aktiv` |

Vor dem 26.09. weichen die Nummern ebenfalls häufig ab (Juli–September,
v1–v161). Diese Altlast ist vollständig live und wird nicht mehr angefasst.

## Prüfen, ob etwas fehlt

Namen der lokalen Dateien (ohne Zeitstempel) mit
`select name from supabase_migrations.schema_migrations` vergleichen. Fehlt
ein Name live, prüfen, ob seine Wirkung trotzdem schon da ist (Funktion,
Spalte, Constraint), bevor man ihn einspielt.
