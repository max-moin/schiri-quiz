// Hilfe-Knopf für Seiten mit eigenem Gesicht (Hausregeltest, Szenencheck,
// Umfrage). Sie laden seite.js nicht und zeichnen ihren Inhalt selbst neu,
// deshalb sitzt der Knopf im Seitenkopf.
import { montiereSeitenhilfe } from "../ui/seitenhilfe.js";
montiereSeitenhilfe({ anmeldung: null, halter: document.querySelector("[data-hilfe-halter]") });
