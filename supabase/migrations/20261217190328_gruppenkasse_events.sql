-- Gruppenkasse (200 € Gruppenzuschlag je Soll-Saison) als Ort für Event-Geld.
-- 1. Vereinsbestellungen können einer Soll-Saison der Gruppenkasse zugeordnet
--    werden (gruppe_soll_jahr). Sie zählen dann gegen die 200 €.
-- 2. Soccer-Golf (17.10.2026, 151 €, "200€ Eventpauschale") gehört zur
--    Soll-Saison 2025/26. Die Kasse 2025 wird dafür nachträglich angelegt.
-- 3. Die laufende Saison erscheint als "erwartet", solange das Soll nicht
--    bestätigt ist (eigener Schlüssel, damit ältere App-Builds nichts
--    fälschlich als verfügbar ansehen).
alter table schiri_beschaffung_intern.bestellung add column if not exists gruppe_soll_jahr integer
  check (gruppe_soll_jahr between 2020 and 2100);

do $$
declare v uuid;
begin
  select id into v from public.vereine where oeffentliche_kennung='loebtauer-kickers';
  if v is null then return; end if;
  insert into schiri_beschaffung_intern.gruppenkasse(verein_id,soll_jahr,grund,bestaetigt_am)
    values(v,2025,'Soll 2025/26 erfüllt · Eventpauschale für Soccer-Golf am 17.10.2026','2026-10-17 12:00+02')
    on conflict do nothing;
  update schiri_beschaffung_intern.bestellung set gruppe_soll_jahr=2025
    where verein_id=v and id='40602587-9dc1-4765-9496-859e19529d45' and gruppe_soll_jahr is null;
end $$;

create or replace function schiri_beschaffung_intern.gruppenkasse_ausgaben(p_verein uuid,p_jahr integer)
returns table(betrag bigint, bezahlt bigint) language sql stable set search_path to '' as $$
  select coalesce(sum(x.cent),0)::bigint, coalesce(sum(x.cent) filter(where x.bezahlt),0)::bigint from (
    select a.summe_cent cent, a.status='bezahlt' bezahlt from schiri_beschaffung_intern.abrechnung a
      where a.verein_id=p_verein and a.soll_jahr=p_jahr and a.art='gruppe'
    union all
    select coalesce(nullif(b.bezahlt_cent,0),b.vorgeschlagen_cent), b.bezahlt_am is not null
      from schiri_beschaffung_intern.bestellung b
      where b.verein_id=p_verein and b.gruppe_soll_jahr=p_jahr) x;
$$;
revoke all on function schiri_beschaffung_intern.gruppenkasse_ausgaben(uuid,integer) from public,anon,authenticated;

create or replace function pg_temp.umschreiben(p_sig text, p_alt text, p_neu text) returns void
language plpgsql as $$
declare d text; n integer;
begin
  d := pg_get_functiondef(p_sig::regprocedure);
  n := (length(d) - length(replace(d, p_alt, ''))) / length(p_alt);
  if n <> 1 then raise exception '% : Stelle % mal gefunden', p_sig, n; end if;
  execute replace(d, p_alt, p_neu);
end $$;

select pg_temp.umschreiben('schiri_beschaffung_intern.abrechnungsstand(uuid)',
$a$    'gruppenkasse',coalesce((select jsonb_agg(jsonb_build_object('jahr',k.soll_jahr,'frei_cent',20000-coalesce(g.betrag,0),
       'bezahlt_cent',coalesce(g.bezahlt,0)) order by k.soll_jahr desc)
      from schiri_beschaffung_intern.gruppenkasse k left join lateral (select sum(a.summe_cent) betrag,
        sum(a.summe_cent) filter(where a.status='bezahlt') bezahlt from schiri_beschaffung_intern.abrechnung a
        where a.verein_id=k.verein_id and a.soll_jahr=k.soll_jahr and a.art='gruppe') g on true where k.verein_id=p_verein),'[]'::jsonb));$a$,
$a$    'gruppenkasse',coalesce((select jsonb_agg(jsonb_build_object('jahr',k.soll_jahr,'frei_cent',20000-g.betrag,
       'bezahlt_cent',g.bezahlt,'ausgaben',coalesce((select jsonb_agg(jsonb_build_object('titel',e.titel,'am',e.am,'cent',e.cent) order by e.am)
         from (select a.titel,a.event_am am,a.summe_cent cent from schiri_beschaffung_intern.abrechnung a
                 where a.verein_id=k.verein_id and a.soll_jahr=k.soll_jahr and a.art='gruppe'
               union all
               select b.artikel,coalesce(b.bezahlt_am,b.erstellt_am::date),coalesce(nullif(b.bezahlt_cent,0),b.vorgeschlagen_cent)
                 from schiri_beschaffung_intern.bestellung b where b.verein_id=k.verein_id and b.gruppe_soll_jahr=k.soll_jahr) e),'[]'::jsonb))
       order by k.soll_jahr desc)
      from schiri_beschaffung_intern.gruppenkasse k
      cross join lateral schiri_beschaffung_intern.gruppenkasse_ausgaben(k.verein_id,k.soll_jahr) g
      where k.verein_id=p_verein),'[]'::jsonb),
    'gruppenkasse_erwartet',(select jsonb_build_object('jahr',y.j,'cent',20000) from
      (select schiri_saison_intern.saison(p_verein,(now() at time zone 'Europe/Berlin')::date) j) y
      where y.j is not null and not exists(select from schiri_beschaffung_intern.gruppenkasse k
        where k.verein_id=p_verein and k.soll_jahr=y.j)));$a$);

select pg_temp.umschreiben('public.obmann_abrechnung_anlegen(text,uuid,text,text,integer,text,text,uuid[],integer,date)',
$a$    select coalesce(sum(a.summe_cent),0) into summe from schiri_beschaffung_intern.abrechnung a
      where a.verein_id=v and a.art='gruppe' and a.soll_jahr=p_soll_jahr;$a$,
$a$    select g.betrag into summe from schiri_beschaffung_intern.gruppenkasse_ausgaben(v,p_soll_jahr) g;$a$);
