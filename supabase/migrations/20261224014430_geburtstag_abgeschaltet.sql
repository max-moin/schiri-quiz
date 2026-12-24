-- Geburtstag komplett raus (Max, 24.12.2026): keine Mail, keine Liste, keine
-- Geschenkbox, keine Erfassung. Die Signaturen bleiben, damit bereits
-- installierte App-Versionen weiter speichern können; ein mitgeschicktes
-- Geburtsdatum wird ignoriert. Gespeicherte Werte löscht diese Migration nicht.

select cron.unschedule(jobid) from cron.job where jobname = 'obmann-geburtstage-berlin';
drop function if exists public.obmann_geburtstagsmails_einreihen(timestamptz);
drop function if exists public.obmann_geburtstage(text);
drop function if exists public.geburtstag_naechster(date, date);

create or replace function public.obmann_stammdaten_laden(p_passwort text, p_schiedsrichter text)
returns table(geburtsdatum date, liga_einstufung text, schiedsrichter_seit date, bemerkungen text)
language plpgsql security definer set search_path to 'public' as $function$
declare v_verein uuid;
begin
  v_verein := obmann_verein(p_passwort);
  return query
  select null::date, s.liga_einstufung, s.schiedsrichter_seit, s.bemerkungen
  from schiedsrichter s
  where s.name = p_schiedsrichter and s.verein_id = v_verein;
end $function$;

create or replace function public.obmann_stammdaten_speichern(p_passwort text, p_schiedsrichter text,
  p_geburtsdatum date default null, p_liga_einstufung text default null,
  p_schiedsrichter_seit date default null, p_bemerkungen text default null)
returns void language plpgsql security definer set search_path to 'public' as $function$
declare v_verein uuid;
begin
  v_verein := obmann_verein(p_passwort);
  update schiedsrichter
  set liga_einstufung = p_liga_einstufung,
      schiedsrichter_seit = p_schiedsrichter_seit,
      bemerkungen = p_bemerkungen
  where name = p_schiedsrichter and verein_id = v_verein;
  if not found then raise exception 'Schiedsrichter nicht gefunden'; end if;
end $function$;

create or replace function public.obmann_schiedsrichter_anlegen(p_passwort text, p_name text, p_pin text,
  p_geburtsdatum date default null, p_liga_einstufung text default null, p_schiedsrichter_seit date default null,
  p_bemerkungen text default null, p_ist_test boolean default false)
returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare v_verein uuid; v_name text; v_pin text; v_id uuid;
begin
  v_verein := obmann_verein(p_passwort);
  v_name := btrim(coalesce(p_name, ''));
  v_pin  := btrim(coalesce(p_pin, ''));
  if v_name = '' then raise exception 'Name darf nicht leer sein'; end if;
  if v_pin !~ '^[0-9]{4}$' then raise exception 'PIN muss aus genau 4 Ziffern bestehen'; end if;
  -- Namen müssen nur innerhalb des Vereins eindeutig sein.
  if exists(select 1 from schiedsrichter where lower(name) = lower(v_name) and verein_id = v_verein) then
    raise exception 'Es gibt bereits einen Schiedsrichter mit diesem Namen';
  end if;
  insert into schiedsrichter (verein_id, name, pin, aktiv, ist_test, liga_einstufung, schiedsrichter_seit, bemerkungen)
  values (v_verein, v_name, v_pin, true, coalesce(p_ist_test, false), p_liga_einstufung, p_schiedsrichter_seit,
          nullif(btrim(coalesce(p_bemerkungen, '')), ''))
  returning id into v_id;
  return v_id;
end $function$;

