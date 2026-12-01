-- Synthetische Termine und Rückmeldungen, niemals dauerhaft speichern.
begin;
do $test$
declare
  v_club uuid;
  v_person uuid;
  v_termin uuid;
  v_anderer uuid;
  v_eintrag uuid;
  v_sql text;
begin
  select v.id,s.id into strict v_club,v_person from public.vereine v
  join public.schiedsrichter s on s.verein_id=v.id and s.aktiv
  where v.oeffentliche_kennung='loebtauer-kickers' limit 1;
  insert into public.termine(verein_id,titel,datum,art)
    values (v_club,'Rollback: Mitteilung einer Terminabsage',current_date+2,'treff') returning id into v_termin;
  insert into public.termine(verein_id,titel,datum,art)
    values (v_club,'Rollback: Alternativtermin',current_date+3,'treff') returning id into v_anderer;
  insert into public.termin_rueckmeldungen(termin_id,schiedsrichter_id,status)
    values (v_termin,v_person,'zu') returning id into v_eintrag;
  update public.termine set abgesagt_am=now() where id=v_termin;
  update public.termin_rueckmeldungen set obmann_erledigt=true where id=v_eintrag;
  if not exists(select 1 from public.termin_rueckmeldungen where id=v_eintrag and obmann_erledigt and status='zu') then
    raise exception 'Abhaken muss den Antwortstatus unverändert lassen';
  end if;
  update public.termin_rueckmeldungen set obmann_erledigt=false where id=v_eintrag;
  if not exists(select 1 from public.termin_rueckmeldungen where id=v_eintrag and not obmann_erledigt) then
    raise exception 'Auch die Lesemarkierung muss rückgängig zu machen sein';
  end if;
  foreach v_sql in array array[
    format('update public.termin_rueckmeldungen set status=%L, obmann_erledigt=true where id=%L','ab',v_eintrag),
    format('update public.termin_rueckmeldungen set termin_id=%L where id=%L',v_anderer,v_eintrag),
    format('insert into public.termin_rueckmeldungen(termin_id,schiedsrichter_id,status) values (%L,%L,%L)',v_termin,v_person,'zu')
  ] loop
    begin
      execute v_sql;
      raise exception 'Eine fachliche Rückmeldung wurde trotz Absage akzeptiert';
    exception when raise_exception then
      if sqlerrm not like 'Dieser Termin wurde abgesagt.%' then raise; end if;
    end;
  end loop;
  insert into public.termin_rueckmeldungen(termin_id,schiedsrichter_id,status)
    values (v_anderer,v_person,'zu') returning id into v_eintrag;
  update public.termin_rueckmeldungen set gemeldet_am=now()+interval '1 minute' where id=v_eintrag;
  if not found then raise exception 'Reguläre Rückmeldungen müssen möglich bleiben'; end if;
end $test$;
rollback;
