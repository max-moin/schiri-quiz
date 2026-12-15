-- Independent of Sollprämie and the established purchasing approvals.
create schema schiri_saison_intern;
revoke all on schema schiri_saison_intern from public, anon, authenticated;

create table schiri_saison_intern.saisonstart (
  verein_id uuid references public.vereine(id) on delete cascade,
  beginn date not null check (extract(month from beginn) in (7, 8)),
  jahr integer not null check (jahr = extract(year from beginn)),
  primary key (verein_id, jahr)
);
create table schiri_saison_intern.startbudget (
  verein_id uuid primary key references public.vereine(id) on delete cascade,
  jahr integer not null,
  aktiviert_am timestamptz not null default now()
);
create table schiri_saison_intern.personenbeginn (
  person_id uuid primary key references public.schiedsrichter(id) on delete cascade,
  jahr integer not null
);
create table schiri_saison_intern.buchung (
  id uuid primary key,
  person_id uuid not null references public.schiedsrichter(id) on delete cascade,
  saison integer not null,
  betrag integer not null check (betrag <> 0),
  quelle text not null check (quelle in ('manuell','bestellung','korrektur')),
  anfrage_id uuid unique,
  storno_von uuid unique references schiri_saison_intern.buchung(id),
  notiz text not null check (length(notiz) between 1 and 200),
  status text not null check (status in ('gebucht','pruefen')),
  zeit timestamptz not null default now()
);
create index on schiri_saison_intern.buchung(person_id, zeit desc);
create table schiri_saison_intern.anteil (
  buchung_id uuid references schiri_saison_intern.buchung(id) on delete cascade,
  jahr integer,
  cent integer not null check (cent <> 0),
  primary key (buchung_id, jahr)
);
alter table schiri_saison_intern.saisonstart enable row level security;
alter table schiri_saison_intern.startbudget enable row level security;
alter table schiri_saison_intern.personenbeginn enable row level security;
alter table schiri_saison_intern.buchung enable row level security;
alter table schiri_saison_intern.anteil enable row level security;

create function schiri_saison_intern.saison(p_verein uuid, p_tag date) returns integer
language sql stable set search_path = '' as $$
  select y - case when p_tag < coalesce((select s.beginn from schiri_saison_intern.saisonstart s
    where s.verein_id=p_verein and s.jahr=y), make_date(y,7,1)) then 1 else 0 end
  from (select extract(year from p_tag)::integer y) q;
$$;

create function schiri_saison_intern.rest(p_person uuid, p_jahr integer)
returns table(jahr integer, cent integer) language sql stable set search_path = '' as $$
  select y, (10000 - coalesce(sum(a.cent),0))::integer
  from public.schiedsrichter s join schiri_saison_intern.startbudget k on k.verein_id=s.verein_id
  left join schiri_saison_intern.personenbeginn e on e.person_id=s.id
  cross join lateral generate_series(greatest(k.jahr,coalesce(e.jahr,k.jahr),p_jahr-4),p_jahr) y
  left join schiri_saison_intern.buchung b on b.person_id=s.id
  left join schiri_saison_intern.anteil a on a.buchung_id=b.id and a.jahr=y
  where s.id=p_person and s.aktiv and not coalesce(s.ist_test,false)
  group by y order by y;
$$;

