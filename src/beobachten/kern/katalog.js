// Beobachten · Katalog.
// Live-Raster = Szenentypen (was ist passiert?). Aspekte (worauf bezieht sich
// meine Einschätzung?) kommen danach optional. „bereich“ ordnet jeden Eintrag
// einem Abschnitt des Beobachtungsbogens zu, nur zum Sortieren in der
// Nachbesprechung, nie für Punkte.

export const KATALOG_VERSION = "2026-12-21";

export const EINSCHAETZUNGEN = Object.freeze([
  { id: "stark", wort: "Stark", zeichen: "✓" },
  { id: "lernpunkt", wort: "Lernpunkt", zeichen: "↗" },
  { id: "unklar", wort: "Unklar", zeichen: "?" },
]);

export const BEREICHE = Object.freeze([
  { id: "schluesselszene", wort: "Schlüsselszenen" },
  { id: "spielleitung", wort: "Spielleitung" },
  { id: "disziplin", wort: "Disziplinarkontrolle" },
  { id: "auftreten", wort: "Auftreten" },
  { id: "fitness_position", wort: "Fitness und Position" },
  { id: "teamarbeit", wort: "Teamarbeit" },
]);

export const ROLLEN = Object.freeze([
  { id: "sr", kurz: "SR", wort: "Schiedsrichter", profil: "sr" },
  { id: "sra1", kurz: "SRA 1", wort: "Assistent 1", profil: "sra" },
  { id: "sra2", kurz: "SRA 2", wort: "Assistent 2", profil: "sra" },
]);

// Reihenfolge = feste Plätze im 2 × 3-Raster (oben links nach unten rechts).
// Nie nach Häufigkeit umsortieren.
export const PROFILE = Object.freeze({
  sr: {
    szenen: [
      { id: "zweikampf", wort: "Foul / Zweikampf", bereich: "spielleitung", details: ["Pfiff", "Weitergespielt", "Handspiel", "Simulation"] },
      { id: "vorteil", wort: "Vorteil", bereich: "spielleitung", details: ["Laufen lassen", "Zurückgeholt", "Abgepfiffen"] },
      { id: "karte", wort: "Karte / Ansprache", bereich: "disziplin", details: ["Ansprache", "Gelb", "Gelb-Rot", "Rot", "Zeitstrafe"] },
      { id: "fortsetzung", wort: "Spielfortsetzung", bereich: "spielleitung", details: ["Freistoß", "Strafstoß", "Einwurf", "Eckstoß", "Abstoß", "Schiedsrichterball"] },
      { id: "konflikt", wort: "Rudel / Konflikt", bereich: "auftreten", details: ["Rudelbildung", "Bank / Trainer", "Zuschauer"] },
      { id: "tor", wort: "Tor / Strafstoß", bereich: "schluesselszene", details: ["Tor gegeben", "Tor nicht gegeben", "Strafstoß gegeben", "Strafstoß nicht gegeben", "Feldverweis"] },
    ],
    aspekte: [
      { id: "position", wort: "Position", bereich: "fitness_position" },
      { id: "auftreten", wort: "Auftreten", bereich: "auftreten" },
      { id: "fitness", wort: "Laufarbeit", bereich: "fitness_position" },
    ],
  },
  sra: {
    szenen: [
      { id: "abseits", wort: "Abseits", bereich: "teamarbeit", details: ["Fahne", "Weiterlaufen lassen", "Abwarten"] },
      { id: "foul_nah", wort: "Foul in Nähe", bereich: "teamarbeit", details: ["Fahne", "Signal", "Nichts angezeigt"] },
      { id: "aus_tor", wort: "Aus / Tor", bereich: "teamarbeit", details: ["Seitenaus", "Toraus", "Ball im Tor"] },
      { id: "fortsetzung_sra", wort: "Spielfortsetzung", bereich: "teamarbeit", details: ["Einwurf", "Eckstoß", "Abstoß", "Strafstoß-Linie"] },
      { id: "zusammenarbeit", wort: "Zusammenarbeit", bereich: "teamarbeit", details: ["Blickkontakt", "Zeichen", "Wechsel"] },
      { id: "disziplin_sra", wort: "Disziplin-Hilfe", bereich: "disziplin", details: ["Rudel", "Bank", "Hinweis an SR"] },
    ],
    aspekte: [
      { id: "linie", wort: "Auf der Linie", bereich: "fitness_position" },
      { id: "fahne", wort: "Fahnentechnik", bereich: "teamarbeit" },
      { id: "auftreten", wort: "Auftreten", bereich: "auftreten" },
    ],
  },
});

// Neutrale Spielereignisse: Kontext, keine Bewertung. Dienen auch als
// gemeinsame Zeitanker, wenn mehrere Personen dasselbe Spiel beobachten.
export const SPIELEREIGNISSE = Object.freeze([
  { id: "tor_heim", wort: "Tor Heim" },
  { id: "tor_gast", wort: "Tor Gast" },
  { id: "gelb", wort: "Gelb" },
  { id: "gelbrot", wort: "Gelb-Rot" },
  { id: "rot", wort: "Rot" },
  { id: "hitzig", wort: "Spiel wird hitzig" },
  { id: "ruhig", wort: "Spiel beruhigt sich" },
]);

export const rolle = (id) => ROLLEN.find((r) => r.id === id) || null;
export const profilFuer = (rollenId) => PROFILE[rolle(rollenId)?.profil] || null;

export function szene(rollenId, szenenId) {
  return profilFuer(rollenId)?.szenen.find((s) => s.id === szenenId) || null;
}

export function aspekt(rollenId, aspektId) {
  return profilFuer(rollenId)?.aspekte.find((a) => a.id === aspektId) || null;
}

export const einschaetzung = (id) => EINSCHAETZUNGEN.find((e) => e.id === id) || null;
export const spielereignis = (id) => SPIELEREIGNISSE.find((e) => e.id === id) || null;
