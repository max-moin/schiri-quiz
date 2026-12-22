// Schiri-Quiz: Composition Root
//
// Diese Datei verdrahtet ausschließlich die fachlichen Module. Neue
// Produktlogik gehört in src/core, src/ui oder src/features und wird hier
// nur noch konfiguriert. So bleibt der Einstieg klein und überprüfbar.

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const { freitextStatus, schwierigkeitSterne } = SchiriQuizUtils;
const { erstelleSessionSpeicher } = SchiriQuizSessionStore;
const { baueVideoEinbettungModal } = SchiriQuizVideoPlayer;
const { initialisiereMaskierteFelder, verbindeSichtbarkeit, verdecke } = SchiriQuizMaskedInputs;
const { baueVorlesenButton, stoppeVorlesen } = SchiriQuizTextToSpeech;
const { erstelleErklaerungsDialog } = SchiriQuizExplanationDialog;
const { erstelleFragenElemente } = SchiriQuizQuestionElements;
const { erstelleGastmodus } = SchiriQuizGuestMode;
const { erstelleFreitextAntworten } = SchiriQuizFreetextAnswers;
const { erstelleEntscheidungsAntworten } = SchiriQuizDecisionAnswers;
const { erstelleFlexibleAntworten } = SchiriQuizFlexibleAnswers;
const { erstelleHistorienModus } = SchiriQuizHistoryMode;
const { erstelleWochenQuiz } = SchiriQuizWeeklyQuiz;
const { erstelleZugang } = SchiriQuizAccess;
const { montiereQuizVerlassen } = SchiriQuizVerlassenDialog;
const { erstelleFrageMeldung } = SchiriQuizFrageMeldung;

const mitgliedSession = erstelleSessionSpeicher("schiriQuizSession", {
  dauerhafterSchluessel: "schiriQuizGemerktesGeraet",
});
const kennungSession = erstelleSessionSpeicher("schiriQuizVereinskennung", {
  altesRohformatLesen: true,
});
const fehlerHinweis = document.getElementById("fehler-hinweis");
const zugang = { schiedsrichterId: null, pin: null };
const getZugang = () => ({ ...zugang });
const setZugang = (neu) => Object.assign(zugang, neu);
const quizJoker = SchiriQuizJoker.erstelleQuizJoker({ sb, getZugang });
const wochenRpc = quizJoker.wochenRpc;

function zeigeFehler(text) {
  fehlerHinweis.textContent = text;
  fehlerHinweis.hidden = false;
}

function versteckeFehler() {
  fehlerHinweis.hidden = true;
}

const frageAnsicht = erstelleFragenElemente({ schwierigkeitSterne });
let historieController;
let wochenQuiz;
let zugangController;

const erklaerungsDialog = erstelleErklaerungsDialog({
  getZugang,
  vorHistorieErklaerung: () => historieController?.stoppeAutoTimer(),
});
// Bei der Loesung stehen zwei Knoepfe nebeneinander: "Warum?" und "Passt
// was nicht?". Beide baut ab hier dieselbe Funktion - dadurch bekommt jede
// Antwortart den Melde-Knopf, ohne eine Zeile davon zu wissen, und er kann
// nicht versehentlich an einer offenen Frage landen (src/features/frage-melden.js).
const frageMeldung = erstelleFrageMeldung({ sb, getZugang });
const baueWarumButton = (frageId, istHistorie) =>
  frageMeldung.baueLoesungsAktionen(erklaerungsDialog.baueWarumButton(frageId, istHistorie), frageId, istHistorie);

const freitext = erstelleFreitextAntworten({
  quizJoker,
  getZugang,
  zeigeFehler,
  versteckeFehler,
  frageAnsicht,
  baueVideoEinbettungModal,
  baueVorlesenButton,
  baueWarumButton,
  freitextStatus,
  vorWochenantwort: (frageId) => wochenQuiz.pruefeFrageAktuell(frageId),
  beiWochenfrageBeantwortet: (frageId) => wochenQuiz.registriereBeantwortung(frageId),
});

const entscheidung = erstelleEntscheidungsAntworten({
  quizJoker,
  getZugang,
  zeigeFehler,
  versteckeFehler,
  frageAnsicht,
  baueVideoEinbettungModal,
  baueVorlesenButton,
  baueWarumButton,
  vorWochenantwort: (frageId) => wochenQuiz.pruefeFrageAktuell(frageId),
  beiWochenfrageBeantwortet: (frageId) => wochenQuiz.registriereBeantwortung(frageId),
});

const flexibel = erstelleFlexibleAntworten({
  sb: wochenRpc,
  quizJoker,
  getZugang,
  zeigeFehler,
  versteckeFehler,
  frageAnsicht,
  baueVideoEinbettungModal,
  baueVorlesenButton,
  baueWarumButton,
  vorWochenantwort: (frageId) => wochenQuiz.pruefeFrageAktuell(frageId),
  beiWochenfrageBeantwortet: (frageId) => wochenQuiz.registriereBeantwortung(frageId),
});

historieController = erstelleHistorienModus({
  sb,
  getZugang,
  zeigeFehler,
  versteckeFehler,
  frageAnsicht,
  freitext,
  baueVorlesenButton,
  stoppeVorlesen,
  baueWarumButton,
});

wochenQuiz = erstelleWochenQuiz({
  sb: wochenRpc,
  quizJoker,
  getZugang,
  zeigeFehler,
  versteckeFehler,
  frageAnsicht,
  freitext,
  entscheidung,
  flexibel,
  baueVideoEinbettungModal,
  baueVorlesenButton,
  baueWarumButton,
  beiQuizFertig: () => historieController.zeigeStartButton(),
});

const gastController = erstelleGastmodus({
  sb,
  zeigeFehler,
  versteckeFehler,
  loeseOptionenAuf: frageAnsicht.loeseOptionenAuf,
  beiVerlassen: () => void zugangController.behandleGastVerlassen(),
});

zugangController = erstelleZugang({
  sb,
  mitgliedSession,
  kennungSession,
  gastController,
  zeigeFehler,
  versteckeFehler,
  verdecke,
  initialisiereMaskierteFelder,
  verbindeSichtbarkeit,
  setZugang,
  beiAngemeldet: async () => {
    // Erst wissen, was diese Person schon gemeldet hat - sonst steht die
    // Marke "Gemeldet" an keiner Frage und dieselbe Sache kommt dreimal.
    void frageMeldung.ladeEigeneMeldungen();
    await wochenQuiz.ladeFragenUndAntworten();
    if (
      window.location.hash === "#ueben" &&
      document.getElementById("historie-start-button")?.hidden === false
    ) {
      // Auch ein direkt eingegebener Hash darf die Wochenquiz-Sperre nicht
      // umgehen. Der Startknopf wird erst nach Abschluss freigegeben.
      historieController.betreteUebenModus();
    }
  },
});

// Eine Frage pro Bildschirm mit Fragenleiste und fester Aktionsleiste.
SchiriQuizEinzelansicht.erstelleEinzelansicht({ istBeantwortet: (id) => wochenQuiz.istBeantwortet(id) });
SchiriQuizHilfemenue.montiereHilfemenue();
void zugangController.start();
montiereQuizVerlassen();
// Dieselbe optionale Seitenhilfe wie auf den Vereinsseiten, ohne zweite
// Anmeldung oder Eingriff in den Quiz-Antwortweg.
void import('./src/ui/seitenhilfe.js').then(({ montiereSeitenhilfe }) =>
  montiereSeitenhilfe({ anmeldung: { lesen: () => ({ id: getZugang().schiedsrichterId || mitgliedSession.lesen()?.id || null }) } }));