create function schiri_saison_intern.person_stand(p_person uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('jahr',w.jahr,'aktiviert',k.jahr is not null,
    'berechtigt',g.berechtigt,'nutzbar_ab',coalesce(e.jahr,k.jahr),
    'rest_cent',case when g.berechtigt then g.rest end,'saisons',g.saisons,
    'buchungen',coalesce((select jsonb_agg(to_jsonb(b) order by b.zeit desc) from
      (select id, saison, betrag, quelle, notiz, status, zeit, storno_von from schiri_saison_intern.buchung
       where person_id=s.id order by zeit desc limit 25) b),'[]'::jsonb))
  from public.schiedsrichter s join public.vereine v on v.id=s.verein_id and v.oeffentliche_kennung='loebtauer-kickers'
  cross join lateral (select schiri_saison_intern.saison(s.verein_id,(now() at time zone 'Europe/Berlin')::date) jahr) w
  left join schiri_saison_intern.startbudget k on k.verein_id=s.verein_id
  left join schiri_saison_intern.personenbeginn e on e.person_id=s.id
  cross join lateral (select count(*)>0 berechtigt, sum(r.cent) rest,
     coalesce(jsonb_agg(jsonb_build_object('jahr',r.jahr,'cent',r.cent) order by r.jahr),'[]'::jsonb) saisons
     from schiri_saison_intern.rest(s.id,w.jahr) r) g
  where s.id=p_person and s.aktiv and not coalesce(s.ist_test,false);
$$;

create function schiri_saison_intern.abbuchen(p_person uuid,p_jahr integer,p_cent integer,p_id uuid,
  p_quelle text,p_notiz text,p_anfrage uuid default null) returns void
language plpgsql set search_path = '' as $$
declare frei integer; offen integer:=p_cent; teil record; anteil_cent integer;
begin
  perform 1 from public.schiedsrichter where id=p_person for update;
  if exists(select from schiri_saison_intern.buchung where anfrage_id=p_anfrage) then return; end if;
  if exists(select from schiri_saison_intern.buchung where id=p_id) then
    if exists(select from schiri_saison_intern.buchung where id=p_id and person_id=p_person and saison=p_jahr
      and betrag=p_cent and quelle=p_quelle and notiz=p_notiz) then return; end if;
    raise exception 'Die vorige Buchung wurde bereits gespeichert. Bitte neu laden.';
  end if;
  select coalesce(sum(cent),0) into frei from schiri_saison_intern.rest(p_person,p_jahr);
  if p_cent>frei then
    if p_anfrage is null then raise exception 'Das verfügbare Guthaben reicht für diese Buchung nicht.'; end if;
    insert into schiri_saison_intern.buchung(id,person_id,saison,betrag,quelle,anfrage_id,notiz,status)
      values(p_id,p_person,p_jahr,p_cent,p_quelle,p_anfrage,p_notiz,'pruefen');
    return;
  end if;
  insert into schiri_saison_intern.buchung(id,person_id,saison,betrag,quelle,anfrage_id,notiz,status)
    values(p_id,p_person,p_jahr,p_cent,p_quelle,p_anfrage,p_notiz,'gebucht');
  for teil in select * from schiri_saison_intern.rest(p_person,p_jahr) r where r.cent>0 order by r.jahr loop
    exit when offen=0;
    anteil_cent:=least(offen,teil.cent);
    insert into schiri_saison_intern.anteil values(p_id,teil.jahr,anteil_cent);
    offen:=offen-anteil_cent;
  end loop;
end $$;

create function public.verein_aktive_saison(p_seitenschluessel text) returns integer
language sql stable security definer set search_path = '' as $$
  select schiri_saison_intern.saison(v.id,(now() at time zone 'Europe/Berlin')::date)
  from public.vereine v where v.oeffentliche_kennung=p_seitenschluessel;
$$;

create function public.mein_ausruestungsbudget(p_schiedsrichter_id uuid,p_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.schiri_pin_pruefen(p_schiedsrichter_id,p_pin);
  return schiri_saison_intern.person_stand(p_schiedsrichter_id);
end $$;

create function public.meine_aktive_saison(p_schiedsrichter_id uuid,p_pin text) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  perform public.schiri_pin_pruefen(p_schiedsrichter_id,p_pin);
  return (select schiri_saison_intern.saison(s.verein_id,(now() at time zone 'Europe/Berlin')::date)
    from public.schiedsrichter s where s.id=p_schiedsrichter_id);
end $$;

create function public.obmann_aktive_saison(p_passwort text) returns integer
language sql security definer set search_path = '' as $$
  select schiri_saison_intern.saison(public.obmann_verein(p_passwort),(now() at time zone 'Europe/Berlin')::date);
$$;

create function public.obmann_saisonbudget(p_passwort text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort); y integer;
begin
  if not exists(select from public.vereine where id=v and oeffentliche_kennung='loebtauer-kickers') then
    return null;
  end if;
  y:=schiri_saison_intern.saison(v,(now() at time zone 'Europe/Berlin')::date);
  return jsonb_build_object('jahr',y,'aktiviert',exists(select from schiri_saison_intern.startbudget where verein_id=v),
    'naechster_start',coalesce((select beginn from schiri_saison_intern.saisonstart where verein_id=v and jahr=y+1),make_date(y+1,7,1)),
    'personen',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'budget',schiri_saison_intern.person_stand(s.id)) order by s.name)
      from public.schiedsrichter s where s.verein_id=v and s.aktiv and not coalesce(s.ist_test,false)),'[]'::jsonb));
end $$;

