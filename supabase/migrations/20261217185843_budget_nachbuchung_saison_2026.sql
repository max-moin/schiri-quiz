-- Einmalige Nachbuchung (17.12.2026, mit Max' Ok).
-- Das Ausrüstungsbudget wurde am 16.12. gestartet. Der Buchungstrigger
-- (schiri_saison_intern.bestellbuchung) bucht nur Vorgänge, die nach dem Start
-- freigegeben wurden. Laut Vorstandsbeschluss gilt das Budget aber für die ganze
-- Saison 2026/27. Deshalb werden die bereits erledigten Budget-Käufe dieser
-- Saison hier mit denselben Regeln nachgebucht: gleiche Funktion, gleiche
-- Quelle 'bestellung', je Vorgang höchstens einmal (anfrage_id ist unique).
-- Reicht das Guthaben nicht, legt abbuchen() die Buchung als 'pruefen' an.
do $$
declare v uuid; a record;
begin
  select id into v from public.vereine where oeffentliche_kennung='loebtauer-kickers';
  for a in
    select t.id, t.schiedsrichter_id, t.kategorie, coalesce(t.nachtrag_preis_cent,t.vorlage_preis_cent) cent
    from public.ausruestungs_anfragen t join public.schiedsrichter s on s.id=t.schiedsrichter_id
    where s.verein_id=v and s.aktiv and not coalesce(s.ist_test,false)
      and t.typ='ausruestung' and t.freigabe_status='freigegeben'
      and coalesce(t.kostenstelle_beschluss,t.kostenstelle_vorschlag)='budget'
      and t.prozess_status in ('bestellt','eingegangen','uebergeben','beleg_geprueft','zahlung_angewiesen','geld_erhalten','abgeschlossen')
      and not coalesce(t.keine_zahlung_faellig,false)
      and schiri_saison_intern.saison(v,(t.erstellt_am at time zone 'Europe/Berlin')::date)=2026
      and coalesce(t.nachtrag_preis_cent,t.vorlage_preis_cent,0)>0
      and not exists(select from schiri_saison_intern.buchung b where b.anfrage_id=t.id)
      and not exists(select from schiri_saison_intern.personenbeginn e where e.person_id=t.schiedsrichter_id and e.jahr>2026)
    order by coalesce(t.freigabe_am,t.erstellt_am), t.id
  loop
    perform schiri_saison_intern.abbuchen(a.schiedsrichter_id,2026,a.cent,gen_random_uuid(),'bestellung',
      'Ausrüstung · '||coalesce(a.kategorie,'Bestellung')||' (Nachtrag Saisonstart)',a.id);
  end loop;
end $$;
