// ============================================================
//  Blickfeld: Wo steht eine Person in der Testphase?
// ------------------------------------------------------------
//  Ablauf (docs/konzept-tagesspiel-vereinfachung-uhr.md):
//    1. Ausgangswert: an drei Tagen alle drei Teile.
//    2. Training: vier Wochen (28 Tage) lang dreimal pro Woche Teil 3.
//    3. Abschluss: wieder an drei Tagen alle drei Teile.
//  Gerechnet wird nur aus den gespeicherten Durchläufen. Ein Tag zählt,
//  sobald an ihm jeder Teil mindestens einmal fertig wurde.
// ============================================================

export const TAGE_MESSUNG = 3;
export const TRAININGSTAGE = 28;
export const PRO_WOCHE = 3;

const TAG_MS = 86400000;
const tagVon = (zeit) => {
  const d = new Date(zeit);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const alsDatum = (tag) => new Date(`${tag}T12:00:00`);
const wochenbeginn = (datum) => {
  const d = new Date(datum.getFullYear(), datum.getMonth(), datum.getDate(), 12);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return tagVon(d);
};

/** Tage (aufsteigend), an denen alle drei Teile fertig wurden, ab einem Starttag. */
function volleTage(zeilen, abTag = "") {
  const teile = new Map();
  for (const z of zeilen) {
    const tag = tagVon(z.erstellt_am);
    if (tag < abTag) continue;
    if (!teile.has(tag)) teile.set(tag, new Set());
    teile.get(tag).add(Number(z.teil));
  }
  return [...teile].filter(([, t]) => t.size === 3).map(([tag]) => tag).sort();
}

function fehlendHeute(zeilen, heute) {
  const tag = tagVon(heute);
  const da = new Set(zeilen.filter((z) => tagVon(z.erstellt_am) === tag).map((z) => Number(z.teil)));
  return [1, 2, 3].filter((t) => !da.has(t));
}

export function studienstand(zeilen, heute = new Date()) {
  const ausgang = volleTage(zeilen);
  const offen = fehlendHeute(zeilen, heute);
  if (ausgang.length < TAGE_MESSUNG) {
    return { phase: "ausgang", erledigt: ausgang.length, ziel: TAGE_MESSUNG, heuteOffen: offen };
  }
  const trainingStart = alsDatum(ausgang[TAGE_MESSUNG - 1]).getTime() + TAG_MS;
  const trainingEnde = trainingStart + TRAININGSTAGE * TAG_MS;
  const heuteTag = tagVon(heute);
  if (heuteTag < tagVon(trainingEnde)) {
    const woche = wochenbeginn(heute);
    const ab = tagVon(Math.max(alsDatum(woche).getTime(), trainingStart));
    const dieseWoche = zeilen.filter((z) => Number(z.teil) === 3 && tagVon(z.erstellt_am) >= ab).length;
    return {
      phase: "training",
      tag: Math.max(1, Math.round((alsDatum(heuteTag).getTime() - trainingStart) / TAG_MS) + 1),
      woche: Math.min(4, Math.ceil(Math.max(1, Math.round((alsDatum(heuteTag).getTime() - trainingStart) / TAG_MS) + 1) / 7)),
      von: TRAININGSTAGE,
      dieseWoche, ziel: PRO_WOCHE, heuteTeil3: !offen.includes(3),
      abschlussAb: tagVon(trainingEnde),
    };
  }
  const abschluss = volleTage(zeilen, tagVon(trainingEnde));
  if (abschluss.length < TAGE_MESSUNG) {
    return { phase: "abschluss", erledigt: abschluss.length, ziel: TAGE_MESSUNG, heuteOffen: offen };
  }
  return { phase: "fertig" };
}

const teilListe = (l) => l.map((t) => `Teil ${t}`).join(", ").replace(/, ([^,]*)$/, " und $1");
const datumKurz = (tag) => alsDatum(tag).toLocaleDateString("de-DE", { day: "numeric", month: "numeric" });

/** Titel und ein Satz für die Anzeige über dem Test. */
export function studienText(s) {
  if (s.phase === "ausgang" || s.phase === "abschluss") {
    const name = s.phase === "ausgang" ? "Ausgangswert" : "Abschlussmessung";
    const heute = s.heuteOffen.length ? `Heute fehlt noch ${teilListe(s.heuteOffen)}.` : "Heute ist erledigt, weiter am nächsten Tag.";
    return { titel: `${name}: ${s.erledigt} von ${s.ziel} Tagen geschafft`, text: `An ${s.ziel} verschiedenen Tagen alle drei Teile. ${heute}` };
  }
  if (s.phase === "training") {
    const woche = s.dieseWoche >= s.ziel ? "Diese Woche ist geschafft." : `Diese Woche ${s.dieseWoche} von ${s.ziel}.`;
    return { titel: `Training: Tag ${Math.min(s.tag, s.von)} von ${s.von}`, text: `Dreimal pro Woche Teil 3. ${woche} Ab ${datumKurz(s.abschlussAb)} folgt die Abschlussmessung.` };
  }
  return { titel: "Testphase geschafft", text: "Danke! Du kannst weiter üben, wenn du magst. Die Umfrage zum Schluss bekommst du vom Obmann." };
}
