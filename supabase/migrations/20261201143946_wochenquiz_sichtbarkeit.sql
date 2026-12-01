-- Nur Sichtbarkeit je Verein und bestehender Kalenderwoche.
set local lock_timeout='3s';

create table private.wochenquiz_sichtbarkeit (
  verein_id uuid not null references public.vereine(id) on delete cascade,
  runde_id uuid not null references public.runden(id) on delete cascade,
  sichtbar boolean not null,
  primary key (verein_id, runde_id)
);
create index wochenquiz_sichtbarkeit_runde_idx on private.wochenquiz_sichtbarkeit(runde_id);
create table private.wochenquiz_bestand (
  einzeln boolean primary key check (einzeln),
  stichtag timestamptz not null
);
insert into private.wochenquiz_bestand values (true, statement_timestamp());
alter table private.wochenquiz_sichtbarkeit enable row level security;
alter table private.wochenquiz_bestand enable row level security;
revoke all on private.wochenquiz_sichtbarkeit,private.wochenquiz_bestand from public,anon,authenticated,service_role;

-- Keine neue Wochen-ID, Zuordnung oder Antwort. Bereits begonnene Wochen behalten
-- standardmäßig ihren bisherigen Stand; künftige Wochen brauchen die Freigabe.
-- Nur der bestehende Service-Dispatch benötigt direkten Lesezugriff auf die View.
create view public.wochenquiz_zuordnungen_freigegeben with (security_barrier=true) as
select rf.*
from public.runden_fragen rf
join public.runden r on r.id = rf.runde_id
cross join private.wochenquiz_bestand b
left join private.wochenquiz_sichtbarkeit s
  on s.runde_id=rf.runde_id and s.verein_id=rf.verein_id
where coalesce(s.sichtbar, r.startet_am <= b.stichtag);
revoke all on public.wochenquiz_zuordnungen_freigegeben from public,anon,authenticated,service_role;
grant select on public.wochenquiz_zuordnungen_freigegeben to service_role;

create function private.wochenquiz_sichtbarkeit_verwalten(
  p_passwort text, p_runden uuid[], p_runde_id uuid, p_sichtbar boolean
) returns table(runde_id uuid, sichtbar boolean)
language plpgsql security definer set search_path='' as $$
declare v_verein uuid;
begin
  v_verein := public.obmann_verein(p_passwort);
  if v_verein is null then raise exception 'Kein Obmann-Zugang.' using errcode='42501'; end if;
  if p_runde_id is not null or p_sichtbar is not null then
    if p_runde_id is null or p_sichtbar is null or p_runden is not null
       or not exists(select 1 from public.runden r where r.id=p_runde_id) then
      raise exception 'Die ausgewählte Quizwoche existiert nicht.' using errcode='22023';
    end if;
    insert into private.wochenquiz_sichtbarkeit (verein_id,runde_id,sichtbar)
    values(v_verein,p_runde_id,p_sichtbar)
    on conflict on constraint wochenquiz_sichtbarkeit_pkey
      do update set sichtbar=excluded.sichtbar;
    return query select p_runde_id,p_sichtbar;
    return;
  end if;
  if p_runden is null or cardinality(p_runden)>1000 then
    raise exception 'Ungültige Wochenliste.' using errcode='22023';
  end if;
  return query
    select r.id, coalesce(s.sichtbar, r.startet_am<=b.stichtag)
    from public.runden r cross join private.wochenquiz_bestand b
    left join private.wochenquiz_sichtbarkeit s on s.runde_id=r.id and s.verein_id=v_verein
    where r.id=any(p_runden);
end $$;
revoke all on function private.wochenquiz_sichtbarkeit_verwalten(text,uuid[],uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function private.wochenquiz_sichtbarkeit_verwalten(text,uuid[],uuid,boolean) to anon,authenticated;

create function public.obmann_wochenquiz_freigaben(p_passwort text, p_runden uuid[])
returns table(runde_id uuid, sichtbar boolean)
language sql security invoker set search_path=''
begin atomic
  select * from private.wochenquiz_sichtbarkeit_verwalten(p_passwort,p_runden,null,null);
end;
create function public.obmann_wochenquiz_freigabe_setzen(p_passwort text,p_runde_id uuid,p_sichtbar boolean)
returns table(runde_id uuid, sichtbar boolean)
language sql security invoker set search_path=''
begin atomic
  select * from private.wochenquiz_sichtbarkeit_verwalten(p_passwort,null,p_runde_id,p_sichtbar);
end;
revoke all on function public.obmann_wochenquiz_freigaben(text,uuid[]),
  public.obmann_wochenquiz_freigabe_setzen(text,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.obmann_wochenquiz_freigaben(text,uuid[]),
  public.obmann_wochenquiz_freigabe_setzen(text,uuid,boolean) to anon,authenticated;

-- Keine parallele Kopie von Bewertungslogik anlegen: Nur die SELECT-Quelle
-- dieser bekannten Teilnehmer-Endpunkte tauschen. Rechte, Parameter, weitere
-- Prüfungen und zwischenzeitlich eingespielte Antwortformate bleiben erhalten.
do $$
declare
  ziel record;
  quelltext text;
  muster constant text := '(\m(from|join)\s+)(public\.)?runden_fragen\M';
begin
  for ziel in select * from (values
    ('public.antwort_abgeben(uuid,uuid,text,text)',2),
    ('public.antwort_auswahl_abgeben(uuid,uuid,text[],text)',1),
    ('public.antwort_zahl_abgeben(uuid,uuid,numeric,text,text)',1),
    ('public.entscheidung_antwort_speichern(uuid,uuid,text,jsonb,boolean,text)',1),
    ('public.entscheidung_kontext_laden(uuid,uuid,text)',1),
    ('public.frage_melde_markierungen(uuid,text)',1),
    ('public.freitext_antwort_speichern(uuid,uuid,text,text,boolean,text,text,text)',1),
    ('public.freitext_kontext_laden(uuid,uuid,text)',1),
    ('public.mein_jokerbestand(uuid,text)',1),
    ('public.meine_antworten(uuid,text)',1),
    ('public.meine_antworten_v2(uuid,text)',1),
    ('public.meine_quiz_statistik(uuid,text,integer)',2),
    ('public.meine_quizwochen_fragen(uuid,text,uuid)',2),
    ('public.meldung_frage_abgeben(uuid,text,uuid,text,text)',1),
    ('public.quiz_hinweisjoker(uuid,text,uuid,text,jsonb)',1),
    ('public.schiri_push_quiz_einreihen()',1),
    ('public.schiri_push_quiz_offen(uuid,uuid,uuid)',2),
    ('public.wochen_fragen(uuid,text)',1),
    ('public.wochen_fragen_v2(uuid,text)',1),
    ('public.wochen_fragen_v3(uuid,text)',1),
    ('private.quiz_joker_aktion(uuid,text,uuid,text,text,jsonb)',1)
  ) as x(signatur,verweise)
  loop
    quelltext := pg_get_functiondef(to_regprocedure(ziel.signatur));
    if quelltext is null or regexp_count(quelltext,muster,1,'i') <> ziel.verweise then
      raise exception 'Unerwarteter Wochenquiz-Funktionsstand: %', ziel.signatur;
    end if;
    execute regexp_replace(quelltext,muster,'\1public.wochenquiz_zuordnungen_freigegeben','gi');
  end loop;
end $$;
