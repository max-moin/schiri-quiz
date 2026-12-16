const sauber = (wert, max = 160) => String(wert ?? "")
  .replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

const euro = (cent) => cent !== null && cent !== undefined && Number.isFinite(Number(cent))
  ? (Number(cent) / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" })
  : "Preis offen";

export function vorstandMail(meta = {}) {
  const person = sauber(meta.person, 80) || "ein Schiedsrichter";
  const positionen = Array.isArray(meta.positionen) ? meta.positionen.slice(0, 12) : [];
  const anzahl = positionen.length || Math.max(1, Number(meta.anzahl) || 1);
  const betreff = `[SR-FREIGABE] ${person}: ${anzahl} Artikel zur Entscheidung`;
  const zeilen = [
    `${person} hat ${anzahl} ${anzahl === 1 ? "Ausrüstungsartikel" : "Ausrüstungsartikel"} angefragt.`,
    "Die Anfrage wurde dir zur Entscheidung vorgelegt.", "",
  ];
  positionen.forEach((teil, index) => {
    const beschreibung = [teil.bezeichnung, teil.farbe,
      teil.groesse && `Größe ${teil.groesse}`,
      teil.aermellaenge && `${teil.aermellaenge}er Arm`]
      .map((wert) => sauber(wert, 80)).filter(Boolean).join(" · ");
    zeilen.push(`${index + 1}. ${beschreibung || "Ausrüstungsartikel"} — ${euro(teil.preis_cent)}`);
    if (teil.anmerkung) zeilen.push(`   Hinweis: ${sauber(teil.anmerkung, 400)}`);
  });
  if (meta.gesamt_anmerkung) {
    zeilen.push("", `Hinweis zur gesamten Anfrage: ${sauber(meta.gesamt_anmerkung, 600)}`);
  }
  zeilen.push("", `Gesamtrichtwert: ${euro(meta.gesamt_cent)}`, "",
    "Bitte öffne deinen gespeicherten persönlichen Freigabe-Link und entscheide dort über die einzelnen Artikel.",
    "Diese Mail enthält bewusst keinen Zugangscode.");
  return { betreff, text: zeilen.join("\n") };
}

export function vorstandZahlungMail(meta = {}) {
  const anObmann = meta.empfaenger_rolle === "obmann";
  const person = sauber(meta.person, 80) || "ein Schiedsrichter";
  const gegenstand = [meta.bezeichnung, meta.farbe,
    meta.groesse && `Größe ${meta.groesse}`]
    .map((wert) => sauber(wert, 80)).filter(Boolean).join(" · ");
  const zeilen = [
    anObmann ? `Vereinsbestellung für ${person}: Erstattung an den Obmann beauftragt.` : `Für ${person} wurde die Zahlung beauftragt.`,
    `Gegenstand: ${gegenstand || "Ausrüstung"}`,
    `Freigegebener Betrag: ${euro(meta.betrag_cent)}`,
  ];
  if (meta.hinweis) {
    zeilen.push(`Hinweis zum Beleg/Übergang: ${sauber(meta.hinweis, 500)}`);
  }
  zeilen.push("",
    "Bitte öffne deinen gespeicherten persönlichen Freigabe-Link.",
    "Bestätige dort erst nach der tatsächlichen Überweisung die Zahlung.",
    anObmann ? "Bitte an den Obmann erstatten. Er bestätigt anschließend seinen Geldeingang; der Schiedsrichter ist bereits fertig." : "Danach bestätigt der Schiedsrichter den Geldeingang.",
    "Diese Mail enthält bewusst keinen Zugangscode.");
  return {
    betreff: `[SR-ZAHLUNG] ${person}: ${euro(meta.betrag_cent)} beauftragt`,
    text: zeilen.join("\n"),
  };
}

export function vorstandErstattungsErinnerung(meta = {}) {
  const zahl = (wert) => Number.isSafeInteger(wert) && wert >= 0 ? wert : 0;
  const anzahl = zahl(meta.anzahl);
  const pruefung = zahl(meta.zu_pruefen);
  const zahlung = zahl(meta.zur_zahlung);
  return {
    betreff: anzahl === 1 ? "Schiedsrichter: Eine Erstattung offen" : `Schiedsrichter: ${anzahl} Erstattungen offen`,
    text: [
      "Hallo,", "",
      `zum Zeitpunkt der Erinnerung waren ${anzahl === 1 ? "eine Erstattung" : `${anzahl} Erstattungen`} für die Schiedsrichtergruppe offen.`,
      `Gesamt: ${euro(zahl(meta.summe_cent))}`,
      ...(pruefung ? [`Zur Belegprüfung: ${pruefung}`] : []),
      ...(zahlung ? [`Bereits geprüft, Zahlung offen: ${zahlung}`] : []),
      "",
      "Den aktuellen Stand und die Belege findest du unter „Zahlungen“ in deinem gespeicherten persönlichen Freigabe-Link.",
      "Bitte bestätige eine Zahlung dort erst, nachdem du sie tatsächlich überwiesen hast.", "",
      "Danke!",
    ].join("\n"),
  };
}
