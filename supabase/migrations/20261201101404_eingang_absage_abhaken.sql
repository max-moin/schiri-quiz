-- Terminantworten zu abgesagten Terminen bleiben gesperrt.
-- Nur die separate Lesemarkierung im Obmann-Eingang darf sich ändern.
create or replace function private.termin_absage_rueckmeldung_schutz() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  v_alt uuid;
  v_abgesagt timestamptz;
begin
  if tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'obmann_erledigt') is not distinct from
       (to_jsonb(old) - 'obmann_erledigt') then
      return new;
    end if;
    v_alt := old.termin_id;
  end if;

  for v_abgesagt in
    select t.abgesagt_am from public.termine t
     where t.id in (new.termin_id, v_alt)
     order by t.id for share
  loop
    if v_abgesagt is not null then
      raise exception 'Dieser Termin wurde abgesagt. Rückmeldungen sind nicht mehr möglich.';
    end if;
  end loop;
  return new;
end $$;
