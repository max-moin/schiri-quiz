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

Vor dem 26.09. weichen die Nummern ebenfalls häufig ab (Juli–September,
v1–v161). Diese Altlast ist vollständig live und wird nicht mehr angefasst.

## Prüfen, ob etwas fehlt

Namen der lokalen Dateien (ohne Zeitstempel) mit
`select name from supabase_migrations.schema_migrations` vergleichen. Fehlt
ein Name live, prüfen, ob seine Wirkung trotzdem schon da ist (Funktion,
Spalte, Constraint), bevor man ihn einspielt.
