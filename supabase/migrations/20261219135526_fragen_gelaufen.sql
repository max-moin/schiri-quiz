-- Bereits gelaufene Wochenquizfragen mit Fehlerzahlen (19.12.2026).
-- Für die Planung: eine Woche aus früher schlecht beantworteten Fragen.
create or replace function public.obmann_fragen_gelaufen(p_passwort text)
returns table(
  frage_id uuid,
  einsaetze integer,
  zuletzt timestamptz,
  zuletzt_bezeichnung text,
  richtig integer,
  falsch integer
)
language plpgsql
security definer
set search_path to 'public'
as $$
declare v_verein uuid;
begin
  v_verein := obmann_verein(p_passwort);
  return query
    with gelaufen as (
      select z.frage_id, count(*)::integer einsaetze, max(r.startet_am) zuletzt,
             (array_agg(r.bezeichnung order by r.startet_am desc))[1] bezeichnung
      from wochenquiz_zuordnungen_freigegeben z
      join runden r on r.id = z.runde_id
      where z.verein_id = v_verein and r.startet_am <= now()
      group by z.frage_id
    )
    select g.frage_id, g.einsaetze, g.zuletzt, g.bezeichnung,
      (select count(*) from antworten a join schiedsrichter s on s.id = a.schiedsrichter_id
        where a.frage_id = g.frage_id and s.verein_id = v_verein and a.korrekt)::integer,
      (select count(*) from antworten a join schiedsrichter s on s.id = a.schiedsrichter_id
        where a.frage_id = g.frage_id and s.verein_id = v_verein and a.korrekt is false)::integer
    from gelaufen g;
end;
$$;

revoke all on function public.obmann_fragen_gelaufen(text) from public;
grant execute on function public.obmann_fragen_gelaufen(text) to anon, authenticated, service_role;
