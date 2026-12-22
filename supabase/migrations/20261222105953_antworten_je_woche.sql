-- Antworten je Quizwoche statt je Frage (21.12.2026)
--
-- Bisher galt: eine Antwort pro Person und Frage, und eine Frage stand pro
-- Verein in genau einer Woche. Wurde eine schon gelaufene Frage neu
-- eingeplant, verschwand sie aus ihrer alten Woche, und die alten Antworten
-- galten für die neue Woche ("bereits beantwortet").
--
-- Neu:
--   * runden_fragen: eine Frage darf in mehreren Wochen stehen
--     (Schlüssel Verein + Woche + Frage).
--   * antworten.runde_id: jede Antwort gehört zu ihrer Woche
--     (Schlüssel Person + Frage + Woche). Bestehende Antworten werden über
--     ihren Zeitpunkt der Woche zugeordnet, in der sie gegeben wurden.
--   * Die beim früheren Verschieben verlorenen Zuordnungen alter Wochen
--     werden aus den Antworten wiederhergestellt.
--   * Joker, Nachfragen und Hinweise merken sich ebenfalls die Woche.
--   * Verschieben und Herausnehmen ändern nur Wochen, die noch nicht zu
--     Ende sind. Gelaufene Wochen bleiben, wie sie waren.
--
-- Bestehende Funktionen werden gezielt angepasst: pg_temp.ersetze ersetzt
-- genau die genannte Stelle und bricht ab, wenn sie nicht exakt so oft
-- vorkommt wie erwartet. So kann keine Funktion unbemerkt falsch gepatcht
-- werden.

create function pg_temp.ersetze(p_fn text, p_alt text, p_neu text, p_anzahl integer default 1)
returns void language plpgsql as $f$
declare d text; n integer;
begin
  d := pg_get_functiondef(p_fn::regproc);
  n := (length(d) - length(replace(d, p_alt, ''))) / length(p_alt);
  if n <> p_anzahl then
    raise exception 'ersetze %: % statt % Treffer für «%»', p_fn, n, p_anzahl, p_alt;
  end if;
  execute replace(d, p_alt, p_neu);
end $f$;

-- 1. Eine Frage darf in mehreren Wochen stehen ---------------------------

alter table public.runden_fragen drop constraint runden_fragen_pkey;
alter table public.runden_fragen
  add constraint runden_fragen_pkey primary key (verein_id, runde_id, frage_id);
create index runden_fragen_verein_frage_idx on public.runden_fragen (verein_id, frage_id);

-- Letzter Lauf einer Frage je Verein (für Üben, Gästequiz, Fragenübersicht:
-- dort zählt, ob und wann die Frage zuletzt lief).
create view private.frage_letzter_lauf as
select distinct on (rf.verein_id, rf.frage_id) rf.verein_id, rf.frage_id, rf.runde_id
from public.runden_fragen rf
join public.runden r on r.id = rf.runde_id
order by rf.verein_id, rf.frage_id, r.startet_am desc;
revoke all on private.frage_letzter_lauf from public, anon, authenticated;

-- 2. Jede Antwort gehört zu ihrer Woche ----------------------------------

alter table public.antworten add column runde_id uuid references public.runden(id);

-- Antworten werden nur während einer laufenden Woche angenommen; Wochen
-- überschneiden sich nicht. Der Zeitpunkt bestimmt die Woche eindeutig.
update public.antworten a
set runde_id = (select r.id from public.runden r
                where a.beantwortet_am >= r.startet_am and a.beantwortet_am < r.endet_am
                order by r.startet_am desc limit 1);

do $$
begin
  if exists (select 1 from public.antworten where runde_id is null) then
    raise exception 'Antworten ohne Woche: %', (select count(*) from public.antworten where runde_id is null);
  end if;
end $$;

