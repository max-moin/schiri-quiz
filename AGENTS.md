# Hinweise für KI-Assistenten (Claude, Codex)

Kurz und verbindlich. Details stehen in den verlinkten Dateien.

- **Betrieb, Release, Supabase:** `ANLEITUNG.md`.
- **Gestaltung:** `docs/gestaltung.md` vor jeder Oberflächenänderung lesen. Tokens aus `stil/basis.css` statt fester Farben, Abstände, Radien und Schriftstärken. Blau gehört dem Wochenquiz, sonst Anthrazit für Hauptaktionen. Quiz, Hausregeltest, Entscheiden, Umfrage, Freigabe-Seite und Obmann-Webzugang dürfen bewusst eigene Gesichter haben (aber mit Tokens); alle übrigen Seiten folgen demselben Stil.
- **Datenbank:** `docs/datenbank-migrationen.md`. Nie `supabase db push`; Änderungen einzeln einspielen, Live-Version notieren.
- **Prüfen:** `npm run check` muss grün sein (enthält `tests/gestaltung-drift.test.js`). Bei Oberflächen zusätzlich `python3 werkzeuge/ui-pruefung/pruefen.py --seiten <seite>.html` und das Bildschirmfoto ansehen.
- **Regeln aus dem Projekt:** `app.js` ≤ 180 Zeilen, `stil/*.css` ≤ 500 Zeilen, keine Inline-Stile, Wörter statt bloßer Icons, keine erklärenden Kleinsttexte unter jedem Feld.
- **Git:** Commits und Pushes macht Max selbst.
