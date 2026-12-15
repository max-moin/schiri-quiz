import { BESCHRIFTUNGEN as bezeichnungen } from "./szenencheck-ablauf.js";
const farbcode = new Set(Object.keys(bezeichnungen));

export function antwortText(antwort) {
  if (!antwort) return "Keine Abgabe";
  if (antwort.enthaltung) return "Nicht beurteilbar";
  return antwort.text || antwort.wahl
    || [bezeichnungen[antwort.pfiff], bezeichnungen[antwort.karte]].filter(Boolean).join(" · ")
    || "Freitext abgegeben";
}

export function auswertungsdaten(zeilen, eigeneAntwort) {
  const werte = (zeilen || []).filter(z => z.antwort && Number.isSafeInteger(z.anzahl) && z.anzahl > 0);
  const gesamt = werte.reduce((n, z) => n + z.anzahl, 0);
  const sortieren = map => [...map.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, "de"));
  const istKombi = werte.some(({antwort:a}) => a.pfiff && a.karte)
    || Boolean(eigeneAntwort?.pfiff && eigeneAntwort?.karte);
  const alle = new Map(), pfiff = new Map(), karte = new Map(), enthaltungen = new Map();
  const add = (map, key, label, n, farbe, eigen) => {
    const aktuell = map.get(key);
    map.set(key, {label, farbe, eigen, n: n + (aktuell?.n || 0)});
  };
  for (const {antwort:a, anzahl:n} of werte) {
    if (a.enthaltung) {
      add(istKombi ? enthaltungen : alle, "nicht", "Nicht beurteilbar", n, "enthaltung", eigeneAntwort?.enthaltung === true);
    } else if (istKombi) {
      for (const [feld, ziel] of [["pfiff",pfiff],["karte",karte]]) {
        const code = a[feld];
        if (farbcode.has(code)) add(ziel, code, bezeichnungen[code], n, code, eigeneAntwort?.[feld] === code);
      }
    } else {
      // Fremde Freitexte werden nie zur Beschriftung der Ergebnis-Kacheln.
      const code = a.karte || a.pfiff;
      const label = a.wahl || (farbcode.has(code) ? bezeichnungen[code] : "Freitext abgegeben");
      const eigen = a.wahl ? a.wahl === eigeneAntwort?.wahl
        : code ? code === (eigeneAntwort?.karte || eigeneAntwort?.pfiff)
        : Boolean(eigeneAntwort?.text);
      add(alle, a.wahl ? "wahl:"+a.wahl : code || "text", label, n, farbcode.has(code) ? code : "option", eigen);
    }
  }
  const gruppen = istKombi
    ? [["Pfiff",sortieren(pfiff)],["Karte",sortieren(karte)],["",sortieren(enthaltungen)]].filter(([,karten]) => karten.length)
    : [["",sortieren(alle)]].filter(([,karten]) => karten.length);
  return {gesamt, gruppen};
}

export const anteil = (n, gesamt) => gesamt > 0 ? Math.round(100 * n / gesamt) : 0;
