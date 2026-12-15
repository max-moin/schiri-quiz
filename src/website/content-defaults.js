/**
 * Statische, mit dem Code ausgelieferte Ausgangsdaten der redaktionellen
 * Website-Bereiche. Veröffentlichte Supabase-Daten dürfen diese Werte
 * ersetzen; bei leerer oder gestörter Datenbank bleiben sie der Fallback.
 */

export const REGELN_STANDARD = {
  "schemaVersion": 1,
  "quellen": {
    "svfd": {
      "titel": "Stadtverband Fußball Dresden",
      "stand": "Spieljahr 2026/27 · Kurzübersicht und Wettkampfausschreibungen",
      "warnung": false,
      "hinweis": "Die Angaben stammen aus der Kurzübersicht 2026/27, ergänzt um die Spiel- und Pokalbestimmungen des Stadtverbands. Bei Abweichungen gilt die Ausschreibung des jeweiligen Wettbewerbs. Für Landeswettbewerbe die Landesebene wählen.",
      "link": "https://www.svf-dresden.de/wp-content/uploads/2026/04/Anlage-21-2026-Durchfuehrungsbestimmung-und-AuA-JGA.pdf",
      "linkText": "SVFD-Durchführungsbestimmungen 2026/27"
    },
    "sfv": {
      "titel": "Sächsischer Fußball-Verband",
      "stand": "Regelungsübersicht Junioren 2026/27, Stand 01.07.2026",
      "warnung": false,
      "hinweis": "Gilt für Sachsenliga, Sachsenklasse und Landespokal der A- bis D-Junioren. Frauen und Juniorinnen stehen in einer eigenen Übersicht, die hier noch nicht eingepflegt ist – Link unten.",
      "link": "https://www.sfv-online.de/fileadmin/content/PDFs/Spielbetrieb/Junioren/Saison_2026_2027/regelungsuebersicht.pdf",
      "linkText": "Original-PDF des SFV"
    }
  },
  "svfdMeister": [
    {
      "a": "Herren",
      "k": "Stadtklassen bis Stadtoberliga",
      "zeit": "2×45 min",
      "feld": "Großfeld",
      "max": 11,
      "min": 7,
      "w": 5,
      "wieder": "nicht möglich",
      "gr": "ja",
      "t": "über −9 °C"
    },
    {
      "a": "Frauen",
      "k": "Landesliga",
      "zeit": "2×45 min",
      "feld": "Großfeld",
      "max": 11,
      "min": 7,
      "w": 5,
      "wieder": "nicht möglich",
      "gr": "ja",
      "t": "über −9 °C"
    },
    {
      "a": "Frauen",
      "k": "Landesklasse",
      "zeit": "2×45 min",
      "feld": "Großfeld",
      "max": 11,
      "min": 7,
      "w": 5,
      "wieder": "möglich",
      "gr": "ja",
      "t": "über −9 °C"
    },
    {
      "a": "Frauen",
      "k": "Sparkassenliga",
      "zeit": "2×45 min",
      "feld": "halbes Großfeld",
      "max": 7,
      "min": 5,
      "w": 7,
      "wieder": "möglich",
      "gr": "ja",
      "t": "über −9 °C"
    },
    {
      "a": "A-Junioren",
      "k": "Landesklassen bis Landesliga",
      "zeit": "2×45 min",
      "feld": "Großfeld",
      "max": 11,
      "min": 8,
      "w": 7,
      "wieder": "möglich",
      "gr": "ja",
      "t": "−9 °C bis +35 °C"
    },
    {
      "a": "A-Junioren",
      "k": "Stadtklassen bis Stadtoberliga",
      "zeit": "2×45 min",
      "feld": "Großfeld",
      "max": 11,
      "min": 8,
      "w": 7,
      "wieder": "möglich",
      "gr": "ja",
      "t": "−9 °C bis +35 °C"
    },
    {
      "a": "B-Junioren",
      "k": "Landesklassen bis Landesliga",
      "zeit": "2×40 min",
      "feld": "Großfeld",
      "max": 11,
      "min": 8,
      "w": 7,
      "wieder": "möglich",
      "gr": "ja",
      "t": "−9 °C bis +35 °C"
    },
    {
      "a": "B-Junioren",
      "k": "Stadtklassen bis Stadtoberliga",
      "zeit": "2×40 min",
      "feld": "Großfeld",
      "max": 11,
      "min": 8,
      "w": 7,
      "wieder": "möglich",
      "gr": "ja",
      "t": "−9 °C bis +35 °C"
    },
    {
      "a": "B-Juniorinnen",
      "k": "Landesliga (Großfeld)",
      "zeit": "2×40 min",
      "feld": "Großfeld",
      "max": 11,
      "min": 8,
      "w": 7,
      "wieder": "möglich",
      "gr": "ja",
      "t": "−6 °C bis +35 °C"
    },
    {
      "a": "B-Juniorinnen",
      "k": "Landesklasse (9 gegen 9)",
      "zeit": "2×40 min",
      "feld": "verkürztes Großfeld · Großfeldtore",
      "max": 9,
      "min": 7,
      "w": 7,
      "wieder": "möglich",
      "gr": "ja",
      "t": "−6 °C bis +35 °C",
      "fuss": "Die Formatwahl bei der Ansetzung prüfen. Auf dem verkürzten Großfeld werden hier Großfeldtore verwendet."
    },
    {
      "a": "B-Juniorinnen",
      "k": "Landesklasse (7 gegen 7)",
      "zeit": "2×40 min",
      "feld": "halbes Großfeld",
      "max": 7,
      "min": 5,
      "w": 7,
      "wieder": "möglich",
      "gr": "Gelbe und rote Karten",
      "t": "−6 °C bis +35 °C"
    },
    {
      "a": "C-Junioren",
      "k": "Stadtspielbetrieb (9 gegen 9)",
      "zeit": "4×20 min",
      "feld": "65×45 bis 75×55 m",
      "max": 9,
      "min": 7,
      "w": 7,
      "wieder": "möglich",
      "gr": "ja",
      "t": "−6 °C bis +35 °C",
      "extra": [
        [
          "Tore",
          "Kleinfeldtore"
        ],
        [
          "Strafraum",
          "12 × 29 m"
        ],
        [
          "Ball",
          "Größe 5 · Normalball 430 g oder Leichtspielball 350 g"
        ],
        [
          "Abseits",
          "ja, wie beim 11 gegen 11"
        ],
        [
          "Rückpass",
          "Rückpassregel gilt"
        ],
        [
          "Strafstoß",
          "9 m"
        ],
        [
          "Kader",
          "höchstens 16 (9 Spieler und 7 Wechselspieler)"
        ]
      ],
      "fuss": "Seitenwechsel in der zweiten Pause. Die erste und dritte Pause sind Trinkpausen von jeweils höchstens zwei Minuten."
    },
    {
      "a": "C-Juniorinnen",
      "k": "Landesklasse",
      "zeit": "2×35 min",
      "feld": "halbes Großfeld · Strafraumlinie",
      "max": 7,
      "min": 5,
      "w": 7,
      "wieder": "möglich",
      "gr": "Gelbe und rote Karten",
      "t": "−3 °C bis +32 °C"
    },
    {
      "a": "D-Junioren",
      "k": "Spielbetrieb des SVFD (7 gegen 7)",
      "zeit": "3×25 min",
      "feld": "50×30 bis 60×40 m",
      "max": 7,
      "min": 5,
      "w": 7,
      "wieder": "möglich",
      "gr": "Gelb/Rot: ja · Gelb-Rot im SVFD nicht eindeutig",
      "t": "−6 °C bis +32 °C",
      "extra": [
        [
          "Spielform",
          "1 Torhüter und 6 Feldspieler"
        ],
        [
          "Pausen",
          "je höchstens 10 Minuten"
        ],
        [
          "Mittellinienregel",
          "Abstoß, Abschlag und Abwurf des Torwarts nicht direkt über die Mittellinie"
        ],
        [
          "Sonderregel Stadtliga A",
          "Ab drei Toren Rückstand darf das zurückliegende Team einen zusätzlichen Spieler einsetzen. Unter drei Toren Rückstand wieder reduzieren. Nicht für Stadtoberliga oder Stadtpokal."
        ]
      ],
      "fuss": "Im DFBnet die tatsächliche Spielminute erfassen; die Drittel vor dem Spiel mit beiden Teams absprechen.",
      "warnung": "Die Kurzübersicht 2026/27 führt Gelb/Rot, die ältere SVFD-Handreichung schließt Gelb-Rot aus. Die SFV-Kleinfeldbestimmungen sehen sie vor. Vor einem Stadtspiel die Vorgabe zur Matchstrafe beim Staffelleiter klären."
    },
    {
      "a": "D-Junioren",
      "k": "Sachsenliga / Sachsenklasse (Landesebene)",
      "zeit": "3×25 min",
      "feld": "50×30 bis 60×40 m",
      "max": 7,
      "min": 5,
      "w": 7,
      "wieder": "möglich",
      "gr": "Gelb, Gelb-Rot und Rot",
      "t": "−6 °C bis +32 °C",
      "warnung": "Auf Landesebene gilt die gegenüberliegende Strafraumlinie statt der Mittellinie. Siehe auch „Landesebene Sachsen“."
    },
    {
      "a": "E-Junioren",
      "k": "Kinderfußball · Stadtspielbetrieb",
      "zeit": "Turnierrunden nach Ausschreibung",
      "feld": "verkürztes Kleinfeld oder Viertelfeld",
      "max": "6 oder 5",
      "min": null,
      "w": "nach Spielform",
      "wieder": "nach Spielform",
      "gr": "Siehe Kinderfußball-Bestimmungen",
      "t": "laut Ausschreibung",
      "warnung": "6 gegen 6 auf verkürztem Kleinfeld oder 5 gegen 5 auf dem Viertelfeld. Keine Ergebniserfassung im Stadtspielbetrieb."
    },
    {
      "a": "F-Junioren",
      "k": "Kinderfußball · Stadtspielbetrieb",
      "zeit": "Turnierrunden nach Ausschreibung",
      "feld": "Viertelfeld oder Kleinfeld mit Minitoren",
      "max": "5 oder 3",
      "min": null,
      "w": "nach Spielform",
      "wieder": "nach Spielform",
      "gr": "Siehe Kinderfußball-Bestimmungen",
      "t": "laut Ausschreibung",
      "warnung": "5 gegen 5 auf dem Viertelfeld oder 3 gegen 3. Keine Ergebniserfassung im Stadtspielbetrieb."
    },
    {
      "a": "Herren Ü35",
      "k": "Stadtklassen bis Stadtliga",
      "zeit": "2×45 min",
      "feld": "Großfeld",
      "max": 11,
      "min": 7,
      "w": 7,
      "wieder": "möglich",
      "gr": "ja",
      "t": "über −9 °C"
    },
    {
      "a": "Ü40",
      "k": "Breitensport",
      "zeit": "2×40 min",
      "feld": "halbes Großfeld",
      "max": 7,
      "min": 6,
      "w": 7,
      "wieder": "möglich",
      "gr": "ja",
      "t": "über −9 °C"
    },
    {
      "a": "Ü50",
      "k": "Breitensport",
      "zeit": "2×40 min",
      "feld": "halbes Großfeld",
      "max": 7,
      "min": 6,
      "w": 7,
      "wieder": "möglich",
      "gr": "ja",
      "t": "über −9 °C"
    },
    {
      "a": "Ü60",
      "k": "Breitensport",
      "zeit": "2×30 min",
      "feld": "halbes Großfeld",
      "max": 7,
      "min": 6,
      "w": 7,
      "wieder": "möglich",
      "gr": "ja",
      "t": "über −9 °C"
    }
  ],
  "svfdPokal": [
    {
      "a": "Herren",
      "k": "Stadtpokal",
      "zeit": "2×45 min",
      "verl": "2×15 min",
      "elfer": "11 m, 5 Schützen"
    },
    {
      "a": "Frauen",
      "k": "Landespokal",
      "zeit": "2×45 min",
      "verl": "2×15 min",
      "elfer": "11 m, 5 Schützen"
    },
    {
      "a": "Frauen",
      "k": "Sparkassenliga",
      "zeit": "2×45 min",
      "verl": "keine",
      "elfer": "9 m, 3 Schützen"
    },
    {
      "a": "A-Junioren",
      "k": "Stadtpokal, Landespokal",
      "zeit": "2×45 min",
      "verl": "2×15 min",
      "elfer": "11 m, 5 Schützen"
    },
    {
      "a": "B-Junioren",
      "k": "Stadtpokal, Landespokal",
      "zeit": "2×40 min",
      "verl": "2×10 min",
      "elfer": "11 m, 5 Schützen"
    },
    {
      "a": "B-Juniorinnen",
      "k": "Landespokal",
      "zeit": "2×40 min",
      "verl": "2×10 min",
      "elfer": "11 m, 5 Schützen",
      "bes": "siehe Landesliga Großfeld"
    },
    {
      "a": "C-Junioren",
      "k": "Stadtpokal",
      "zeit": "4×20 min",
      "verl": "keine",
      "elfer": "9 m, 5 Schützen",
      "bes": "Verkürztes Großfeld mit Kleinfeldtoren."
    },
    {
      "a": "C-Juniorinnen",
      "k": "Landespokal",
      "zeit": "2×35 min",
      "verl": "2×5 min",
      "elfer": "9 m, 5 Schützen",
      "bes": "Verkürztes Großfeld, Kleinfeldtore, 9 Spielerinnen, mindestens 7, bis zu 7 Wechslerinnen."
    },
    {
      "a": "D-Junioren",
      "k": "Stadtpokal",
      "zeit": "3×25 min",
      "verl": "keine",
      "elfer": "9 m, 5 Schützen",
      "bes": "Achtung Final Four: Halbfinale, Spiel um Platz 3 und Finale jeweils 2×20 Minuten."
    },
    {
      "a": "D-Juniorinnen",
      "k": "Stadtpokal",
      "zeit": "2×30 min",
      "verl": "keine",
      "elfer": "9 m, 5 Schützen"
    },
    {
      "a": "Herren Ü35",
      "k": "Stadtpokal",
      "zeit": "2×45 min",
      "verl": "keine",
      "elfer": "11 m, 5 Schützen"
    },
    {
      "a": "Ü40",
      "k": "Breitensport",
      "zeit": "2×40 min",
      "verl": "keine",
      "elfer": "9 m, 5 Schützen"
    },
    {
      "a": "Ü50",
      "k": "Breitensport",
      "zeit": "2×40 min",
      "verl": "keine",
      "elfer": "9 m, 5 Schützen"
    },
    {
      "a": "Ü60",
      "k": "Breitensport",
      "zeit": "2×30 min",
      "verl": "keine",
      "elfer": "9 m, 5 Schützen"
    }
  ],
  "sfvMeister": [
    {
      "a": "A-Junioren",
      "k": "Sachsenliga",
      "feld": "90×45 bis 120×90 m",
      "sr": "16,5 × 40 m",
      "tore": "Großfeldtore",
      "ball": "Normalspielball Größe 5 (430 g)",
      "spieler": "11 in der Startformation",
      "zeit": "2×45 min",
      "abseits": "ja",
      "elfer": "11 m",
      "match": "ja",
      "temp": "−9 °C bis +35 °C"
    },
    {
      "a": "A-Junioren",
      "k": "Sachsenklasse",
      "feld": "90×45 bis 120×90 m",
      "sr": "16,5 × 40 m",
      "tore": "Großfeldtore",
      "ball": "Normalspielball Größe 5 (430 g)",
      "spieler": "11 in der Startformation",
      "zeit": "2×45 min",
      "abseits": "ja",
      "elfer": "11 m",
      "match": "ja",
      "temp": "−9 °C bis +35 °C"
    },
    {
      "a": "B-Junioren",
      "k": "Sachsenliga",
      "feld": "90×45 bis 120×90 m",
      "sr": "16,5 × 40 m",
      "tore": "Großfeldtore",
      "ball": "Normalspielball Größe 5 (430 g)",
      "spieler": "11 in der Startformation",
      "zeit": "2×40 min",
      "abseits": "ja",
      "elfer": "11 m",
      "match": "ja",
      "temp": "−9 °C bis +35 °C"
    },
    {
      "a": "B-Junioren",
      "k": "Sachsenklasse",
      "feld": "90×45 bis 120×90 m",
      "sr": "16,5 × 40 m",
      "tore": "Großfeldtore",
      "ball": "Normalspielball Größe 5 (430 g)",
      "spieler": "11 in der Startformation",
      "zeit": "2×40 min",
      "abseits": "ja",
      "elfer": "11 m",
      "match": "ja",
      "temp": "−9 °C bis +35 °C"
    },
    {
      "a": "C-Junioren",
      "k": "Sachsenliga",
      "feld": "90×45 bis 120×90 m",
      "sr": "16,5 × 40 m",
      "tore": "Großfeldtore",
      "ball": "Normalspielball Größe 5 (430 g)",
      "spieler": "11 in der Startformation",
      "zeit": "4×20 min",
      "abseits": "ja",
      "elfer": "11 m",
      "match": "ja",
      "temp": "−6 °C bis +35 °C",
      "fuss": "Seitenwechsel nur in der 2. Pause. Die 1. und die 3. Pause sind Trinkpausen von höchstens 2 Minuten."
    },
    {
      "a": "C-Junioren",
      "k": "Sachsenklasse",
      "feld": "65×45 bis 75×55 m",
      "sr": "12 × 29 m",
      "tore": "Kleinfeldtore 5 × 2 m",
      "ball": "Normalspielball Größe 5 (430 g)",
      "spieler": "9 in der Startformation",
      "zeit": "4×20 min",
      "abseits": "ja",
      "elfer": "9 m",
      "match": "ja",
      "temp": "−6 °C bis +35 °C",
      "fuss": "Seitenwechsel nur in der 2. Pause. Die 1. und die 3. Pause sind Trinkpausen von höchstens 2 Minuten."
    },
    {
      "a": "D-Junioren",
      "k": "Sachsenliga",
      "feld": "50×30 bis 60×40 m",
      "sr": "10 × 25 m",
      "tore": "Kleinfeldtore 5 × 2 m",
      "ball": "Leichtspielball Größe 5 (350 g)",
      "spieler": "7 in der Startformation",
      "zeit": "3×25 min",
      "abseits": "nein",
      "elfer": "9 m",
      "match": "ja, aber ohne Sperre für das darauffolgende Spiel",
      "temp": "−6 °C bis +32 °C"
    },
    {
      "a": "D-Junioren",
      "k": "Sachsenklasse",
      "feld": "50×30 bis 60×40 m",
      "sr": "10 × 25 m",
      "tore": "Kleinfeldtore 5 × 2 m",
      "ball": "Leichtspielball Größe 5 (350 g)",
      "spieler": "7 in der Startformation",
      "zeit": "3×25 min",
      "abseits": "nein",
      "elfer": "9 m",
      "match": "ja, aber ohne Sperre für das darauffolgende Spiel",
      "temp": "−6 °C bis +32 °C"
    }
  ],
  "sfvPokal": [
    {
      "a": "A-Junioren",
      "k": "Landespokal",
      "feld": "90×45 bis 120×90 m",
      "sr": "16,5 × 40 m",
      "tore": "Großfeldtore",
      "ball": "Normalspielball Größe 5 (430 g)",
      "spieler": "11 in der Startformation",
      "zeit": "2×45 min",
      "verl": "2×15 min",
      "abseits": "ja",
      "elfer": "11 m",
      "match": "ja",
      "temp": "−9 °C bis +35 °C"
    },
    {
      "a": "B-Junioren",
      "k": "Landespokal",
      "feld": "90×45 bis 120×90 m",
      "sr": "16,5 × 40 m",
      "tore": "Großfeldtore",
      "ball": "Normalspielball Größe 5 (430 g)",
      "spieler": "11 in der Startformation",
      "zeit": "2×40 min",
      "verl": "2×10 min",
      "abseits": "ja",
      "elfer": "11 m",
      "match": "ja",
      "temp": "−9 °C bis +35 °C"
    },
    {
      "a": "C-Junioren",
      "k": "Landespokal",
      "feld": "90×45 bis 120×90 m",
      "sr": "16,5 × 40 m",
      "tore": "Großfeldtore",
      "ball": "Normalspielball Größe 5 (430 g)",
      "spieler": "11 in der Startformation",
      "zeit": "4×20 min",
      "verl": "2×5 min",
      "abseits": "ja",
      "elfer": "11 m",
      "match": "ja",
      "temp": "−6 °C bis +35 °C",
      "fuss": "Seitenwechsel nur in der 2. Pause. Die 1. und die 3. Pause sind Trinkpausen von höchstens 2 Minuten."
    },
    {
      "a": "D-Junioren",
      "k": "Landespokal",
      "feld": "50×30 bis 60×40 m",
      "sr": "10 × 25 m",
      "tore": "Kleinfeldtore 5 × 2 m",
      "ball": "Leichtspielball Größe 5 (350 g)",
      "spieler": "7 in der Startformation",
      "zeit": "3×25 min",
      "verl": "keine Verlängerung, sofort Entscheidungsschießen",
      "abseits": "nein",
      "elfer": "9 m",
      "match": "ja, aber ohne Sperre für das darauffolgende Spiel",
      "temp": "−6 °C bis +32 °C"
    }
  ],
  "sfvWechselspieler": "7 auf dem Spielbericht",
  "sfvRueckwechsel": "möglich, unbegrenzt viele Wechselvorgänge",
  "bereiche": [
    {
      "id": "aktive",
      "titel": "Herren & Frauen",
      "klassen": [
        "Herren",
        "Frauen",
        "Senioren"
      ]
    },
    {
      "id": "junioren",
      "titel": "Junioren",
      "klassen": [
        "A-Junioren",
        "B-Junioren",
        "C-Junioren",
        "D-Junioren",
        "E-Junioren",
        "F-Junioren"
      ]
    },
    {
      "id": "juniorinnen",
      "titel": "Juniorinnen",
      "klassen": [
        "B-Juniorinnen",
        "C-Juniorinnen",
        "D-Juniorinnen"
      ]
    },
    {
      "id": "alt",
      "titel": "Altherren & Ü",
      "klassen": [
        "Altherren",
        "Ü40",
        "Ü50",
        "Ü60"
      ]
    }
  ]
};

