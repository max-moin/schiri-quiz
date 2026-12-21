// Beobachten · Video (B7): Beobachtung am Video, Selbstbeobachtung, Sprungmarken.
// Die Spieluhr läuft mit dem Video und wird mit ihm angehalten. Kennt man die
// Videozeit beim Anpfiff jeder Halbzeit, wird jede Notiz zu einer Videostelle.
// Rein: kein DOM, kein Netz.
import { abschnitte } from "./spielformat.js";

export const QUELLEN = Object.freeze([
  { id: "platz", wort: "Live am Platz" },
  { id: "video", wort: "Am Video" },
  { id: "selbst", wort: "Eigenes Spiel am Video (Selbstbeobachtung)" },
]);
export const LINK_MAX = 500;

export const quelle = (spiel) => QUELLEN.find((q) => q.id === spiel?.quelle) || QUELLEN[0];
export const amVideo = (spiel) => quelle(spiel).id !== "platz";

// Nur https-Links; kein Ausführen, kein Einbetten, nur zum Öffnen.
export function pruefeLink(text) {
  const t = String(text ?? "").trim();
  if (!t) return { link: "" };
  if (t.length > LINK_MAX) return { fehler: "Link zu lang" };
  let url;
  try { url = new URL(t); } catch { return { fehler: "Kein gültiger Link" }; }
  if (url.protocol !== "https:") return { fehler: "Bitte einen https-Link" };
  return { link: url.href };
}

// „1:02:03“, „23:41“ oder „95“ (Minuten) in Sekunden.
export function leseVideozeit(text) {
  const t = String(text ?? "").trim();
  let m = t.match(/^(\d{1,2}):([0-5]\d):([0-5]\d)$/);
  if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  m = t.match(/^(\d{1,3}):([0-5]\d)$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = t.match(/^(\d{1,3})$/);
  if (m) return Number(m[1]) * 60;
  return null;
}

const zwei = (n) => String(n).padStart(2, "0");
export function videozeitText(sek) {
  if (!Number.isFinite(sek)) return "";
  const s = Math.max(0, Math.floor(sek));
  const std = Math.floor(s / 3600);
  return std ? `${std}:${zwei(Math.floor((s % 3600) / 60))}:${zwei(s % 60)}` : `${Math.floor(s / 60)}:${zwei(s % 60)}`;
}

// Halbzeiten, für die eine Anpfiff-Zeit sinnvoll ist.
export const anpfiffAbschnitte = (format) => abschnitte(format);

export function videoSekunde(spiel, zeit) {
  const start = spiel?.anpfiff?.[zeit?.abschnitt];
  if (!Number.isFinite(start) || !Number.isFinite(zeit?.sek)) return null;
  return start + zeit.sek;
}

// Sprunglink nur bei Diensten mit bekanntem Zeitparameter; sonst der Link selbst.
export function sprungLink(link, sek) {
  if (!link) return "";
  let url;
  try { url = new URL(link); } catch { return ""; }
  if (Number.isFinite(sek) && /(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(url.hostname)) url.searchParams.set("t", `${Math.floor(sek)}s`);
  return url.href;
}