create function public.obmann_saisonbudget_starten(p_passwort text,p_jahr integer,p_anwaerter uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort);
begin
  if not exists(select from public.vereine where id=v and oeffentliche_kennung='loebtauer-kickers') then
    raise exception 'Budget ist für diesen Verein nicht vorgesehen.';
  end if;
  if p_jahr is distinct from schiri_saison_intern.saison(v,(now() at time zone 'Europe/Berlin')::date) then
    raise exception 'Die Saison hat gewechselt. Bitte neu laden.';
  end if;
  if p_anwaerter is null or exists(select from unnest(p_anwaerter) a(id) where not exists(
    select from public.schiedsrichter s where s.id=a.id and s.verein_id=v and s.aktiv and not coalesce(s.ist_test,false))) then
    raise exception 'Bitte gültige Anwärter aus dem eigenen Verein wählen.';
  end if;
  insert into schiri_saison_intern.startbudget(verein_id,jahr) values(v,p_jahr)
    on conflict do nothing;
  if not found then raise exception 'Das Budget ist bereits gestartet. Bitte neu laden.'; end if;
  insert into schiri_saison_intern.personenbeginn select distinct unnest(p_anwaerter),p_jahr+1;
end $$;

create function public.obmann_saisonbeginn_planen(p_passwort text,p_beginn date) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort); y integer;
begin
  if not exists(select from public.vereine where id=v and oeffentliche_kennung='loebtauer-kickers') then
    raise exception 'Nicht für diesen Verein vorgesehen.';
  end if;
  y:=schiri_saison_intern.saison(v,(now() at time zone 'Europe/Berlin')::date)+1;
  if p_beginn is null or p_beginn <= (now() at time zone 'Europe/Berlin')::date
    or p_beginn < make_date(y,7,1) or p_beginn > make_date(y,8,31) then
    raise exception 'Bitte einen künftigen Start der nächsten Saison im Juli oder August wählen.';
  end if;
  insert into schiri_saison_intern.saisonstart values(v,p_beginn,y)
    on conflict (verein_id,jahr) do update set beginn=excluded.beginn;
end $$;

create function public.obmann_budget_anwaerter(p_passwort text,p_person uuid,p_jahr integer) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort); y integer;
begin
  y:=schiri_saison_intern.saison(v,(now() at time zone 'Europe/Berlin')::date);
  perform 1 from public.schiedsrichter s where s.id=p_person and s.verein_id=v and s.aktiv and not coalesce(s.ist_test,false) for update;
  if not found or p_jahr is distinct from y or not exists(select from schiri_saison_intern.startbudget where verein_id=v) then
    raise exception 'Person oder Saison ist nicht verfügbar.';
  end if;
  if exists(select from schiri_saison_intern.buchung where person_id=p_person) then
    raise exception 'Es gibt bereits Buchungen. Der Budgetbeginn wurde nicht geändert.';
  end if;
  if exists(select from schiri_saison_intern.startbudget k left join schiri_saison_intern.personenbeginn e on e.person_id=p_person
    where k.verein_id=v and coalesce(e.jahr,k.jahr)<y) then
    raise exception 'Für diese Person gibt es älteres Saisonguthaben. Der Budgetbeginn wurde nicht geändert.';
  end if;
  insert into schiri_saison_intern.personenbeginn values(p_person,y+1)
    on conflict (person_id) do update set jahr=excluded.jahr;
end $$;

create function public.obmann_budget_abbuchen(p_passwort text,p_person uuid,p_jahr integer,p_cent integer,p_notiz text,p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort); y integer;
begin
  y:=schiri_saison_intern.saison(v,(now() at time zone 'Europe/Berlin')::date);
  if p_jahr is distinct from y or not exists(select from public.schiedsrichter s where s.id=p_person and s.verein_id=v and s.aktiv and not coalesce(s.ist_test,false)) then
    raise exception 'Person oder Saison ist nicht verfügbar.';
  end if;
  if p_cent is null or p_cent not between 1 and 50000 or p_id is null or
    length(btrim(coalesce(p_notiz,''))) not between 1 and 200 then
    raise exception 'Bitte gültigen Betrag und Buchungsgrund angeben.';
  end if;
  perform schiri_saison_intern.abbuchen(p_person,y,p_cent,p_id,'manuell',btrim(p_notiz));
end $$;

