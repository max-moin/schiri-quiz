// ============================================================
//  Obmann: Auswertung der Testphase (Stellungsspiel, Blickfeld)
// ------------------------------------------------------------
//  Liest über obmann_stellung_rueckmeldungen und
//  obmann_blickfeld_ergebnisse (Passwort wie beim Hausregeltest, siehe
//  obmann-passwort.js). Die Zusammenfassungen sind reine Funktionen,
//  damit tests/testphase.test.js sie ohne Browser prüfen kann.
// ============================================================
import { erstellePasswortSchloss } from "./obmann-passwort.js";

const schnitt = (l) => l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : null;

/** Je Art der Szene: Anzahl, davon „passt nicht“, Anteil. Neueste zuerst bleibt erhalten. */
export function fasseStellungZusammen(zeilen) {
  const arten = new Map();
  for (const z of zeilen) {
    const e = arten.get(z.art) || { art: z.art, gesamt: 0, passtNicht: 0 };
    e.gesamt += 1;
    if (z.urteil === "passt_nicht") e.passtNicht += 1;
    arten.set(z.art, e);
  }
  const liste = [...arten.values()].sort((a, b) => b.passtNicht - a.passtNicht || b.gesamt - a.gesamt);
  const passtNicht = zeilen.filter((z) => z.urteil === "passt_nicht").length;
  return {
    gesamt: zeilen.length,
    passtNicht,
    personen: new Set(zeilen.map((z) => z.person)).size,
    arten: liste,
    widerspruch: zeilen.filter((z) => z.urteil === "passt_nicht" || String(z.kommentar || "").trim()),
  };
}

/** Je Person und Teil: Anzahl, Schnitt der ersten drei und letzten drei Durchläufe. */
export function fasseBlickfeldZusammen(zeilen) {
  const gruppen = new Map();
  for (const z of zeilen) {
    const schluessel = `${z.person}\u0000${z.teil}`;
    if (!gruppen.has(schluessel)) gruppen.set(schluessel, { person: z.person, teil: Number(z.teil), werte: [] });
    gruppen.get(schluessel).werte.push(Number(z.wert_ms));
  }
  return [...gruppen.values()]
    .map((g) => ({
      person: g.person, teil: g.teil, anzahl: g.werte.length,
      anfang: schnitt(g.werte.slice(0, 3)),
      jetzt: g.werte.length >= 6 ? schnitt(g.werte.slice(-3)) : null,
    }))
    .sort((a, b) => a.person.localeCompare(b.person, "de") || a.teil - b.teil);
}