export const VORLAGEN_STANDARD = {
  "schemaVersion": 1,
  "spiel": {
    "titel": "E-Mail an den Ansetzer",
    "text": "An: sr-ansetzer@svf-dresden.de\nCc: max.mueller.2004@gmx.de\nBetreff: Absage Ansetzung – Spielkennung [XXXXXXX], [TT.MM.JJJJ]\n\nHallo liebes Ansetzer-Team,\n\nich bitte um die Absetzung von folgendem Spiel:\n\n- Begegnung: [Heimverein] – [Gastverein]\n- Spielkennung: [aus DFBnet]\n- Datum: [TT.MM.JJJJ]\n- Uhrzeit: [HH:MM Uhr]\n- Wettbewerb: [z. B. Meisterschaft, Pokal ...]\n- Liga: [z. B. Landesklasse ...]\n- Meine Funktion: [Schiedsrichter / 1. Assistent / 2. Assistent]\n\nGrund: [kurz und konkret]\n\nViele Grüße",
    "hinweis": "Bist du nach 24 Stunden nicht abgesetzt, ruf beim Ansetzer an. Du bleibst für das Spiel zuständig, bis du tatsächlich abgesetzt wurdest – die Mail allein reicht nicht.",
    "quelle": "Anweisung des Stadtverbands Fußball Dresden e. V. an Schiedsrichter/-innen, Beobachter und Paten, gültig ab 20.08.2026, Ergänzung SRO §8 Punkt 7.",
    "entwurf": false
  },
  "lehrabend": {
    "titel": "Regellehrabend",
    "text": "Eine schriftliche Abmeldung ist seit dem 20.08.2026 nicht mehr erforderlich.",
    "hinweis": "Regellehrabende bleiben Pflichtveranstaltungen und werden nur bei persönlichem Eintrag mit Unterschrift in der Anwesenheitsliste angerechnet.",
    "quelle": "Anweisung des Stadtverbands Fußball Dresden e. V. ab 20.08.2026, Ergänzung SRO §8 Punkt 4.",
    "entwurf": false
  }
};

