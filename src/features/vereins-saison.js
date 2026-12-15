export const saisonLabel = (jahr) => `${jahr}/${String(jahr + 1).slice(-2)}`;

export function saisonJahr(jetzt = new Date()) {
  const teile = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit" }).formatToParts(jetzt);
  const jahr = Number(teile.find(t => t.type === "year").value);
  return Number(teile.find(t => t.type === "month").value) >= 7 ? jahr : jahr - 1;
}

export async function ladeVereinsSaison({ datenbank, seitenschluessel, person, fetchFn = fetch, jetzt = new Date() }) {
  const standard = saisonJahr(jetzt);
  try {
    const r = await fetchFn(`${datenbank.adresse}/rest/v1/rpc/${person ? "meine_aktive_saison" : "verein_aktive_saison"}`, {
      method:"POST", cache:"no-store", headers:{ "Content-Type":"application/json", apikey:datenbank.oeffentlicherSchluessel },
      body: JSON.stringify(person ? { p_schiedsrichter_id: person.id, p_pin: person.pin } : { p_seitenschluessel:seitenschluessel }),
    });
    const jahr = r.ok ? await r.json() : null;
    return [standard-1, standard].includes(jahr) ? jahr : standard;
  } catch { return standard; }
}
