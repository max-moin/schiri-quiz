# ============================================================
#  UI-Pruefung: Datenzustaende (gemockte Server-Antworten)
# ============================================================
#  Die Pruefung spricht NIE mit der echten Datenbank. Jeder Aufruf von
#  /rest/v1/rpc/<name> wird im Browser abgefangen und mit den Daten aus
#  diesem Modul beantwortet (unbekannte Namen -> leere Liste []).
#
#  Ein Zustand = ein Name, eine Sitzung (oder keine) und ein Woerterbuch
#  RPC-Name -> Antwort. Neuen Zustand anlegen: unten in ZUSTAENDE
#  eintragen; pruefen.py --zustaende <name> waehlt ihn aus.
#
#  Die Termine liegen relativ zu "heute", damit Fristen, "laeuft gerade"
#  und "vergangen" bei jedem Lauf dieselbe Lage zeigen.
# ============================================================
from datetime import date, timedelta

heute = date.today()
d = lambda n: (heute + timedelta(days=n)).isoformat()
TERMINE = [
 {"id":"t1","titel":"Soccer-Golf-Event","datum":d(22),"beginn_zeit":"12:00:00","ende_zeit":"15:00:00","ort":"Ottendorf-Okrilla","art":"event","pflicht":False,
  "rueckmeldung_bis":d(-1),"rueckmeldung_erforderlich":True,"vergangen":False,"mein_status":None,"mein_grund":None,"mein_kommentar":None,"zusagen":3,"absagen":1,
  "eigener_verein":True,"termin_verein_id":"v","termin_verein_name":"FV","laeuft":False,"rueckmeldefrist_abgelaufen":True,"zusage_moeglich":False,"absage_moeglich":True,"beschreibung":None},
 {"id":"t2","titel":"SR-Treff 10/26","datum":d(17),"beginn_zeit":"18:00:00","ende_zeit":"19:30:00","ort":"Vereinsraum","art":"treff","pflicht":True,
  "rueckmeldung_bis":None,"rueckmeldung_erforderlich":True,"vergangen":False,"mein_status":None,"mein_grund":None,"mein_kommentar":None,"zusagen":2,"absagen":0,
  "eigener_verein":True,"termin_verein_id":"v","termin_verein_name":"FV","laeuft":False,"rueckmeldefrist_abgelaufen":False,"zusage_moeglich":True,"absage_moeglich":True,"beschreibung":None},
 {"id":"t3","titel":"Obmann Treff","datum":heute.isoformat(),"beginn_zeit":"00:01:00","ende_zeit":"23:58:00","ort":"Jägerpark","art":"sonstiges","pflicht":False,
  "rueckmeldung_bis":None,"rueckmeldung_erforderlich":True,"vergangen":False,"mein_status":None,"mein_grund":None,"mein_kommentar":None,"zusagen":0,"absagen":0,
  "eigener_verein":True,"termin_verein_id":"v","termin_verein_name":"FV","laeuft":True,"rueckmeldefrist_abgelaufen":False,"zusage_moeglich":False,"absage_moeglich":False,"beschreibung":None},
 {"id":"t4","titel":"Regellehrabend","datum":d(-3),"beginn_zeit":"18:00:00","ende_zeit":"20:00:00","ort":"JOYNEXT Arena","art":"lehrabend","pflicht":True,
  "rueckmeldung_bis":None,"rueckmeldung_erforderlich":True,"vergangen":True,"mein_status":"zu","mein_grund":None,"mein_kommentar":None,"zusagen":5,"absagen":1,
  "eigener_verein":True,"termin_verein_id":"v","termin_verein_name":"FV","laeuft":False,"rueckmeldefrist_abgelaufen":False,"zusage_moeglich":False,"absage_moeglich":False,"beschreibung":None},
]
FINDUNGEN = [{"id":"f1","titel":"Termin für den Weihnachtstreff","beschreibung":"Welcher Abend passt?","antwort_bis":d(-2),"status":"offen","gewaehlter_vorschlag":None,
  "erstellt_am":d(-10),"frist_abgelaufen":True,"vorschlaege":[{"id":"v1","datum":d(60),"beginn_zeit":"18:00:00","ort":None,"position":1,"meine_antwort":"ja","ja":4,"vielleicht":1,"nein":0},
  {"id":"v2","datum":d(62),"beginn_zeit":"18:00:00","ort":None,"position":2,"meine_antwort":None,"ja":2,"vielleicht":0,"nein":2}]}]
