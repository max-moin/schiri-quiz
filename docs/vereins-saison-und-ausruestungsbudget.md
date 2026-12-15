# Saison und Ausrüstungsbudget

## Bedienung und Erststart

1. Migration `20261215005439_vereins_saison_und_ausruestungsbudget.sql` zunächst in einer nichtproduktiven Umgebung mit dem realen Schema testen. Website und App können vor dem Erststart keine echten Guthaben anzeigen. Website-Änderungen werden separat veröffentlicht; die App muss neu gebaut werden.
2. **App → Verein → Saison & Budget → Anwärter dieser Saison auswählen.** Vor der Bestätigung Matteo und Kevin anhand ihrer Vereinsprofile prüfen und markieren. Mit dem Start erhalten die übrigen aktiven echten Schiris je 100 € für die aktuelle Saison. Keine Saisons davor oder alte Bestellungen werden importiert.
3. **Verein → Saison & Budget → Person → Ausgabe nachtragen.** Tatsächlichen Gesamtbetrag inkl. persönlichem Versandanteil und einen für die Person lesbaren Grund eingeben. Keine Anfrage doppelt nachtragen. Ein Fehler lässt sich mit einer Gegenbuchung beheben; bereits abgelaufene Anteile werden dadurch nicht erneut verfügbar.
4. **Website → Mein Ausrüstungsbestand → Meine Ausrüstungsanfragen.** Guthaben, Herkunftssaisons und letzte Buchungen sind nach persönlicher PIN-Prüfung sichtbar. Anwärter sehen den geplanten Beginn ab der nächsten Saison. Diese Rolle erzeugt weder eine Einkaufsfreigabe noch eine Zahlung.
5. **Nächster Saisonstart** in der App: Standard 1. Juli (Berlin), bei Bedarf künftigen Stichtag im Juli/August setzen. Die aktuelle Punkteübersicht springt zur neuen Saison; alte Nachweise bleiben auswählbar. Saisonetiketten zertifizierter Regelhefte und Aufgabenblätter bezeichnen weiterhin ihre echte Fassung.

## Buchung und Übertrag

- 100 € pro Saison unabhängig von Schiri-Soll oder Beitragsbefreiung; Erstausstattung getrennt. Reste aus Saison 1 können noch in Saison 5 verwendet werden und fallen beim Start von Saison 6 heraus. Älteste Beträge werden zuerst verbraucht. Neue Profile bekommen keinen rückwirkenden Saisonübertrag.
- Automatik gilt für seit der Budgetaktivierung freigegebene Anfragen. Vereinsbestellung wird bei `bestellt` erfasst, Selbstkauf bei bestätigtem `beleg_geprueft`, nicht beim ersten Klick oder Hochladen. Gebucht wird der bestätigte Betrag der Vorstandsvorlage. Versand muss in diesem Betrag bereits enthalten sein; kein automatischer Aufschlag. Abweichenden Ist-Betrag mit Storno und manueller Neubuchung abgleichen. Reicht das Guthaben nicht, steht die Anfrage als „nicht abgebucht“ zur Prüfung; der Bestellprozess wird nicht blockiert.
- Im Test: privater Buchungszugriff, 100-€-Start, Anwärter, Wiederholung, Korrektur, automatische Bestellung, unzureichendes Budget, FIFO, Saisonstichtag und Verfall. Die SQL-Fixtures `tests/fixtures/saisonbudget/{schema,regeln}.sql` nur in eine **leere, isolierte** PostgreSQL-Instanz laden: `schema.sql` → Migration → `regeln.sql`. Das ist kein Test gegen Produktionsdaten und ersetzt keinen realen Probelauf mit zwei Testkonten.