export const UNTERLAGEN_STANDARD = {
  "schemaVersion": 1,
  "herkunft": {
    "hier": {
      "text": "Bei uns",
      "klasse": "abz-hier",
      "symbol": "hier",
      "extern": false
    },
    "svfd": {
      "text": "Stadtverband",
      "klasse": "abz-extern",
      "symbol": "extern",
      "extern": true
    },
    "sfv": {
      "text": "Landesverband",
      "klasse": "abz-land",
      "symbol": "land",
      "extern": true
    },
    "dfb": {
      "text": "DFB",
      "klasse": "abz-dfb",
      "symbol": "dfb",
      "extern": true
    }
  },
  "gruppen": [
    {
      "id": "vor",
      "titel": "Vor dem Spiel",
      "kurz": "Vor dem Spiel"
    },
    {
      "id": "nach",
      "titel": "Nach dem Spiel",
      "kurz": "Nach dem Spiel"
    },
    {
      "id": "lernen",
      "titel": "Zum Lernen",
      "kurz": "Lernen"
    },
    {
      "id": "vorfall",
      "titel": "Wenn etwas passiert",
      "kurz": "Vorfälle"
    }
  ],
  "dokumente": [
    {
      "id": "hausregeltest-1-2026-2027",
      "aktiv": true,
      "g": "lernen",
      "titel": "Hausregeltest 1 · 2026/2027",
      "sub": "Das Aufgabenblatt direkt herunterladen. Antworten im Hausregeltest-Modus vorbereiten; weitere Tests und Vorlagen findest du beim Stadtverband.",
      "href": "https://www.svf-dresden.de/docs/schiedsrichter/hausregeltest/",
      "datei": "/dokumente/hausregeltest-1-2026-2027.pdf",
      "stand": "Saison 2026/2027 · Test 1",
      "q": "svfd"
    },
    {
      "id": "dokument-1",
      "aktiv": true,
      "g": "vor",
      "titel": "Kurzübersicht Regeln des Stadtverbands",
      "sub": "Offizielle Dokumentenseite. Für Nachwuchs und Pokal sind zusätzlich die Wettbewerbsunterlagen der jeweiligen Saison maßgeblich.",
      "href": "https://www.svf-dresden.de/docs/schiedsrichter/regelwerk/kurzuebersicht-regeln/",
      "q": "svfd"
    },
    {
      "id": "dokument-2",
      "aktiv": true,
      "g": "vor",
      "titel": "Handreichung des SVFD 2025/2026",
      "sub": "Vorjahresfassung zum Vergleich. Für ein Spiel 2026/27 aktuelle Wettbewerbsbestimmungen beachten.",
      "href": "https://www.svf-dresden.de/dokumente/handreichung-regeln-c-und-d-junioren/",
      "q": "svfd"
    },
    {
      "id": "svfd-nachwuchs-2026-27",
      "aktiv": true,
      "g": "vor",
      "titel": "SVFD-Durchführungsbestimmungen Nachwuchs 2026/27",
      "sub": "Meisterschaft: Spielformen und Sonderregeln, darunter die Drei-Tore-Regel in der D-Junioren-Stadtliga A.",
      "href": "https://www.svf-dresden.de/wp-content/uploads/2026/04/Anlage-21-2026-Durchfuehrungsbestimmung-und-AuA-JGA.pdf",
      "q": "svfd"
    },
    {
      "id": "svfd-pokal-2026-27",
      "aktiv": true,
      "g": "vor",
      "titel": "SVFD-Pokalausschreibung Nachwuchs 2026/27",
      "sub": "Stadtpokal: Modus, Entscheidung bei Gleichstand und Sonderregeln für das Final Four.",
      "href": "https://www.svf-dresden.de/wp-content/uploads/2026/04/Anlage-19-2026-Pokalausschreibung-Nachwuchs-26-27.pdf",
      "q": "svfd"
    },
    {
      "id": "dokument-3",
      "aktiv": true,
      "g": "vor",
      "titel": "Kapitänsregelung",
      "sub": "Wer mit dem Schiedsrichter sprechen darf und wer nicht.",
      "href": "https://www.svf-dresden.de/dokumente/leitlinien-zur-kapitaensregelung/",
      "q": "svfd"
    },
    {
      "id": "dokument-4",
      "aktiv": true,
      "g": "vor",
      "titel": "Spielberechtigungen prüfen",
      "sub": "Was vor dem Anpfiff kontrolliert wird und was bei Unstimmigkeiten gilt.",
      "href": "https://www.svf-dresden.de/dokumente/anweisungen-fuer-schiedsrichter-und-beobachter/",
      "q": "svfd"
    },
    {
      "id": "dokument-5",
      "aktiv": true,
      "g": "nach",
      "titel": "Wiedereinwechslungen eintragen",
      "sub": "Klickanleitung für den Spielbericht – wo genau man was einträgt.",
      "href": "https://www.svf-dresden.de/dokumente/handreichung-wiedereinwechslungen-im-spielbericht/",
      "q": "svfd"
    },
    {
      "id": "dokument-6",
      "aktiv": true,
      "g": "nach",
      "titel": "Spesenquittung (Formular)",
      "sub": "Das Originalformular des Stadtverbands zum Ausdrucken.",
      "href": "https://www.svf-dresden.de/dokumente/quittungen/",
      "q": "svfd"
    },
    {
      "id": "dokument-7",
      "aktiv": true,
      "g": "lernen",
      "titel": "Hausregeltest",
      "sub": "Fragen, Lösungen und die Antwortvorlage. Antworten kurz halten, persönliche Strafen und Spielstrafen nennen, Regelheft ist erlaubt.",
      "href": "https://www.svf-dresden.de/docs/schiedsrichter/hausregeltest/",
      "q": "svfd"
    },
    {
      "id": "dokument-8",
      "aktiv": true,
      "g": "lernen",
      "titel": "DFB-Fußballregeln",
      "sub": "Das vollständige Regelwerk der laufenden Saison.",
      "href": "https://www.svf-dresden.de/dokumente/dfb-fussballregeln-202526/",
      "q": "svfd"
    },
    {
      "id": "dokument-9",
      "aktiv": true,
      "g": "lernen",
      "titel": "Regeländerungen",
      "sub": "Was sich zu dieser Saison geändert hat.",
      "href": "https://www.svf-dresden.de/dokumente/regelaenderungen-zur-saison-202526/",
      "q": "svfd"
    },
    {
      "id": "dokument-10",
      "aktiv": true,
      "g": "vor",
      "titel": "Regelungsübersicht Junioren 2026/27",
      "sub": "Spielzeit, Feldmaße, Ball, Abseits und Temperaturgrenzen für Sachsenliga, Sachsenklasse und Landespokal. Stand 01.07.2026 – aktueller als unsere Tabelle.",
      "href": "https://www.sfv-online.de/fileadmin/content/PDFs/Spielbetrieb/Junioren/Saison_2026_2027/regelungsuebersicht.pdf",
      "q": "sfv"
    },
    {
      "id": "dokument-11",
      "aktiv": true,
      "g": "vor",
      "titel": "Kleinfeldbestimmungen",
      "sub": "Maße, Torgrößen und Sonderregeln von G- bis C-Junioren. Achtung: Freistoßabstand 3 bzw. 5 Meter statt 9,15.",
      "href": "https://www.sfv-online.de/fileadmin/content/PDFs/Spielbetrieb/Regelwerk/kleinfeldbestimmungen.pdf",
      "q": "sfv"
    },
    {
      "id": "dokument-12",
      "aktiv": true,
      "g": "vor",
      "titel": "Altersklassen 2026/27",
      "sub": "Welcher Jahrgang spielt in welcher Altersklasse.",
      "href": "https://www.sfv-online.de/fileadmin/content/PDFs/Spielbetrieb/03062026_altersklassen_neu.pdf",
      "q": "sfv"
    },
    {
      "id": "dokument-13",
      "aktiv": true,
      "g": "vor",
      "titel": "Spieldurchführung Frauen und Juniorinnen 2026/27",
      "sub": "Das Gegenstück zur Junioren-Übersicht.",
      "href": "https://www.sfv-online.de/fileadmin/content/PDFs/Spielbetrieb/Frauen_Juniorinnen/Saison_2026_2027/08042026_Uebersicht_Spielbetrieb_FMA.pdf",
      "q": "sfv"
    },
    {
      "id": "dokument-14",
      "aktiv": true,
      "g": "nach",
      "titel": "Spielbericht Online – Anleitung für Schiedsrichter",
      "sub": "Arbeiten nach dem Spiel und Freigabe. Nicht die Vereinsanleitung, sondern unsere.",
      "href": "https://www.sfv-online.de/fileadmin/content/PDFs/DFBnet/Spielbericht_Online/Spielbericht_Online_Anleitung_Schiedsrichter.pdf",
      "q": "sfv"
    },
    {
      "id": "dokument-15",
      "aktiv": true,
      "g": "nach",
      "titel": "Reisekostenabrechnung SFV",
      "sub": "Das Formular für Einsätze auf Landesebene.",
      "href": "https://www.sfv-online.de/fileadmin/content/PDFs/Schiedsrichter/SR-Abrechnung_SFV_formularneu.pdf",
      "q": "sfv"
    },
    {
      "id": "dokument-16",
      "aktiv": true,
      "g": "nach",
      "titel": "Finanzordnung des SFV",
      "sub": "Entschädigungssätze aller Landesklassen und die Reisekostenregeln (§ 8, § 13). Auch: bei Spielausfall gibt es 50 Prozent.",
      "href": "https://www.sfv-online.de/fileadmin/content/PDFs/Satzung_Ordnungen/07312025_Finanzordnung.pdf",
      "q": "sfv"
    },
    {
      "id": "dokument-17",
      "aktiv": true,
      "g": "vorfall",
      "titel": "Handlungsempfehlungen bei Diskriminierung",
      "sub": "Was zu tun ist, wenn es von Spielern oder von den Zuschauern kommt – und was in den Sonderbericht gehört. Meldeadresse: fairness@sfv-online.de",
      "href": "https://www.sfv-online.de/fileadmin/content/PDFs/Sicherheit/08312021_Handlungsempfehlungen.pdf",
      "q": "sfv"
    },
    {
      "id": "dokument-18",
      "aktiv": true,
      "g": "vorfall",
      "titel": "Vorlage Sonderbericht",
      "sub": "Wer hat was gegen wen gesagt oder getan, wo stand die Person, was hast du veranlasst. Word-Datei – wird heruntergeladen, nicht angezeigt.",
      "href": "https://www.sfv-online.de/fileadmin/content/PDFs/Schiedsrichter/02202024_vorlage_sonderbericht.docx",
      "q": "sfv"
    },
    {
      "id": "dokument-19",
      "aktiv": true,
      "g": "vorfall",
      "titel": "Meldeformular Gewalt und Rassismus",
      "sub": "Sofortmeldung an den Verband.",
      "href": "https://www.sfv-online.de/fileadmin/content/PDFs/Sicherheit/sofortinfo_gewalt_rassismus.pdf",
      "q": "sfv"
    },
    {
      "id": "dokument-20",
      "aktiv": true,
      "g": "vorfall",
      "titel": "Umgang mit Diskriminierung und Gewalt",
      "sub": "Die Handreichung des Stadtverbands dazu.",
      "href": "https://www.svf-dresden.de/dokumente/handlungsempfehlungen-zum-umgang-mit-diskriminierung-und-gewalt/",
      "q": "svfd"
    },
    {
      "id": "dokument-21",
      "aktiv": true,
      "g": "lernen",
      "titel": "Qualifikationsrichtlinie Schiedsrichter 2026/27",
      "sub": "Was für welche Spielklasse verlangt wird.",
      "href": "https://www.sfv-online.de/fileadmin/content/PDFs/Schiedsrichter/Saison_2025_2026/Quali-RL_26_27.pdf",
      "q": "sfv"
    },
    {
      "id": "dokument-22",
      "aktiv": true,
      "g": "lernen",
      "titel": "Rahmenterminplan Junioren 2026/27",
      "sub": "Spielfreie Wochenenden, Pokalrunden und Staffeltermine.",
      "href": "https://www.sfv-online.de/fileadmin/content/PDFs/Spielbetrieb/Junioren/Saison_2026_2027/04202026_rtp_junioren.pdf",
      "q": "sfv"
    },
    {
      "id": "dokument-23",
      "aktiv": true,
      "g": "lernen",
      "titel": "DFB-Regelheft 2026/27",
      "sub": "Die vollständigen Fußball-Regeln, herausgegeben vom DFB – die Quelle hinter unserer Kurzübersicht.",
      "href": "https://assets.dfb.de/uploads/000/336/376/original_REGELHEFT_SCHIRIS_2026_27_GESAMT_web.pdf?1784206737",
      "q": "dfb"
    }
  ]
};

/**
 * Ausgangsstand der Startseiten-Motive.
 *
 * Alle Adressen sind leer, und das ist Absicht: solange die Redaktion
 * nichts hochgeladen hat, gilt genau das, was heute schon gilt - das
 * ausgelieferte SVG aus BILDER in verein.config.js, beziehungsweise das
 * dort hinterlegte Foto. Dieser Bereich nimmt nichts weg, er legt nur
 * eine Ebene darueber.
 *
 * Auch "alt" ist ueberall leer. Die Motive schmuecken die Startseite,
 * sie tragen keine Information - fuer solche Bilder ist alt="" die
 * richtige Angabe, kein Versaeumnis.
 */
export const BILDER_STANDARD = {
  "schemaVersion": 1,
  "motive": {
    "aufmacher": { "url": "", "alt": "" },
    "schiriWerden": { "url": "", "alt": "" },
    "quiz": { "url": "", "alt": "" },
    "spesen": { "url": "", "alt": "" },
    "vorlagen": { "url": "", "alt": "" },
    "unterlagen": { "url": "", "alt": "" },
    "melden": { "url": "", "alt": "" }
  }
};
