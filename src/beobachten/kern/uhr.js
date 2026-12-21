// Beobachten · Uhr.
// Die Uhr ist ein Anker (Abschnitt, Wandzeit beim Start, Versatz), kein Sekundenzähler.
// Nach Sperren, Neuladen oder Hintergrund wird die Anzeige aus dem Anker neu berechnet.
import { abschnitt, phasenName } from "./spielformat.js";

export function starteAbschnitt(abschnittId, jetztMs) {
  return Object.freeze({ abschnitt: abschnittId, startMs: jetztMs, versatzSek: 0 });
}

export function verstrichen(anker, jetztMs) {
  if (!anker) return 0;
  if (anker.startMs === null || anker.startMs === undefined) return Math.max(0, anker.versatzSek); // angehalten
  return Math.max(0, anker.versatzSek + (jetztMs - anker.startMs) / 1000);
}

// Beim Video: Uhr mit dem Video anhalten und weiterlaufen lassen.
export const istAngehalten = (anker) => Boolean(anker) && (anker.startMs === null || anker.startMs === undefined);

export function halteAn(anker, jetztMs) {
  if (!anker || istAngehalten(anker)) return anker;
  return Object.freeze({ abschnitt: anker.abschnitt, startMs: null, versatzSek: Math.floor(verstrichen(anker, jetztMs)) });
}

export function laufWeiter(anker, jetztMs) {
  if (!istAngehalten(anker)) return anker;
  return Object.freeze({ abschnitt: anker.abschnitt, startMs: jetztMs, versatzSek: anker.versatzSek });
}

// Zeitpunkt für einen neuen Eintrag. In Pausen und vor/nach dem Spiel ohne Sekunde.
export function zeitpunkt(format, phase, anker, jetztMs) {
  if (anker && anker.abschnitt === phase && abschnitt(format, phase)) {
    return { abschnitt: phase, sek: Math.floor(verstrichen(anker, jetztMs)) };
  }
  return { abschnitt: phase, sek: null };
}

// Spielminute nach Fußball-Zählung: 0:00–0:59 ist die 1. Minute.
// Nachspielzeit gehört zum Abschnitt: 45:00 in der 1. Halbzeit ist „45+1′“.
export function minute(format, zeit) {
  if (!zeit) return { text: "Minute offen", sortier: Infinity };
  const a = abschnitt(format, zeit.abschnitt);
  if (!a || zeit.sek === null || zeit.sek === undefined) {
    return { text: phasenName(format, zeit.abschnitt) || "Minute offen", sortier: null };
  }
  const ende = (a.basis + a.dauer) / 60;
  if (zeit.sek >= a.dauer) {
    const nach = Math.floor((zeit.sek - a.dauer) / 60) + 1;
    return { text: `${ende}+${nach}′`, sortier: a.basis + zeit.sek };
  }
  return { text: `${Math.floor((a.basis + zeit.sek) / 60) + 1}′`, sortier: a.basis + zeit.sek };
}

const zwei = (n) => String(n).padStart(2, "0");

// Laufende Anzeige als Gesamtspielzeit, z. B. 47:12 in der Nachspielzeit der 1. Halbzeit.
export function uhrText(format, zeit) {
  const a = zeit && abschnitt(format, zeit.abschnitt);
  if (!a || zeit.sek === null) return "--:--";
  const gesamt = a.basis + zeit.sek;
  return `${zwei(Math.floor(gesamt / 60))}:${zwei(gesamt % 60)}`;
}

// „Uhr einstellen“: neue Gesamtspielzeit (z. B. 5:00 bei spätem Einstieg).
// Ändert nur den künftigen Anker, keine gespeicherten Einträge.
export function stelleUhr(format, abschnittId, gesamtSek, jetztMs) {
  const a = abschnitt(format, abschnittId);
  if (!a) throw new RangeError("In dieser Phase läuft keine Uhr");
  const imAbschnitt = Math.round(gesamtSek) - a.basis;
  if (!Number.isFinite(imAbschnitt) || imAbschnitt < 0 || imAbschnitt > a.dauer + 30 * 60) {
    throw new RangeError(`Zeit muss zwischen ${uhrText(format, { abschnitt: abschnittId, sek: 0 })} und Ende der Nachspielzeit liegen`);
  }
  return Object.freeze({ abschnitt: abschnittId, startMs: jetztMs, versatzSek: imAbschnitt });
}

// Eingabe „27:18“, „27“ oder „45+2“ in Gesamtsekunden.
export function leseZeiteingabe(text) {
  const t = String(text || "").trim();
  let m = t.match(/^(\d{1,3})\s*\+\s*(\d{1,2})$/);
  if (m) return (Number(m[1]) + Number(m[2]) - 1) * 60;
  m = t.match(/^(\d{1,3})(?::([0-5]\d))?$/);
  if (m) return Number(m[1]) * 60 + Number(m[2] || 0);
  return null;
}