-- 3. Alte Wochen wiederherstellen ----------------------------------------
-- Für jede Antwort, deren Woche die Frage nicht mehr enthält, kommt die
-- Frage zurück in diese Woche (auf die frei gewordene Position). Lag die
-- Frage danach nur in einer schon beendeten Woche ohne eigene Antworten
-- (also nachträglich dorthin verschoben), wird diese Zuordnung zurückverlegt
-- statt verdoppelt.
do $$
declare x record; v_pos integer; v_alt uuid; v_neu integer := 0; v_verlegt integer := 0;
begin
  for x in
    select s.verein_id, a.runde_id, a.frage_id, min(a.beantwortet_am) as erst
    from public.antworten a
    join public.schiedsrichter s on s.id = a.schiedsrichter_id
    where not exists (select 1 from public.runden_fragen rf
                      where rf.verein_id = s.verein_id and rf.runde_id = a.runde_id
                        and rf.frage_id = a.frage_id)
    group by s.verein_id, a.runde_id, a.frage_id
  loop
    select min(p) into v_pos from generate_series(0, 200) p
    where not exists (select 1 from public.runden_fragen rf
                      where rf.verein_id = x.verein_id and rf.runde_id = x.runde_id
                        and rf."position" = p);

    select rf.runde_id into v_alt
    from public.runden_fragen rf
    join public.runden r on r.id = rf.runde_id
    where rf.verein_id = x.verein_id and rf.frage_id = x.frage_id and r.endet_am < now()
      and not exists (select 1 from public.antworten a2
                      join public.schiedsrichter s2 on s2.id = a2.schiedsrichter_id
                      where s2.verein_id = x.verein_id and a2.frage_id = x.frage_id
                        and a2.runde_id = rf.runde_id)
    limit 1;

    if v_alt is not null then
      update public.runden_fragen set runde_id = x.runde_id, "position" = v_pos
      where verein_id = x.verein_id and frage_id = x.frage_id and runde_id = v_alt;
      v_verlegt := v_verlegt + 1;
    else
      insert into public.runden_fragen (verein_id, runde_id, frage_id, "position", erstellt_am)
      values (x.verein_id, x.runde_id, x.frage_id, v_pos, x.erst);
      v_neu := v_neu + 1;
    end if;
  end loop;
  raise notice 'Wochen wiederhergestellt: % neu, % zurückverlegt', v_neu, v_verlegt;
end $$;

alter table public.antworten alter column runde_id set not null;
alter table public.antworten drop constraint antworten_schiedsrichter_frage_unique;
alter table public.antworten
  add constraint antworten_person_frage_woche_unique unique (schiedsrichter_id, frage_id, runde_id);
create index antworten_runde_idx on public.antworten (runde_id);

-- 4. Hilfsfunktionen und Woche beim Speichern setzen ---------------------

-- Laufende Woche, in der die Frage für den Verein der Person steht.
create function private.wochenrunde(p_person uuid, p_frage uuid)
returns uuid language sql stable set search_path = '' as $f$
  select rf.runde_id
  from public.schiedsrichter s
  join public.wochenquiz_zuordnungen_freigegeben rf
    on rf.verein_id = s.verein_id and rf.frage_id = p_frage
  join public.runden r on r.id = rf.runde_id
  where s.id = p_person and now() between r.startet_am and r.endet_am
  order by r.startet_am desc
  limit 1
$f$;

-- Jüngste Antwort einer Person auf eine Frage (für Erklärung, Meldung,
-- Nachbesserung: dort geht es immer um die zuletzt gegebene Antwort).
create function private.letzte_antwort(p_person uuid, p_frage uuid)
returns uuid language sql stable set search_path = '' as $f$
  select a.id from public.antworten a
  where a.schiedsrichter_id = p_person and a.frage_id = p_frage
  order by a.beantwortet_am desc
  limit 1
$f$;

revoke all on function private.wochenrunde(uuid, uuid) from public, anon, authenticated;
revoke all on function private.letzte_antwort(uuid, uuid) from public, anon, authenticated;

create function private.antwort_woche_setzen()
returns trigger language plpgsql set search_path = '' as $f$
begin
  if new.runde_id is null then
    new.runde_id := private.wochenrunde(new.schiedsrichter_id, new.frage_id);
  end if;
  if new.runde_id is null then
    raise exception 'Diese Frage gehört zu keiner laufenden Quizwoche';
  end if;
  return new;
end $f$;