MELDUNGEN = [{"meldung_id":"m1","frage_id":"q","frage_nummer":3,"frage_text":"Ein Verteidiger spielt den Ball absichtlich mit der Hand ...","runde_bezeichnung":"KW 38","status":"erledigt",
  "anzahl_eintraege":1,"erstellt_am":d(-4)+"T10:00:00Z","aktualisiert_am":heute.isoformat()+"T08:00:00Z",
  "eintraege":[{"id":"e1","kategorie":"loesung","text":"Ich glaube, die Lösung ist falsch – es müsste indirekter Freistoß sein.","status":"erledigt","erledigt":True,
  "rueckmeldung_obmann":"Danke, du hast recht. Die Lösung ist korrigiert und deine Antwort zählt jetzt als richtig.","rueckmeldung_am":heute.isoformat()+"T08:00:00Z","rueckmeldung_neu":True,"erstellt_am":d(-4)+"T10:00:00Z"}]}]
_FV = {"medium":"text","antworttyp":"freitext","begruendung":"","beleg":"","rueckmeldung_obmann":None,"uebernommene_frage_id":None,
  "erstellt_am":d(-3)+"T10:00:00Z","aktualisiert_am":d(-1)+"T10:00:00Z"}
VORSCHLAEGE = [
 {**_FV,"id":"00000000-0000-4000-8000-000000000001","status":"angenommen","frage_text":"Kann nach einer Gelb-Roten Karte noch eine Rote Karte gegeben werden?",
  "rueckmeldung_obmann":"Ja. Auch nach dem Platzverweis kann ein weiteres Vergehen gemeldet werden."},
 {**_FV,"id":"00000000-0000-4000-8000-000000000002","status":"angenommen","uebernommene_frage_id":"q1","frage_text":"Darf der Torwart den Ball nach einem Einwurf vom Mitspieler aufnehmen?"},
 {**_FV,"id":"00000000-0000-4000-8000-000000000003","status":"eingereicht","frage_text":"In meinem Spiel lief ein Auswechselspieler auf den Platz und hat den Ball weggeschossen. War Gelb richtig?"}]
ANTWORTEN = {"oeffentliche_termine_alle":[], "termine_fuer_schiri_v2":TERMINE, "terminfindungen_fuer_schiri":FINDUNGEN, "meine_termin_vorschlaege":[],
  "meine_frage_meldungen":MELDUNGEN, "schiri_anfragen_liste":[], "schiri_prozess_liste":[], "schiri_fragenvorschlaege_liste":VORSCHLAEGE, "meine_neuen_antworten":1,
  "schiri_anfragen_als_gesehen_markieren":None, "meine_antworten_gelesen":1, "oeffentliche_termine":[]}

# Quiz-Statistik und Sammlung (24.12.2026): Ohne diese Daten blieben beide
# Seiten in der Pruefung leer und Farbfehler im Dunkelmodus unsichtbar.
# (Alter der Woche in Wochen, richtig, Rueckfrage offen, falsch); je 5 Fragen.
_STAND = [(0,2,0,1),(1,0,0,0),(2,4,0,1),(3,5,0,0),(4,2,1,2),(5,3,0,2),(6,0,0,0),(7,4,0,1),(8,1,0,4),(9,3,0,2)]
_montag = heute - timedelta(days=heute.weekday())
def _woche(alter):
    start = _montag - timedelta(weeks=alter)
    return start, start + timedelta(days=7)
def _name(alter):
    start, ende = _woche(alter)
    return f"{start:%d.%m.}-{ende:%d.%m.%Y}"
ANTWORTEN["meine_quiz_statistik"] = [
  {"runde_id":f"r{a}","bezeichnung":_name(a),"ist_aktuelle_runde":a==0,"fragen_gesamt":5,"beantwortet":r+n+f,"richtig":r,"nachbessern":n,"falsch":f}
  for a, r, n, f in _STAND]
