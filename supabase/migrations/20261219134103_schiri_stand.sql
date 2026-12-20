-- Was ist bei welchem Schiri offen? (19.12.2026)
-- Max wollte in der Vereinsliste statt "x von y richtig" und Prozent sehen,
-- ob bei einer Person etwas ansteht. Nur Zahlen, keine Texte oder Inhalte.
create or replace function public.obmann_schiri_stand(p_passwort text)
returns table(
  schiedsrichter text,
  wochenquiz_offen integer,
  wochenquiz_gesamt integer,
  anfragen_offen integer,
  feedback_offen integer
)
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_verein uuid;
  v_runde uuid;
begin
  v_verein := obmann_verein(p_passwort);

  select r.id into v_runde
  from runden r
  where r.startet_am <= now()
  order by r.startet_am desc
  limit 1;

  return query
    with woche as (
      select z.frage_id from wochenquiz_zuordnungen_freigegeben z
      where z.verein_id = v_verein and z.runde_id = v_runde
    )
    select
      s.name,
      ((select count(*) from woche)
        - (select count(*) from antworten a
           where a.schiedsrichter_id = s.id and a.frage_id in (select frage_id from woche)))::integer,
      (select count(*) from woche)::integer,
      (select count(*) from ausruestungs_anfragen aa
        where aa.schiedsrichter_id = s.id
          and coalesce(aa.status, '') not in ('erledigt', 'abgelehnt', 'zurueckgezogen'))::integer,
      (select count(*) from frage_meldungen m
        where m.schiedsrichter_id = s.id
          and m.status not in ('erledigt', 'abgelehnt'))::integer
    from schiedsrichter s
    where s.verein_id = v_verein
    order by s.name;
end;
$$;

revoke all on function public.obmann_schiri_stand(text) from public;
grant execute on function public.obmann_schiri_stand(text) to anon, authenticated, service_role;
