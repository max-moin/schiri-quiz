// Fachbegriffe für die Auswahl. IDs sind versioniert; Labels dürfen sich ändern.
const eintraege = [
  ["vergehen", "Ort des Vergehens", "Ort des Fouls", "Ort des Foulspiels", "Vergehensort", "Foulort", "dort, wo das Foul passiert ist"],
  ["abseits_eingriff", "Ort des aktiven Eingreifens", "Ort des Abseitsvergehens", "wo der Spieler aktiv eingreift"],
  ["abseits_abspiel", "Position des Spielers bei Ballabgabe", "Position bei Abspiel"],
  ["ball_unterbrechung", "Ballort bei der Unterbrechung", "Wo der Ball bei der Unterbrechung war"],
  ["ball_zuletzt", "Ort der letzten Ballberührung", "Wo der Ball zuletzt gespielt wurde"],
  ["einwurf", "Wo der Ball die Seitenlinie überquert hat", "Wo der Ball bei diesem Einwurf das Spielfeld verlassen hat"],
  ["grenzlinie", "Nächster Punkt auf der Begrenzungslinie", "Nächstgelegener Punkt der Begrenzungslinie"],
  ["torraumlinie", "Nächster Punkt auf der Torraumlinie parallel zur Torlinie", "Torraumlinie"],
  ["torraum", "Beliebiger Punkt im Torraum", "Im Torraum"],
  ["strafstossmarke", "Strafstoßmarke", "Elfmeterpunkt", "am Elfmeterpunkt"],
  ["mittelpunkt", "Mittelpunkt", "Anstoßpunkt"],
  ["eckbereich", "Nächstgelegener Eckbereich", "Eckbereich an der nächstgelegenen Eckfahne"],
  ["sr_ball_strafraum", "Im Strafraum beim Torhüter"],
];

const PRAEFIX = "ort:v1:";
const norm = wert => typeof wert === "string"
  ? wert.normalize("NFC").trim().toLocaleLowerCase("de-DE").replace(/[.!?]+$/, "").replace(/\s+/g, " ")
  : "";
const katalog = new Map(eintraege.map(([id, label]) => [id, label]));
const alias = new Map(eintraege.flatMap(([id, ...labels]) => labels.map(wert => [norm(wert), id])));

export function ausfuehrungsortId(wert) {
  if (typeof wert !== "string") return null;
  const id = wert.startsWith(PRAEFIX) ? wert.slice(PRAEFIX.length) : alias.get(norm(wert));
  return katalog.has(id) ? id : null;
}

export function ausfuehrungsortLabel(wert) {
  return katalog.get(ausfuehrungsortId(wert)) ?? wert;
}

// null bedeutet explizit Altdaten, nicht „unsicher — großzügig akzeptieren“.
export function pruefeAuswahlOrt(gegeben, erwartet) {
  if (typeof erwartet !== "string" || !erwartet.startsWith(PRAEFIX)) return null;
  const richtigeId = ausfuehrungsortId(erwartet);
  return richtigeId !== null && ausfuehrungsortId(gegeben) === richtigeId;
}

// Die Liste folgt der REGELNUMMER, nicht der richtigen Fortsetzung, dem
// ausgewählten Knopf oder der richtigen Orts-ID. Sie behält dadurch dieselben
// Auswahlmöglichkeiten, selbst wenn man zunächst eine falsche Fortsetzung wählt.
const grundlage = ["vergehen", "ball_unterbrechung", "ball_zuletzt"];
const profile = {
  3: [...grundlage, "grenzlinie", "strafstossmarke"],
  8: ["mittelpunkt", "ball_unterbrechung", "ball_zuletzt", "sr_ball_strafraum", "vergehen"],
  11: ["abseits_eingriff", "abseits_abspiel", "ball_unterbrechung", "ball_zuletzt", "torraumlinie"],
  12: [...grundlage, "grenzlinie", "torraumlinie", "torraum", "strafstossmarke", "eckbereich"],
  13: [...grundlage, "grenzlinie", "torraumlinie", "torraum", "strafstossmarke"],
  14: ["strafstossmarke", ...grundlage, "torraumlinie"],
  15: ["einwurf", ...grundlage, "grenzlinie"],
  16: ["torraum", "torraumlinie", "eckbereich", ...grundlage],
  17: ["eckbereich", "torraum", "torraumlinie", ...grundlage],
};

export function ortsauswahlFuerRegel(regel) {
  const ids = Object.hasOwn(profile, regel) ? profile[regel] : [...katalog.keys()];
  return ids.map(id => ({ id: PRAEFIX + id, label: katalog.get(id) }));
}