export function alsCsv(zeilen, spalten) {
  const feld = (w) => {
    const t = String(w ?? "");
    return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return "\ufeff" + [spalten.join(";"), ...zeilen.map((z) => spalten.map((s) => feld(z[s])).join(";"))].join("\n");
}

// ---------- Oberfläche ----------
export function erstelleTestphaseAuswertung({ wurzel, client }) {
  if (!wurzel) return;
  const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const datum = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const urteilText = { passt: "Passt", passt_nicht: "Passt nicht" };
  let stellung = [], blickfeld = [], busy = false, version = 0;

  wurzel.innerHTML = `<h2>Testphase</h2>
  <p>Rückmeldungen zum Stellungsspiel und Werte aus dem Blickfeld-Test von <a href="testphase.html">testphase.html</a>.</p>
  <p data-tp-status role="status"></p>
  <form data-tp-login class="admin-panel"><label>Obmann-Passwort<input name="passwort" type="password" required autocomplete="off"></label><button class="knopf" type="submit">Auswertung laden</button></form>
  <div data-tp-inhalt hidden></div>`;
  const $ = (s) => wurzel.querySelector(s), status = $("[data-tp-status]");
  const rpc = async (name, p) => { const r = await client.rpc(name, p); if (r.error) throw new Error(r.error.message); return r.data || []; };
  const laden = async (p) => {
    const [a, b] = await Promise.all([
      rpc("obmann_stellung_rueckmeldungen", { p_passwort: p }),
      rpc("obmann_blickfeld_ergebnisse", { p_passwort: p }),
    ]);
    return { a, b };
  };
  const schloss = erstellePasswortSchloss({ pruefe: async (p) => { ({ a: stellung, b: blickfeld } = await laden(p)); } });

  function zeichne() {
    const s = fasseStellungZusammen(stellung), b = fasseBlickfeldZusammen(blickfeld);
    const r = $("[data-tp-inhalt]");
    r.hidden = false;
    r.innerHTML = `
    <section class="admin-panel admin-tp-block">
      <h3>Stellungsspiel</h3>
      <p>${s.gesamt} Rückmeldungen von ${s.personen} ${s.personen === 1 ? "Person" : "Personen"}, davon ${s.passtNicht} „Passt nicht“.</p>
      ${s.gesamt ? `<table class="admin-tabelle"><thead><tr><th>Art der Szene</th><th>Rückmeldungen</th><th>Passt nicht</th></tr></thead><tbody>
        ${s.arten.map((e) => `<tr><td><strong>${esc(e.art)}</strong></td><td>${e.gesamt} ${e.gesamt === 1 ? "Rückmeldung" : "Rückmeldungen"}</td><td>${e.passtNicht} „Passt nicht“</td></tr>`).join("")}</tbody></table>
      <h4>Widerspruch und Kommentare</h4>
      ${s.widerspruch.length ? `<table class="admin-tabelle"><thead><tr><th>Szene</th><th>Urteil</th><th>Kommentar</th><th>Person</th></tr></thead><tbody>
        ${s.widerspruch.map((z) => `<tr><td>Nr. ${esc(z.szene)}<br><small>${esc(z.art)} · ${esc(z.punkte)} Punkte · Regeln ${esc(z.regelstand)}</small></td><td>${esc(urteilText[z.urteil])}</td><td>${esc(z.kommentar) || "<small>ohne Kommentar</small>"}</td><td>${esc(z.person)}<br><small>${datum.format(new Date(z.erstellt_am))}</small></td></tr>`).join("")}</tbody></table>`
        : "<p>Noch kein Widerspruch und kein Kommentar.</p>"}` : ""}
    </section>
    <section class="admin-panel admin-tp-block">
      <h3>Blickfeld</h3>
      <p>Werte in Millisekunden, kleiner ist besser. „Jetzt“ erscheint ab sechs Durchläufen und ist der Schnitt der letzten drei.</p>
      ${b.length ? `<table class="admin-tabelle"><thead><tr><th>Person</th><th>Teil</th><th>Durchläufe</th><th>Anfang</th><th>Jetzt</th></tr></thead><tbody>
        ${b.map((g) => `<tr><td><strong>${esc(g.person)}</strong></td><td>Teil ${g.teil}</td><td>${g.anzahl} ${g.anzahl === 1 ? "Durchlauf" : "Durchläufe"}</td><td>Anfang ${g.anfang} ms</td><td>${g.jetzt == null ? "Jetzt: ab 6 Durchläufen" : `Jetzt ${g.jetzt} ms`}</td></tr>`).join("")}</tbody></table>`
        : "<p>Noch keine Durchläufe gespeichert.</p>"}
    </section>
    <div class="admin-aktionsleiste">
      <button class="knopf" type="button" data-tp-laden>Stand aktualisieren</button>
      <button class="knopf" type="button" data-tp-csv="stellung"${stellung.length ? "" : " disabled"}>Rückmeldungen als CSV</button>
      <button class="knopf" type="button" data-tp-csv="blickfeld"${blickfeld.length ? "" : " disabled"}>Blickfeld-Werte als CSV</button>
      <button class="knopf" type="button" data-tp-schliessen>Passwort und Daten vergessen</button>
    </div>`;
  }

  function herunterladen(art) {
    const [zeilen, spalten, name] = art === "stellung"
      ? [stellung, ["erstellt_am", "person", "szene", "art", "regelstand", "schiri_x", "schiri_y", "punkte", "urteil", "kommentar"], "stellungsspiel-rueckmeldungen.csv"]
      : [blickfeld, ["erstellt_am", "person", "teil", "wert_ms", "treffer", "durchgaenge"], "blickfeld-werte.csv"];
    const url = URL.createObjectURL(new Blob([alsCsv(zeilen, spalten)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  $("[data-tp-login]").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    busy = true;
    const n = ++version, form = e.currentTarget;
    try {
      await schloss.oeffnen(form.elements.passwort.value);
      if (n !== version) return;
      form.reset(); form.hidden = true; zeichne();
      status.textContent = "Nur Daten deines Vereins.";
    } catch (err) { status.textContent = err.message; } finally { busy = false; }
  });

  wurzel.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-tp-schliessen")) {
      version++; schloss.schliessen(); stellung = []; blickfeld = [];
      $("[data-tp-inhalt]").replaceChildren(); $("[data-tp-inhalt]").hidden = true; $("[data-tp-login]").hidden = false;
      status.textContent = "Passwort und geladene Daten vergessen.";
      return;
    }
    if (b.dataset.tpCsv) { herunterladen(b.dataset.tpCsv); return; }
    if (!b.matches("[data-tp-laden]") || busy) return;
    busy = true; b.disabled = true;
    const n = version;
    try {
      const neu = await laden(schloss.wert());
      if (n !== version) return;
      stellung = neu.a; blickfeld = neu.b; zeichne();
      status.textContent = "Aktueller Stand geladen.";
    } catch (err) { if (n === version) status.textContent = err.message; } finally { busy = false; b.disabled = false; }
  });
}
