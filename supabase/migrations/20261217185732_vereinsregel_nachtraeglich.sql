-- Vereinsregel nachträglich anwenden (17.12.2026, Max).
-- Anwärtertrikots (zwei je Anwärter) und Assistentenfahnen sind durch den
-- Vorstandsbeschluss vom 14.12. bereits genehmigt. Stellt ein Schiri sie selbst
-- an, landet die Anfrage trotzdem in der normalen Vorprüfung. Mit dieser
-- Funktion gibt der Obmann sie direkt frei, mit demselben Vermerk wie bei
-- obmann_persoenliche_anfrage_anlegen(..., p_bereits_genehmigt => true).
create function public.obmann_vereinsregel_freigeben(p_passwort text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := public.obmann_verein(p_passwort); a public.ausruestungs_anfragen%rowtype;
  topf text; grund text; cent integer; jahr integer; jetzt timestamptz := now(); ereignis uuid;
begin
  if v is null or not exists(select from public.vereine where id=v and oeffentliche_kennung='loebtauer-kickers') then
    raise exception 'Für diesen Verein gibt es keine Vereinsregel.';
  end if;
  select t.* into a from public.ausruestungs_anfragen t join public.schiedsrichter s on s.id=t.schiedsrichter_id
    where t.id=p_id and t.typ='ausruestung' and s.verein_id=v for update of t;
  if not found then raise exception 'Vorgang nicht gefunden.'; end if;
  if a.prozess_status not in ('eingereicht','geprueft','vorgelegt') then
    raise exception 'Nur offene Anfragen vor der Freigabe können nach Vereinsregel freigegeben werden.';
  end if;
  if a.kategorie='schiedsrichterfahnen' then topf:='assistenz'; grund:='Vereinsregel · Assistentenfahnen';
  elsif a.kategorie='trikot' and schiri_beschaffung_intern.ist_anwaerter(a.schiedsrichter_id,v) then
    topf:='anwaerter'; grund:='Vereinsregel · Anwärter-Erstausstattung';
  else
    raise exception 'Die Vereinsregel gilt nur für Anwärtertrikots und Assistentenfahnen.';
  end if;
  cent := coalesce(a.vorlage_preis_cent, a.preis_final_cent, a.preis_schiri_cent, a.preis_richtwert_cent);
  if cent is null or cent <= 0 then raise exception 'Bitte zuerst den Betrag eintragen.'; end if;
  if topf='anwaerter' then
    jahr := schiri_saison_intern.saison(v,(jetzt at time zone 'Europe/Berlin')::date);
    if (select count(*) from public.ausruestungs_anfragen x where x.id<>a.id and x.schiedsrichter_id=a.schiedsrichter_id
        and x.kategorie='trikot' and coalesce(x.kostenstelle_beschluss,x.kostenstelle_vorschlag)='anwaerter'
        and x.freigabe_status='freigegeben' and x.prozess_status not in ('zurueckgezogen','abgelehnt')
        and schiri_saison_intern.saison(v,(x.erstellt_am at time zone 'Europe/Berlin')::date)=jahr) >= 2 then
      raise exception 'Die zwei regulären Anwärtertrikots sind bereits freigegeben. Für ein weiteres braucht es den Vorstand.';
    end if;
  end if;

  update public.ausruestungs_anfragen set
    kostenstelle_vorschlag=topf, kostenstelle_beschluss=topf,
    prozess_status='freigegeben', status='angenommen',
    freigabe_status='freigegeben', freigabe_name='Vereinsbeschluss (vorab)', freigabe_notiz=grund,
    freigabe_am=jetzt, entschieden_am=jetzt,
    vorlage_am=coalesce(vorlage_am,jetzt), vorlage_preis_cent=cent,
    obmann_gesehen=true, schiri_gesehen=false, aktualisiert_am=jetzt
  where id=a.id;

  ereignis := public.ausruestung_ereignis_schreiben(a.id,'freigegeben','obmann','Obmann',grund,cent,true);
  update public.ausruestung_ereignisse set vorheriger_status=a.prozess_status where id=ereignis and vorheriger_status is null;
  insert into schiri_beschaffung_intern.verlauf(verein_id,vorgang_id,aktion,von,details)
    values(v,a.id,'vorab_genehmigt','Obmann',jsonb_build_object('topf',topf,'grund',grund,'cent',cent,'nachtraeglich',true));
end $$;
revoke all on function public.obmann_vereinsregel_freigeben(text,uuid) from public,anon,authenticated;
grant execute on function public.obmann_vereinsregel_freigeben(text,uuid) to anon,authenticated;
notify pgrst,'reload schema';
