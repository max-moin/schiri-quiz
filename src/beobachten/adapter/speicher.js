// Beobachten · Speicher-Adapter.
// Ein Speicher legt Beobachtungen ab und führt eine Warteschlange der noch
// nicht an den Server gemeldeten Vorgänge. Beides wird zusammen geschrieben:
// Ist ein Eintrag lokal bestätigt, ist er auch zum Senden vorgemerkt.
//
// Gemeinsame Schnittstelle (alles asynchron):
//   alle()                      -> Beobachtungen
//   lesen(id)                   -> Beobachtung | null
//   schreiben(b, op | null)     -> legt b ab und merkt op (oder „nur Kopfdaten“) zum Senden vor
//   uebernehmen(b)              -> legt b ab, ohne etwas zum Senden vorzumerken (vom Server geladen)
//   ausstehend()                -> [{ nr, beobachtungId, op }]
//   erledigt(nrListe)           -> entfernt gesendete Einträge
//   loeschen(id)                -> entfernt Beobachtung und ihre offenen Einträge

// Für Tests und als Notlösung (Text-Ablage des Browsers), wenn IndexedDB fehlt.
// lies()/schreibe() arbeiten mit einem einzigen JSON-Text.
export function erstelleTextSpeicher({ lies, schreibe }) {
  const laden = () => {
    try { return { beobachtungen: {}, schlange: [], naechste: 1, ...JSON.parse(lies() || "{}") }; }
    catch { return { beobachtungen: {}, schlange: [], naechste: 1 }; }
  };
  const ablegen = (daten) => schreibe(JSON.stringify(daten));
  const kopie = (x) => (x === undefined || x === null ? null : JSON.parse(JSON.stringify(x)));

  return {
    art: "text",
    async alle() { return Object.values(laden().beobachtungen).map(kopie); },
    async lesen(id) { return kopie(laden().beobachtungen[id]); },
    async schreiben(b, op = null) {
      const d = laden();
      d.beobachtungen[b.id] = kopie(b);
      d.schlange.push({ nr: d.naechste++, beobachtungId: b.id, op: kopie(op) });
      ablegen(d);
    },
    async uebernehmen(b) {
      const d = laden();
      d.beobachtungen[b.id] = kopie(b);
      ablegen(d);
    },
    async ausstehend() { return laden().schlange.map(kopie); },
    async erledigt(nrListe) {
      const weg = new Set(nrListe);
      const d = laden();
      d.schlange = d.schlange.filter((e) => !weg.has(e.nr));
      ablegen(d);
    },
    async loeschen(id) {
      const d = laden();
      delete d.beobachtungen[id];
      d.schlange = d.schlange.filter((e) => e.beobachtungId !== id);
      ablegen(d);
    },
  };
}

// IndexedDB: zwei Ablagen in einer Transaktion. Browser können IndexedDB
// trotzdem löschen (Speicherplatz, privater Modus); deshalb der Server-Abgleich.
export function oeffneIdbSpeicher({ idb = globalThis.indexedDB, name = "beobachten" } = {}) {
  return new Promise((fertig, fehler) => {
    if (!idb) { fehler(new Error("IndexedDB fehlt")); return; }
    const anfrage = idb.open(name, 1);
    anfrage.onupgradeneeded = () => {
      const db = anfrage.result;
      db.createObjectStore("beobachtungen", { keyPath: "id" });
      db.createObjectStore("schlange", { keyPath: "nr", autoIncrement: true }).createIndex("beobachtung", "beobachtungId");
    };
    anfrage.onerror = () => fehler(anfrage.error);
    anfrage.onblocked = () => fehler(new Error("Speicher blockiert"));
    anfrage.onsuccess = () => fertig(idbSchnittstelle(anfrage.result));
  });
}

function idbSchnittstelle(db) {
  const vorgang = (ablagen, modus, arbeit) => new Promise((fertig, fehler) => {
    const tx = db.transaction(ablagen, modus);
    let ergebnis;
    Promise.resolve(arbeit(tx, (wert) => { ergebnis = wert; })).catch(fehler);
    tx.oncomplete = () => fertig(ergebnis);
    tx.onerror = () => fehler(tx.error);
    tx.onabort = () => fehler(tx.error || new Error("Speichern abgebrochen"));
  });
  const holeAlle = (quelle, setze) => { const r = quelle.getAll(); r.onsuccess = () => setze(r.result); };

  return {
    art: "idb",
    alle: () => vorgang(["beobachtungen"], "readonly", (tx, setze) => holeAlle(tx.objectStore("beobachtungen"), setze)),
    lesen: (id) => vorgang(["beobachtungen"], "readonly", (tx, setze) => {
      const r = tx.objectStore("beobachtungen").get(id);
      r.onsuccess = () => setze(r.result ?? null);
    }),
    schreiben: (b, op = null) => vorgang(["beobachtungen", "schlange"], "readwrite", (tx) => {
      tx.objectStore("beobachtungen").put(b);
      tx.objectStore("schlange").add({ beobachtungId: b.id, op });
    }),
    uebernehmen: (b) => vorgang(["beobachtungen"], "readwrite", (tx) => { tx.objectStore("beobachtungen").put(b); }),
    ausstehend: () => vorgang(["schlange"], "readonly", (tx, setze) => holeAlle(tx.objectStore("schlange"), setze)),
    erledigt: (nrListe) => vorgang(["schlange"], "readwrite", (tx) => {
      const ablage = tx.objectStore("schlange");
      for (const nr of nrListe) ablage.delete(nr);
    }),
    loeschen: (id) => vorgang(["beobachtungen", "schlange"], "readwrite", (tx) => {
      tx.objectStore("beobachtungen").delete(id);
      const r = tx.objectStore("schlange").index("beobachtung").openCursor(IDBKeyRange.only(id));
      r.onsuccess = () => { const c = r.result; if (c) { c.delete(); c.continue(); } };
    }),
  };
}