create or replace function public.meine_wochenserie_mit_joker(p_schiedsrichter_id uuid, p_pin text)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare v_basis jsonb; v_joker jsonb;
begin
  perform public.schiri_pin_pruefen(p_schiedsrichter_id,p_pin);
  -- Sperrt die Person: kein doppelter Jokerverbrauch.
  perform 1 from public.schiedsrichter s where s.id=p_schiedsrichter_id for update;
  perform private.joker_belohnungen_sync(p_schiedsrichter_id);
  v_basis:=public.meine_wochenserie_basis(p_schiedsrichter_id,p_pin);
  select coalesce(jsonb_agg(w.value||jsonb_build_object('joker_gerettet',exists(
    select 1 from public.geburtstagsjoker j where j.schiedsrichter_id=p_schiedsrichter_id and j.runde_id=(w.value->>'runde_id')::uuid) or exists(select 1 from private.jokerbestand j where j.person=p_schiedsrichter_id and j.typ='serienjoker' and j.verbraucht_am is not null and j.runde=(w.value->>'runde_id')::uuid))),'[]')
    into v_joker from jsonb_array_elements(v_basis->'wochen') w;
  v_basis:=jsonb_set(v_basis,'{wochen}',v_joker);
  select coalesce(jsonb_agg(jsonb_build_object('jahr',j.jahr,'gueltig_bis',j.gueltig_bis) order by j.gueltig_bis),'[]')
    into v_joker from public.geburtstagsjoker j where j.schiedsrichter_id=p_schiedsrichter_id
      and j.runde_id is null;
  select v_joker||coalesce(jsonb_agg(jsonb_build_object('id',j.id)),'[]') into v_joker from private.jokerbestand j join private.jokerboxen b on b.id=j.box where j.person=p_schiedsrichter_id and j.typ='serienjoker' and j.verbraucht_am is null and not b.widerrufen;
  return v_basis||jsonb_build_object('joker',v_joker,'belohnungen',public.mein_jokerbestand(p_schiedsrichter_id,p_pin));
end $function$;

-- Boxen gibt es weiter für bestätigte Teilnahmen und je vier Quizwochen.
create or replace function private.joker_belohnungen_sync(p_person uuid)
returns void language plpgsql security definer set search_path to '' as $function$
declare s public.schiedsrichter; heute date:=(now() at time zone 'Europe/Berlin')::date;
basis jsonb; w jsonb; anzahl int:=0; i int;
begin
 select * into s from public.schiedsrichter where id=p_person for update;
 if not s.aktiv or s.ist_test then return; end if;
 insert into private.jokerboxen(person,quelle,schluessel,verdient_am)
 select p_person,'Bestätigte Teilnahme: '||t.titel,'teilnahme:'||t.id,n.bestaetigt_am
 from public.fortbildung_nachweise n join public.termine t on t.id=n.termin_id
 where n.schiedsrichter_id=p_person and n.gewertet and t.verein_id=s.verein_id
  and (t.art in ('lehrabend','hausregeltest') or t.punkte_art in ('rla','hrt'))
  and t.datum>=date '2026-10-18' and t.datum<=heute
  and n.bestaetigt_am>=timestamptz '2026-10-18 00:00:00 Europe/Berlin'
 on conflict do nothing;
 -- Corrections do not mint duplicates. Unused gifts are unavailable while a
 -- confirmed attendance has been revoked; consumed gifts remain auditable.
 update private.jokerboxen b set widerrufen=not exists(
  select 1 from public.fortbildung_nachweise n where n.schiedsrichter_id=p_person
   and 'teilnahme:'||n.termin_id=b.schluessel and n.gewertet)
 where b.person=p_person and not b.manuell_widerrufen and b.schluessel like 'teilnahme:%';
 basis:=public.meine_wochenserie_basis(p_person,s.pin);
 for w in select value from jsonb_array_elements(basis->'wochen') loop
  if (w->>'startet_am')::timestamptz>=timestamptz '2026-10-18 00:00:00 Europe/Berlin'
   and (w->>'fragen_gesamt')::int>0 and (w->>'beantwortet')::int>=(w->>'fragen_gesamt')::int then anzahl:=anzahl+1; end if;
 end loop;
 for i in 1..(anzahl/4) loop
  insert into private.jokerboxen(person,quelle,schluessel) values(p_person,'Vier vollständige Quizwochen','vier-wochen:'||i) on conflict do nothing;
 end loop;
end $function$;
