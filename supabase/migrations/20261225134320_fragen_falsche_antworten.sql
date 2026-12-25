-- Welche falschen Antworten kamen bei gelaufenen Wochenquizfragen wie oft?
-- (25.12.2026) Ergänzt obmann_fragen_gelaufen, gleiche Zählbasis: eigener
-- Verein, korrekt is false. Bei Icon-Fragen zählt jeder falsche Teil einzeln.
-- Es werden keine Namen ausgegeben.
create or replace function public.obmann_fragen_falsche_antworten(p_passwort text)
returns table(frage_id uuid, teil text, antwort text, anzahl integer)
language plpgsql
stable
security definer
set search_path to ''
as $$
#variable_conflict use_column
declare v_verein uuid;
begin
  v_verein := public.obmann_verein(p_passwort);
  return query
  with gelaufen as (
    select distinct z.frage_id
    from public.wochenquiz_zuordnungen_freigegeben z
    join public.runden r on r.id = z.runde_id
    where z.verein_id = v_verein and r.startet_am <= now()
  ), falsche as (
    select a.*, f.antworttyp, f.option_a, f.option_b, f.option_c
    from gelaufen g
    join public.antworten a on a.frage_id = g.frage_id
    join public.schiedsrichter s on s.id = a.schiedsrichter_id and s.verein_id = v_verein
    join public.fragen f on f.id = a.frage_id
    where a.korrekt is false
  ), icons as (
    select x.frage_id, e.gegebene_antwort g,
      (e.fortsetzung_richtig is false or e.richtung_richtig is false) fortsetzung,
      (e.ort_richtig is false) ort,
      (e.strafe_richtig is false or e.strafziel_richtig is false
        or e.rolle_richtig is false or e.rueckennummer_richtig is false) strafe
    from falsche x
    left join public.antwort_entscheidungen e on e.antwort_id = x.id
    where x.antworttyp = 'entscheidung'
  ), einzeln as (
    select x.frage_id, 'Antwort'::text teil,
      case x.antworttyp
        when 'freitext' then nullif(btrim(x.gegebener_freitext), '')
        when 'zahl' then public.zahl_antwort_text(x.gegebene_zahl, x.gegebene_einheit)
        else (
          select string_agg(coalesce(o.text,
                   case k when 'a' then x.option_a when 'b' then x.option_b when 'c' then x.option_c end, k),
                   '; ' order by k)
          from unnest(coalesce(nullif(x.gegebene_auswahl, '{}'), array[x.gegebene_option])) k
          left join public.frage_antwortoptionen o on o.frage_id = x.frage_id and o.schluessel = k)
      end antwort
    from falsche x where x.antworttyp <> 'entscheidung'
    union all
    select i.frage_id, 'Spielfortsetzung',
      case i.g->>'spielfortsetzung'
        when 'weiterspielen' then 'Weiterspielen' when 'direkter_freistoss' then 'Direkter Freistoß'
        when 'indirekter_freistoss' then 'Indirekter Freistoß' when 'strafstoss' then 'Strafstoß'
        when 'sr_ball' then 'Schiedsrichterball' when 'eckstoss' then 'Eckstoß'
        when 'abstoss' then 'Abstoß' when 'einwurf' then 'Einwurf' when 'anstoss' then 'Anstoß'
        else i.g->>'spielfortsetzung' end
      || case i.g->>'fortsetzung_fuer' when 'heim' then ' für Heim' when 'gast' then ' für Gast' else '' end
    from icons i where i.fortsetzung
    union all
    select i.frage_id, 'Ausführungsort', nullif(btrim(i.g->>'fortsetzung_ort'), '')
    from icons i where i.ort
    union all
    select i.frage_id, 'Persönliche Strafe', coalesce((
      select string_agg(
        case t.s->>'strafe' when 'gelb' then 'Gelb' when 'gelb_rot' then 'Gelb-Rot' when 'rot' then 'Rot'
          when 'keine' then 'Keine Strafe' else t.s->>'strafe' end
        || case t.s->>'fuer_mannschaft' when 'heim' then ' für Heim' when 'gast' then ' für Gast' else '' end
        || case t.s->>'strafe_fuer_rolle'
             when 'feldspieler' then ' (Feldspieler)' when 'torwart' then ' (Torwart)'
             when 'auswechselspieler' then ' (Auswechselspieler)' when 'einwechselspieler' then ' (Einwechselspieler)'
             when 'trainer_einzeln' then ' (Trainer)' when 'betreuer' then ' (Betreuer)'
             when 'trainer' then ' (Trainer/Betreuer)' else '' end,
        ' + ' order by t.nr)
      from jsonb_array_elements(case when jsonb_typeof(i.g->'strafen') = 'array' then i.g->'strafen' else '[]'::jsonb end)
        with ordinality t(s, nr)), 'Keine Strafe')
    from icons i where i.strafe
    union all
    -- Alle Teile richtig, trotzdem falsch: Begründung oder Wertung von Hand.
    select i.frage_id, 'Antwort', 'Begründung oder von Hand gewertet'
    from icons i
    where i.fortsetzung is not true and i.ort is not true and i.strafe is not true
  )
  select e.frage_id, e.teil, min(coalesce(e.antwort, 'Keine Angabe')), count(*)::integer
  from einzeln e
  group by e.frage_id, e.teil, lower(coalesce(e.antwort, 'Keine Angabe'))
  order by e.frage_id, count(*) desc, 2, 3;
end;
$$;

revoke all on function public.obmann_fragen_falsche_antworten(text) from public;
grant execute on function public.obmann_fragen_falsche_antworten(text) to anon, authenticated, service_role;