create trigger antworten_woche_setzen
  before insert on public.antworten
  for each row execute function private.antwort_woche_setzen();

-- Joker, Nachfragen, Hinweise: dieselbe Logik mit den Spalten person/frage.
create function private.vorgang_woche_setzen()
returns trigger language plpgsql set search_path = '' as $f$
begin
  if new.runde is null then
    new.runde := private.wochenrunde(new.person, new.frage);
  end if;
  if new.runde is null then
    raise exception 'Diese Frage gehört zu keiner laufenden Quizwoche';
  end if;
  return new;
end $f$;

revoke all on function private.antwort_woche_setzen() from public, anon, authenticated;
revoke all on function private.vorgang_woche_setzen() from public, anon, authenticated;

-- Die drei Tabellen sind beim Einspielen leer (geprüft 21.12.2026).
alter table private.icon_nachfragen add column runde uuid references public.runden(id);
alter table private.quiz_hinweis_einsaetze add column runde uuid references public.runden(id);
alter table private.icon_nachfragen alter column runde set not null;
alter table private.quiz_hinweis_einsaetze alter column runde set not null;
alter table private.quiz_joker_vorgaenge alter column runde set not null;

alter table private.icon_nachfragen drop constraint icon_nachfragen_pkey,
  add constraint icon_nachfragen_pkey primary key (person, frage, runde);
alter table private.quiz_hinweis_einsaetze drop constraint quiz_hinweis_einsaetze_pkey,
  add constraint quiz_hinweis_einsaetze_pkey primary key (person, frage, typ, runde);
alter table private.quiz_joker_vorgaenge drop constraint quiz_joker_vorgaenge_pkey,
  add constraint quiz_joker_vorgaenge_pkey primary key (person, frage, runde);

create trigger icon_nachfragen_woche_setzen before insert on private.icon_nachfragen
  for each row execute function private.vorgang_woche_setzen();
create trigger quiz_hinweis_einsaetze_woche_setzen before insert on private.quiz_hinweis_einsaetze
  for each row execute function private.vorgang_woche_setzen();
create trigger quiz_joker_vorgaenge_woche_setzen before insert on private.quiz_joker_vorgaenge
  for each row execute function private.vorgang_woche_setzen();

-- 5. Antworten abgeben: "schon beantwortet" gilt nur für die laufende Woche