ANTWORTEN["meine_quizwochen_fragen"] = [
  {"medium":"text","frage_text":"Wie weit ist die Strafstoßmarke von der Torlinie entfernt?","status":"richtig"},
  {"medium":"video","frage_text":"","status":"falsch"},
  {"medium":"text","frage_text":"Ein Spieler schießt den Ball absichtlich an den Arm des Gegners. Entscheidung und Begründung?","status":"nachbessern"},
  {"medium":"bild","frage_text":"","status":"offen"}]
ANTWORTEN["meine_wochenserie_mit_joker"] = {"jetzt":heute.isoformat()+"T12:00:00Z",
  "wochen":[{"runde_id":f"r{a}","bezeichnung":_name(a),"startet_am":_woche(a)[0].isoformat()+"T00:00:00Z","endet_am":_woche(a)[1].isoformat()+"T00:00:00Z",
    "retten_bis":(_woche(a)[1]+timedelta(days=7)).isoformat()+"T00:00:00Z","fragen_gesamt":5,"beantwortet":r+f,"uebung_richtig":2 if a==1 else 0,"joker_gerettet":False}
    for a, r, n, f in _STAND],
  "joker":[],"belohnungen":{"bestand":{"serienjoker":1,"zweiter-versuch":2},"boxen":[{"id":"b1","quelle":"4 vollständige Quizwochen"}]}}
ANTWORTEN["meine_sammelstatistik"] = {"version":1,"treffer":24,"vorschlaege":1,"regeln":{"3":10,"11":4,"12":7,"14":2},
  "wochen_richtig":{f"r{a}":r for a, r, n, f in _STAND}}

FRAGEN = [
 {"id":"f1","frage_text":"Ein Spieler schießt den Ball absichtlich an den Arm des Gegners. Entscheidung und Begründung?","antworttyp":"freitext","typ":"freitext","medium":"text","frage_nummer":1,"position":1},
 {"id":"f2","frage_text":"Wie weit ist die Strafstoßmarke von der Torlinie entfernt?","antworttyp":"zahl","typ":"multiple_choice","medium":"text","frage_nummer":2,"position":2,"zahl_einheiten":[{"einheit":"m"},{"einheit":"Yards"}]},
 {"id":"f3","frage_text":"Der Torwart verlässt vor dem Strafstoß die Linie, der Ball geht daneben. Entscheidung?","antworttyp":"entscheidung","typ":"multiple_choice","medium":"text","frage_nummer":3,"position":3,
  "fordert_fortsetzung":True,"fordert_fortsetzung_fuer":True,"fordert_fortsetzung_ort":True,"fordert_strafe":True,"fordert_strafe_mannschaft":True,"fordert_strafe_rolle":False,"fordert_strafe_nummer":False,"zeigt_trikotfarben":False},
]

SITZUNG = {"id": "s1", "pin": "1234", "name": "Max M.", "kennung": "x"}

ZUSTAENDE = {
    # Niemand angemeldet: oeffentliche Seiten, Anmeldemasken.
    "abgemeldet": {
        "sitzung": None,
        "rpc": {"oeffentliche_termine": [], "oeffentliche_termine_alle": []},
    },
    # Angemeldeter Schiri mit allem, was Seiten gern zeigen: Frist
    # abgelaufen, Termin laeuft, neue Antwort vom Obmann, drei Fragen.
    "angemeldet": {
        "sitzung": SITZUNG,
        "rpc": {**ANTWORTEN, "wochen_fragen_v2": FRAGEN, "meine_antworten_v2": []},
    },
    # Wie "angemeldet", aber Spesenrechner und Regeluebersicht freigeschaltet
    # (live sind sie derzeit gesperrt) - damit man sie ueberhaupt pruefen kann.
    "freigeschaltet": {
        "sitzung": SITZUNG,
        "rpc": {**ANTWORTEN, "wochen_fragen_v2": FRAGEN, "meine_antworten_v2": []},
        "rest": {"website_funktionsfreigaben": [{"spesen_aktiv": True, "regeln_aktiv": True}]},
    },
}
