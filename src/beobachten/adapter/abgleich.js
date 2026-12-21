// Beobachten · Abgleich mit dem Server.
// Arbeitet die Warteschlange des Speichers ab. Ein Eintrag verschwindet erst,
// wenn der Server ihn bestätigt hat. Doppelt gesendete Vorgänge erkennt der
// Server an der opId; deshalb ist Wiederholen nach Funkloch immer sicher.
//
// senden(serverFassung, vorgaenge, lokaleBeobachtung) -> Promise<{ ok: true } | { ok: false, fehler }>
// Der Host entscheidet, wie gesendet wird (Vereinsseite: RPC mit PIN).

export const PAKET_GROESSE = 200;

// Was an den Server geht: Kopfdaten und Notizen, ohne den lokalen Rückgängig-Verlauf.
export function fuerServer(b) {
  return {
    id: b.id,
    spiel: b.spiel,
    format: b.format,
    rollen: b.rollen,
    phase: b.phase,
    anker: b.anker ?? null,
    ereignisse: b.zustand?.ereignisse ?? [],
    geaendertMs: b.geaendertMs ?? 0,
    rueckmeldung: b.rueckmeldung ?? null,
  };
}

// Vom Server geladene Fassung wieder als lokale Beobachtung.
export function vomServer(zeile, leererZustand) {
  const zustand = leererZustand();
  return {
    id: zeile.id,
    spiel: zeile.spiel,
    format: zeile.format,
    rollen: zeile.rollen,
    phase: zeile.phase,
    anker: zeile.anker,
    zustand: { ...zustand, ereignisse: zeile.ereignisse || [] },
    geaendertMs: Number(zeile.geaendert_ms) || 0,
    rueckmeldung: zeile.rueckmeldung ?? null,
    geteilt: zeile.geteilt_am ? { ids: zeile.geteilt_ids || [], am: zeile.geteilt_am } : null,
  };
}

export function erstelleAbgleich({ speicher, senden, beiStatus = () => {} }) {
  async function einmal() {
    for (;;) {
      const offen = await speicher.ausstehend();
      if (!offen.length) { beiStatus({ art: "ok" }); return true; }
      const id = offen[0].beobachtungId;
      const paket = offen.filter((e) => e.beobachtungId === id).slice(0, PAKET_GROESSE);
      const b = await speicher.lesen(id);
      if (!b) { await speicher.erledigt(paket.map((e) => e.nr)); continue; }
      beiStatus({ art: "laeuft", offen: offen.length });
      let antwort;
      try {
        antwort = await senden(fuerServer(b), paket.map((e) => e.op).filter(Boolean), b);
      } catch (fehler) {
        antwort = { ok: false, fehler: fehler?.message || "Keine Verbindung" };
      }
      if (!antwort?.ok) { beiStatus({ art: "fehler", offen: offen.length, fehler: antwort?.fehler || "" }); return false; }
      await speicher.erledigt(paket.map((e) => e.nr));
    }
  }

  // Läuft schon ein Abgleich, hängt sich ein neuer Aufruf hinten an,
  // damit nichts übersehen wird, was währenddessen dazukam.
  let kette = Promise.resolve(true);
  function abgleichen() {
    kette = kette.then(einmal, einmal);
    return kette;
  }

  return { abgleichen };
}

// Server- und lokale Fassung zusammenführen: die jüngere gewinnt, aber nie
// über noch nicht gesendete lokale Änderungen hinweg.
export function zusammenfuehren(lokal, server, ausstehendeIds) {
  const ergebnis = new Map(lokal.map((b) => [b.id, b]));
  const uebernehmen = [];
  for (const s of server) {
    const l = ergebnis.get(s.id);
    if (ausstehendeIds.has(s.id)) continue;
    if (!l || (s.geaendertMs || 0) > (l.geaendertMs || 0)) { ergebnis.set(s.id, s); uebernehmen.push(s); }
  }
  return { alle: [...ergebnis.values()], uebernehmen };
}