select pg_temp.ersetze('public.antwort_abgeben',
  'where schiedsrichter_id = p_schiedsrichter_id and frage_id = p_frage_id;',
  'where schiedsrichter_id = p_schiedsrichter_id and frage_id = p_frage_id
    and runde_id = private.wochenrunde(p_schiedsrichter_id, p_frage_id);');
select pg_temp.ersetze('public.freitext_antwort_speichern',
  'where schiedsrichter_id = p_schiedsrichter_id and frage_id = p_frage_id;',
  'where schiedsrichter_id = p_schiedsrichter_id and frage_id = p_frage_id
    and runde_id = private.wochenrunde(p_schiedsrichter_id, p_frage_id);');
select pg_temp.ersetze('public.antwort_auswahl_abgeben',
  'where a.schiedsrichter_id=p_schiedsrichter_id and a.frage_id=p_frage_id;',
  'where a.schiedsrichter_id=p_schiedsrichter_id and a.frage_id=p_frage_id and a.runde_id=private.wochenrunde(p_schiedsrichter_id,p_frage_id);');
select pg_temp.ersetze('public.antwort_zahl_abgeben',
  'where a.schiedsrichter_id=p_schiedsrichter_id and a.frage_id=p_frage_id;',
  'where a.schiedsrichter_id=p_schiedsrichter_id and a.frage_id=p_frage_id and a.runde_id=private.wochenrunde(p_schiedsrichter_id,p_frage_id);');
select pg_temp.ersetze('public.freitext_ergaenzung_speichern',
  'and a.bewertungsstatus = ''nachbessern''',
  'and a.id = private.letzte_antwort(p_schiedsrichter_id, p_frage_id)
    and a.bewertungsstatus = ''nachbessern''');
select pg_temp.ersetze('public.freitext_nachbesserung_kontext',
  'and a.bewertungsstatus = ''nachbessern''',
  'and a.id = private.letzte_antwort(p_schiedsrichter_id, p_frage_id)
    and a.bewertungsstatus = ''nachbessern''');
select pg_temp.ersetze('public.entscheidung_antwort_speichern',
  'where a.schiedsrichter_id = p_schiedsrichter_id and a.frage_id = p_frage_id;',
  'where a.schiedsrichter_id = p_schiedsrichter_id and a.frage_id = p_frage_id
    and a.runde_id = private.wochenrunde(p_schiedsrichter_id, p_frage_id);', 2);
select pg_temp.ersetze('public.entscheidung_antwort_speichern',
  'on conflict (schiedsrichter_id, frage_id) do nothing',
  'on conflict (schiedsrichter_id, frage_id, runde_id) do nothing');
select pg_temp.ersetze('public.entscheidung_antwort_speichern_v2',
  'where a.schiedsrichter_id = p_schiedsrichter_id and a.frage_id = p_frage_id;',
  'where a.schiedsrichter_id = p_schiedsrichter_id and a.frage_id = p_frage_id
    and a.runde_id = private.wochenrunde(p_schiedsrichter_id, p_frage_id);');
select pg_temp.ersetze('public.entscheidung_mit_nachfrage_speichern',
  'frage_id=p_frage_id',
  'frage_id=p_frage_id and runde_id=private.wochenrunde(p_schiedsrichter_id,p_frage_id)', 4);
select pg_temp.ersetze('public.entscheidung_mit_nachfrage_speichern',
  'frage=p_frage_id',
  'frage=p_frage_id and runde=private.wochenrunde(p_schiedsrichter_id,p_frage_id)', 3);
select pg_temp.ersetze('public.entscheidung_nachfrage_kontext',
  'where person=p_schiedsrichter_id and frage=p_frage_id;',
  'where person=p_schiedsrichter_id and frage=p_frage_id and runde=private.wochenrunde(p_schiedsrichter_id,p_frage_id);');

-- Joker
select pg_temp.ersetze('public.quiz_hinweisjoker',
  'schiedsrichter_id=p_schiedsrichter_id and frage_id=p_frage_id)',
  'schiedsrichter_id=p_schiedsrichter_id and frage_id=p_frage_id and runde_id=r)');
select pg_temp.ersetze('public.quiz_hinweisjoker',
  'person=p_schiedsrichter_id and frage=p_frage_id',
  'person=p_schiedsrichter_id and frage=p_frage_id and runde=r', 2);
select pg_temp.ersetze('private.quiz_joker_aktion',
  'where person=p_person and frage=p_frage',
  'where person=p_person and frage=p_frage and runde=v_runde', 3);
select pg_temp.ersetze('private.quiz_joker_aktion',
  'a.schiedsrichter_id=p_person and a.frage_id=p_frage)',
  'a.schiedsrichter_id=p_person and a.frage_id=p_frage and a.runde_id=v_runde)');
select pg_temp.ersetze('private.quiz_joker_aktion',
  'on conflict(person,frage)', 'on conflict(person,frage,runde)', 3);
select pg_temp.ersetze('public.mein_jokerbestand',
  'e.frage=rf.frage_id', 'e.frage=rf.frage_id and e.runde=rf.runde_id');

-- 6. Eigene Antworten, Statistik, Serie, Erinnerung ----------------------

select pg_temp.ersetze('public.meine_antworten',
  'left join public.antworten a on a.frage_id = f.id and a.schiedsrichter_id = p_schiedsrichter_id',
  'left join public.antworten a on a.frage_id = f.id and a.schiedsrichter_id = p_schiedsrichter_id and a.runde_id = rf.runde_id');
select pg_temp.ersetze('public.meine_antworten_v2',
  'left join public.antworten a on a.frage_id=f.id and a.schiedsrichter_id=p_schiedsrichter_id',
  'left join public.antworten a on a.frage_id=f.id and a.schiedsrichter_id=p_schiedsrichter_id and a.runde_id=rf.runde_id');
select pg_temp.ersetze('public.meine_antworten_v2',
  'n.frage=f.id', 'n.frage=f.id and n.runde=rf.runde_id');
select pg_temp.ersetze('public.meine_quizwochen_fragen',
  'left join public.antworten a on a.frage_id=f.id and a.schiedsrichter_id=p_schiedsrichter_id',
  'left join public.antworten a on a.frage_id=f.id and a.schiedsrichter_id=p_schiedsrichter_id and a.runde_id=rf.runde_id');
select pg_temp.ersetze('public.meine_quiz_statistik',
  'left join public.antworten a on a.frage_id = wf.frage_id and a.schiedsrichter_id = p_schiedsrichter_id',
  'left join public.antworten a on a.frage_id = wf.frage_id and a.schiedsrichter_id = p_schiedsrichter_id and a.runde_id = wf.runde_id');
select pg_temp.ersetze('public.meine_sammelstatistik',
  'left join public.antworten a on a.frage_id=rf.frage_id and a.schiedsrichter_id=p_schiedsrichter_id',
  'left join public.antworten a on a.frage_id=rf.frage_id and a.schiedsrichter_id=p_schiedsrichter_id and a.runde_id=rf.runde_id');
select pg_temp.ersetze('public.meine_wochenserie_basis',
  'left join public.antworten a on a.frage_id=rf.frage_id and a.schiedsrichter_id=p_schiedsrichter_id',
  'left join public.antworten a on a.frage_id=rf.frage_id and a.schiedsrichter_id=p_schiedsrichter_id and a.runde_id=rf.runde_id');
select pg_temp.ersetze('public.schiri_push_quiz_offen',
  'and a.frage_id = rf.frage_id', 'and a.frage_id = rf.frage_id and a.runde_id = rf.runde_id');
select pg_temp.ersetze('public.benachrichtigung_quiz_pruefen_trigger',
  'where rf.verein_id = v_schiri.verein_id and rf.frage_id = new.frage_id',
  'where rf.verein_id = v_schiri.verein_id and rf.frage_id = new.frage_id and rf.runde_id = new.runde_id');
select pg_temp.ersetze('public.benachrichtigung_quiz_pruefen_trigger',
  'where a.schiedsrichter_id = new.schiedsrichter_id;',
  'where a.schiedsrichter_id = new.schiedsrichter_id and a.runde_id = v_runde.runde_id;');
select pg_temp.ersetze('public.erklaerung_kontext_laden',
  'a.frage_id = p_frage_id and a.bewertungsstatus = ''nachbessern''',
  'a.frage_id = p_frage_id and a.id = private.letzte_antwort(p_schiedsrichter_id, p_frage_id) and a.bewertungsstatus = ''nachbessern''');
select pg_temp.ersetze('public.erklaerung_kontext_laden',
  'join public.antworten a on a.frage_id = f.id and a.schiedsrichter_id = p_schiedsrichter_id',
  'join public.antworten a on a.frage_id = f.id and a.schiedsrichter_id = p_schiedsrichter_id and a.id = private.letzte_antwort(p_schiedsrichter_id, p_frage_id)');
select pg_temp.ersetze('public.meldung_frage_abgeben',
  'where rf.verein_id = v_verein and rf.frage_id = p_frage_id;',
  'where rf.verein_id = v_verein and rf.frage_id = p_frage_id
  order by (select r.startet_am from public.runden r where r.id = rf.runde_id) desc
  limit 1;');
select pg_temp.ersetze('public.meldung_frage_abgeben',
  'and a.frage_id = p_frage_id;',
  'and a.frage_id = p_frage_id
    and a.id = private.letzte_antwort(p_schiedsrichter_id, p_frage_id);');
select pg_temp.ersetze('public.wochen_fragen',
  'join wochen_frage_nummern nr on nr.verein_id = rf.verein_id and nr.frage_id = rf.frage_id',
  'join wochen_frage_nummern nr on nr.verein_id = rf.verein_id and nr.frage_id = rf.frage_id and nr.runde_id = rf.runde_id');

-- Üben, Gästequiz, Wiederholung: maßgeblich ist der letzte Lauf der Frage.
select pg_temp.ersetze(fn,
  'runden_fragen rf on rf.frage_id = f.id and rf.verein_id = v_verein',
  'private.frage_letzter_lauf rf on rf.frage_id = f.id and rf.verein_id = v_verein', n)
from (values ('public.gast_antwort_pruefen', 1), ('public.gast_fragen_liste', 1),
             ('public.historie_antwort_abgeben', 1), ('public.historie_fortschritt_auffuellen', 1),
             ('public.historie_freitext_antwort_speichern', 1), ('public.historie_freitext_kontext_laden', 1),
             ('public.obmann_wiederholung_stufen', 2), ('public.obmann_wiederholung_uebersicht', 2),
             ('public.obmann_fragen_uebersicht', 1)) as t(fn, n);
select pg_temp.ersetze('public.obmann_fragen_uebersicht',
  'runden_fragen rfg on rfg.frage_id = f.id and rfg.verein_id = v_gast_verein',
  'private.frage_letzter_lauf rfg on rfg.frage_id = f.id and rfg.verein_id = v_gast_verein');

-- 7. Obmann-Auswertungen: Antwort und Woche gehören zusammen -------------

select pg_temp.ersetze('public.obmann_dashboard_woche',
  'select f2.id
    from fragen f2',
  'select f2.id, rf2.runde_id
    from fragen f2');
select pg_temp.ersetze('public.obmann_dashboard_woche',
  'a.frage_id in (select id from wochenfragen)',
  '(a.frage_id, a.runde_id) in (select id, runde_id from wochenfragen)', 2);
select pg_temp.ersetze(fn,
  'join runden_fragen rf on rf.frage_id = a.frage_id and rf.verein_id = s.verein_id',
  'join runden_fragen rf on rf.frage_id = a.frage_id and rf.verein_id = s.verein_id and rf.runde_id = a.runde_id')
from (values ('public.obmann_eingang'), ('public.obmann_eingang_zaehler')) as t(fn);
select pg_temp.ersetze('public.obmann_quiz_aktivitaet_runde',
  'join public.runden_fragen rf on rf.frage_id = a.frage_id and rf.verein_id = s.verein_id',
  'join public.runden_fragen rf on rf.frage_id = a.frage_id and rf.verein_id = s.verein_id and rf.runde_id = a.runde_id');
select pg_temp.ersetze(fn,
  'on a.frage_id = f.id
   and exists',
  'on a.frage_id = f.id and a.runde_id = rf.runde_id
   and exists')
from (values ('public.obmann_fragen_woche'), ('public.obmann_trend_wochen')) as t(fn);
select pg_temp.ersetze('public.obmann_wochenauswertung',
  'f2.erstellt_am, nr.frage_nummer', 'f2.erstellt_am, nr.frage_nummer, rf2.runde_id');
select pg_temp.ersetze('public.obmann_wochenauswertung',
  'on a.frage_id = f.id and a.schiedsrichter_id = s.id',
  'on a.frage_id = f.id and a.schiedsrichter_id = s.id and a.runde_id = f.runde_id');
select pg_temp.ersetze('public.obmann_wochenplan',
  'and rf2.runde_id = rd.id', 'and rf2.runde_id = rd.id and a.runde_id = rd.id');
select pg_temp.ersetze('public.obmann_wochenplan',
  'join wochen_frage_nummern nr on nr.verein_id = rf.verein_id and nr.frage_id = rf.frage_id',
  'join wochen_frage_nummern nr on nr.verein_id = rf.verein_id and nr.frage_id = rf.frage_id and nr.runde_id = rf.runde_id');
select pg_temp.ersetze('public.obmann_schiri_stand',
  'a.frage_id in (select frage_id from woche)',
  'a.frage_id in (select frage_id from woche) and a.runde_id = v_runde');
select pg_temp.ersetze('public.obmann_staerken_schwaechen',
  'select distinct
      rf.frage_id,',
  'select distinct
      rf.runde_id,
      rf.frage_id,');
select pg_temp.ersetze(fn,
  'and a.schiedsrichter_id = p.id',
  'and a.schiedsrichter_id = p.id
   and a.runde_id = wf.runde_id')
from (values ('public.obmann_analyse_punkte'), ('public.obmann_staerken_schwaechen'),
             ('public.obmann_wochen_matrix')) as t(fn);
select pg_temp.ersetze('public.obmann_person_verlauf',
  'on a.frage_id = f.id and a.schiedsrichter_id = v_schiedsrichter_id',
  'on a.frage_id = f.id and a.schiedsrichter_id = v_schiedsrichter_id and a.runde_id = rf.runde_id');
select pg_temp.ersetze('public.obmann_woche_antworten_zuruecksetzen',
  'and v.frage in (', 'and v.runde=p_runde_id and v.frage in (');
select pg_temp.ersetze('public.obmann_woche_antworten_zuruecksetzen',
  'and frage_id in (', 'and runde_id = p_runde_id and frage_id in (');

-- 8. Wochenplanung: gelaufene Wochen bleiben erhalten --------------------

select pg_temp.ersetze('public.obmann_frage_neu_einordnen',
  'on conflict (verein_id, frage_id) do update
      set runde_id = excluded.runde_id,
          ',
  'on conflict (verein_id, runde_id, frage_id) do update
      set ');
select pg_temp.ersetze('public.obmann_frage_neu_einordnen',
  'v_i := 0;',
  '-- Aus noch offenen Wochen wird die Frage herausgenommen (verschoben),
  -- gelaufene Wochen behalten sie.
  delete from runden_fragen rf using runden r
  where r.id = rf.runde_id and rf.verein_id = v_verein and rf.frage_id = p_frage_id
    and rf.runde_id <> p_ziel_runde_id and r.endet_am > now();

  v_i := 0;');

create or replace function public.obmann_frage_verschieben(p_passwort text, p_frage_id uuid, p_runde_id uuid default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_verein uuid;
  v_naechste integer;
  v_start timestamptz;
begin
  v_verein := obmann_verein(p_passwort);

  if p_runde_id is not null then
    select r.startet_am into v_start from runden r where r.id = p_runde_id;
    if v_start is not null and v_start > now()
       and exists (select 1 from fragen f where f.id = p_frage_id and f.in_bearbeitung) then
      raise exception 'Frage ist als "in Bearbeitung" markiert und kann nicht in eine kuenftige Woche gelegt werden';
    end if;
  end if;

  -- Verschieben und Herausnehmen betreffen nur Wochen, die noch nicht zu
  -- Ende sind. Eine gelaufene Woche behält ihre Fragen und Antworten; wird
  -- eine solche Frage neu eingeplant, läuft sie ein weiteres Mal.
  delete from runden_fragen rf using runden r
  where r.id = rf.runde_id and rf.verein_id = v_verein and rf.frage_id = p_frage_id
    and r.endet_am > now() and rf.runde_id is distinct from p_runde_id;

  if p_runde_id is null then
    return;
  end if;

  -- Beim Verschieben hinten anhaengen.
  select coalesce(max(rf."position"), -1) + 1 into v_naechste
  from runden_fragen rf
  where rf.verein_id = v_verein and rf.runde_id = p_runde_id;

  insert into runden_fragen (verein_id, runde_id, frage_id, "position")
  values (v_verein, p_runde_id, p_frage_id, v_naechste)
  on conflict (verein_id, runde_id, frage_id) do update
    set "position" = excluded."position";
end;
$function$;

-- 9. Obmann-Korrektur: welche Woche? -------------------------------------
-- Neu: optional p_runde_id. Ohne Angabe gilt die zuletzt gelaufene Woche
-- der Frage (für Fragen, die nur einmal liefen, ändert sich nichts).

drop function public.obmann_antwort_ueberschreiben(text, text, uuid, text, text);

create function public.obmann_antwort_ueberschreiben(
  p_passwort text, p_schiedsrichter text, p_frage_id uuid, p_aktion text,
  p_option text default null, p_runde_id uuid default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_verein uuid;
  v_schiedsrichter_id uuid;
  v_antworttyp text;
  v_auswahl text[];
  v_runde uuid;
begin
  v_verein := public.obmann_verein(p_passwort);

  if p_aktion not in ('richtig', 'falsch', 'zuruecksetzen') then
    raise exception 'Ungueltige Aktion';
  end if;

  select id into v_schiedsrichter_id
  from public.schiedsrichter
  where name = p_schiedsrichter and verein_id = v_verein;

  if v_schiedsrichter_id is null then
    raise exception 'Schiedsrichter nicht gefunden';
  end if;

  select coalesce(nullif(antworttyp, ''), 'multiple_choice')
  into v_antworttyp
  from public.fragen
  where id = p_frage_id;

  if v_antworttyp is null then
    raise exception 'Frage nicht gefunden';
  end if;

  select rf.runde_id into v_runde
  from public.runden_fragen rf
  join public.runden r on r.id = rf.runde_id
  where rf.verein_id = v_verein and rf.frage_id = p_frage_id
    and (p_runde_id is null or rf.runde_id = p_runde_id)
    and r.startet_am <= now()
  order by r.startet_am desc
  limit 1;

  if v_runde is null then
    raise exception 'Die Frage lief in dieser Woche nicht';
  end if;

  if p_aktion = 'zuruecksetzen' then
    delete from private.quiz_joker_vorgaenge
    where person = v_schiedsrichter_id and frage = p_frage_id and runde = v_runde;
    delete from public.antworten
    where schiedsrichter_id = v_schiedsrichter_id and frage_id = p_frage_id and runde_id = v_runde;
    return;
  end if;

  if p_option is not null then
    if v_antworttyp = 'mehrfachauswahl' then
      v_auswahl := regexp_split_to_array(lower(regexp_replace(p_option, '\s+', '', 'g')), ',');

      if cardinality(v_auswahl) = 0
         or cardinality(v_auswahl) <> (select count(distinct wert) from unnest(v_auswahl) wert)
         or exists (
           select 1 from unnest(v_auswahl) wert
           where wert !~ '^[a-h]$'
              or not exists (
                select 1 from public.frage_antwortoptionen o
                where o.frage_id = p_frage_id and o.schluessel = wert)) then
        raise exception 'Ungueltige Antwortauswahl';
      end if;
    else
      if p_option !~ '^[a-h]$' or not exists (
        select 1
        from public.fragen f
        where f.id = p_frage_id
          and (
            exists (
              select 1 from public.frage_antwortoptionen o
              where o.frage_id = f.id and o.schluessel = p_option)
            or (
              not exists (
                select 1 from public.frage_antwortoptionen o2
                where o2.frage_id = f.id)
              and ((p_option = 'a' and f.option_a is not null)
                or (p_option = 'b' and f.option_b is not null)
                or (p_option = 'c' and f.option_c is not null))))) then
        raise exception 'Ungueltige Option';
      end if;
    end if;
  end if;

  insert into public.antworten (
    schiedsrichter_id, frage_id, runde_id, gegebene_option, gegebene_auswahl,
    korrekt, bewertungsstatus, manuell_korrigiert, beantwortet_am
  )
  values (
    v_schiedsrichter_id,
    p_frage_id,
    v_runde,
    case when v_antworttyp <> 'mehrfachauswahl' then p_option else null end,
    case when v_antworttyp = 'mehrfachauswahl' then v_auswahl else null end,
    p_aktion = 'richtig',
    case when p_aktion = 'richtig' then 'richtig' else 'falsch' end,
    true,
    now()
  )
  on conflict (schiedsrichter_id, frage_id, runde_id) do update
    set gegebene_option = case
          when p_option is null then antworten.gegebene_option
          else excluded.gegebene_option
        end,
        gegebene_auswahl = case
          when p_option is null then antworten.gegebene_auswahl
          else excluded.gegebene_auswahl
        end,
        korrekt = excluded.korrekt,
        bewertungsstatus = excluded.bewertungsstatus,
        manuell_korrigiert = true,
        beantwortet_am = now();
end;
$function$;

revoke all on function public.obmann_antwort_ueberschreiben(text, text, uuid, text, text, uuid) from public;
grant execute on function public.obmann_antwort_ueberschreiben(text, text, uuid, text, text, uuid)
  to anon, authenticated, service_role;