create function public.obmann_budget_korrigieren(p_passwort text,p_person uuid,p_buchung uuid,p_notiz text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort); b schiri_saison_intern.buchung%rowtype; i uuid:=gen_random_uuid();
begin
  perform 1 from public.schiedsrichter s where s.id=p_person and s.verein_id=v and s.aktiv and not coalesce(s.ist_test,false) for update;
  if not found or length(btrim(coalesce(p_notiz,''))) not between 1 and 200 then
    raise exception 'Person und Korrekturgrund sind erforderlich.';
  end if;
  select * into b from schiri_saison_intern.buchung where id=p_buchung and person_id=p_person and quelle in ('manuell','bestellung') and status='gebucht';
  if not found then raise exception 'Keine korrigierbare Buchung gefunden.'; end if;
  insert into schiri_saison_intern.buchung(id,person_id,saison,betrag,quelle,storno_von,notiz,status)
    values(i,p_person,schiri_saison_intern.saison(v,(now() at time zone 'Europe/Berlin')::date),-b.betrag,'korrektur',b.id,btrim(p_notiz),'gebucht')
    on conflict (storno_von) do nothing;
  if found then insert into schiri_saison_intern.anteil select i,jahr,-cent from schiri_saison_intern.anteil where buchung_id=b.id; end if;
end $$;

create function schiri_saison_intern.bestellbuchung() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v uuid; y integer;
begin
  if new.prozess_status is not distinct from old.prozess_status or new.typ is distinct from 'ausruestung'
     or new.prozess_status not in ('bestellt','beleg_geprueft') or new.freigabe_status is distinct from 'freigegeben'
     or (new.prozess_status='beleg_geprueft' and coalesce(new.keine_zahlung_faellig,false))
     or coalesce(new.vorlage_preis_cent,0)<=0 then return new; end if;
  select s.verein_id into v from public.schiedsrichter s join schiri_saison_intern.startbudget k on k.verein_id=s.verein_id
    where s.id=new.schiedsrichter_id and s.aktiv and not coalesce(s.ist_test,false) and new.freigabe_am>=k.aktiviert_am;
  if not found then return new; end if;
  y:=schiri_saison_intern.saison(v,(now() at time zone 'Europe/Berlin')::date);
  if exists(select from schiri_saison_intern.personenbeginn where person_id=new.schiedsrichter_id and jahr>y) then return new; end if;
  perform schiri_saison_intern.abbuchen(new.schiedsrichter_id,y,new.vorlage_preis_cent,gen_random_uuid(),
      'bestellung','Ausrüstung · '||coalesce(new.kategorie,'Bestellung'),new.id);
  return new;
end $$;
create trigger saisonbudget_bestellbuchung after update of prozess_status on public.ausruestungs_anfragen
for each row execute function schiri_saison_intern.bestellbuchung();

-- Neue Profile können nicht rückwirkend aus Saisons vor ihrer Aufnahme ansparen.
create function schiri_saison_intern.neue_person() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists(select from schiri_saison_intern.startbudget where verein_id=new.verein_id) then
    insert into schiri_saison_intern.personenbeginn values(new.id,
      schiri_saison_intern.saison(new.verein_id,(now() at time zone 'Europe/Berlin')::date));
  end if;
  return new;
end $$;
create trigger saisonbudget_neue_person after insert on public.schiedsrichter
for each row execute function schiri_saison_intern.neue_person();

revoke all on all functions in schema schiri_saison_intern from public, anon, authenticated;
revoke all on function public.verein_aktive_saison(text),public.meine_aktive_saison(uuid,text),public.obmann_aktive_saison(text),public.mein_ausruestungsbudget(uuid,text),public.obmann_saisonbudget(text),
  public.obmann_saisonbudget_starten(text,integer,uuid[]),public.obmann_saisonbeginn_planen(text,date),public.obmann_budget_anwaerter(text,uuid,integer),
  public.obmann_budget_abbuchen(text,uuid,integer,integer,text,uuid),public.obmann_budget_korrigieren(text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.verein_aktive_saison(text),public.meine_aktive_saison(uuid,text),public.obmann_aktive_saison(text),public.mein_ausruestungsbudget(uuid,text),public.obmann_saisonbudget(text),
  public.obmann_saisonbudget_starten(text,integer,uuid[]),public.obmann_saisonbeginn_planen(text,date),public.obmann_budget_anwaerter(text,uuid,integer),
  public.obmann_budget_abbuchen(text,uuid,integer,integer,text,uuid),public.obmann_budget_korrigieren(text,uuid,uuid,text) to anon,authenticated;
