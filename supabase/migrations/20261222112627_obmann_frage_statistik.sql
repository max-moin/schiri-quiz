-- Statistik einer Frage für den Obmann (22.12.2026)
--
-- Max' Wunsch: auf eine Frage tippen und sehen, wie oft sie lief, wie viele
-- je Woche richtig, falsch oder gar nicht geantwortet haben und wie oft
-- jeder Schiri sie richtig hatte. Grundlage sind die Antworten je Woche
-- (Migration antworten_je_woche).
--
-- Ein Durchlauf ist eine für den Verein freigegebene Woche, die schon
-- begonnen hat. Zur Teilnehmerzahl einer Woche zählen aktive Schiris
-- (ohne Testkonten), die vor Wochenende angelegt waren, sowie alle, die in
-- der Woche geantwortet haben. "Offen" sind Freitext-Antworten, die noch
-- nachgebessert werden sollen.

create function public.obmann_frage_statistik(p_passwort text, p_frage_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_verein uuid := public.obmann_verein(p_passwort);
  v_laeufe jsonb;
  v_personen jsonb;
begin
  if not exists (select 1 from public.fragen f where f.id = p_frage_id) then
    raise exception 'Frage nicht gefunden';
  end if;

  with laeufe as (
    select r.id as runde_id, r.bezeichnung, r.startet_am, r.endet_am
    from public.wochenquiz_zuordnungen_freigegeben z
    join public.runden r on r.id = z.runde_id
    where z.verein_id = v_verein and z.frage_id = p_frage_id and r.startet_am <= now()
  ),
  teilnehmer as (
    select l.runde_id, s.id as person
    from laeufe l
    join public.schiedsrichter s on s.verein_id = v_verein
    where (s.aktiv and not s.ist_test and s.erstellt_am < l.endet_am)
       or exists (select 1 from public.antworten a
                  where a.schiedsrichter_id = s.id and a.frage_id = p_frage_id
                    and a.runde_id = l.runde_id)
  ),
  zeilen as (
    select t.runde_id, t.person,
           case
             when a.id is null then 'nicht_beantwortet'
             when a.bewertungsstatus = 'nachbessern' then 'offen'
             when a.korrekt then 'richtig'
             else 'falsch'
           end as ergebnis
    from teilnehmer t
    left join public.antworten a
      on a.schiedsrichter_id = t.person and a.frage_id = p_frage_id and a.runde_id = t.runde_id
  )
  select
    coalesce((
      select jsonb_agg(jsonb_build_object(
               'runde_id', l.runde_id,
               'bezeichnung', l.bezeichnung,
               'startet_am', l.startet_am,
               'laeuft_noch', l.endet_am > now(),
               'teilnehmer', (select count(*) from zeilen z where z.runde_id = l.runde_id),
               'richtig', (select count(*) from zeilen z where z.runde_id = l.runde_id and z.ergebnis = 'richtig'),
               'falsch', (select count(*) from zeilen z where z.runde_id = l.runde_id and z.ergebnis = 'falsch'),
               'offen', (select count(*) from zeilen z where z.runde_id = l.runde_id and z.ergebnis = 'offen'),
               'nicht_beantwortet', (select count(*) from zeilen z where z.runde_id = l.runde_id and z.ergebnis = 'nicht_beantwortet'))
             order by l.startet_am)
      from laeufe l), '[]'::jsonb),
    coalesce((
      select jsonb_agg(p order by (p->>'richtig')::int desc, (p->>'falsch')::int, p->>'name')
      from (
        select jsonb_build_object(
                 'name', s.name,
                 'laeufe', count(*),
                 'richtig', count(*) filter (where z.ergebnis = 'richtig'),
                 'falsch', count(*) filter (where z.ergebnis = 'falsch'),
                 'offen', count(*) filter (where z.ergebnis = 'offen'),
                 'nicht_beantwortet', count(*) filter (where z.ergebnis = 'nicht_beantwortet')) as p
        from zeilen z
        join public.schiedsrichter s on s.id = z.person
        group by s.id, s.name
      ) q), '[]'::jsonb)
  into v_laeufe, v_personen;

  return jsonb_build_object('laeufe', v_laeufe, 'personen', v_personen);
end;
$function$;

revoke all on function public.obmann_frage_statistik(text, uuid) from public;
grant execute on function public.obmann_frage_statistik(text, uuid) to anon, authenticated, service_role;
