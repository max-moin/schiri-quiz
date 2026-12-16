-- Ergänzt das Freigabeportal. Dauerzugang erst nach derselben serverseitigen
-- Linkprüfung wie bei freigabe_bestand; weder PIN noch private Buchungsnotizen.
create function schiri_beschaffung_intern.dauerlink(p_token text) returns uuid
language plpgsql set search_path = '' as $$
declare l uuid:=public.freigabe_link_id(p_token);
begin
  if not exists(select from public.freigabe_links f where f.id=l and f.zugangsart='dauerhaft'
    and char_length(btrim(coalesce(f.verantwortlicher_name,'')))>=2) then
    raise exception 'Nur im persönlichen Dauerzugang verfügbar.';
  end if;
  return l;
end $$;
revoke all on function schiri_beschaffung_intern.dauerlink(text) from public,anon,authenticated;

create table schiri_beschaffung_intern.folgepruefung(
  anfrage_id uuid primary key references public.ausruestungs_anfragen(id) on delete cascade,
  jahr integer not null,
  betrag_cent integer not null check(betrag_cent>0),
  grund text not null check(length(btrim(grund)) between 3 and 200),
  erfasst_von text not null,
  erfasst_am timestamptz not null default now());
alter table schiri_beschaffung_intern.folgepruefung enable row level security;
revoke all on schiri_beschaffung_intern.folgepruefung from public,anon,authenticated;

create table schiri_beschaffung_intern.finanzhinweis (
  anfrage_id uuid primary key references public.ausruestungs_anfragen(id) on delete cascade,
  grund text not null check(length(grund) between 3 and 200)
);
alter table schiri_beschaffung_intern.finanzhinweis enable row level security;
revoke all on schiri_beschaffung_intern.finanzhinweis from public,anon,authenticated;

create function public.obmann_anfrage_kontingent(p_passwort text,p_id uuid) returns jsonb
language sql security definer set search_path = '' as $$
  select jsonb_build_object('budget',schiri_saison_intern.person_stand(s.id),
    'preis_cent',coalesce(a.vorlage_preis_cent,a.preis_final_cent,a.preis_schiri_cent,a.preis_richtwert_cent),'grund',h.grund)
  from public.ausruestungs_anfragen a join public.schiedsrichter s on s.id=a.schiedsrichter_id
  left join schiri_beschaffung_intern.finanzhinweis h on h.anfrage_id=a.id
  where a.id=p_id and a.typ='ausruestung' and s.verein_id=public.obmann_verein(p_passwort) and not coalesce(s.ist_test,false);
$$;
create function public.obmann_finanzhinweis_sichern(p_passwort text,p_id uuid,p_topf text,p_grund text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort); g text:=btrim(coalesce(p_grund,''));
begin
  if length(g) not between 3 and 200 and g<>'' then raise exception 'Bitte einen kurzen Finanzhinweis angeben.'; end if;
  perform 1 from public.ausruestungs_anfragen a join public.schiedsrichter s on s.id=a.schiedsrichter_id
    where a.id=p_id and a.typ='ausruestung' and s.verein_id=v and not coalesce(s.ist_test,false)
      and a.prozess_status in ('eingereicht','geprueft') for update of a;
  if not found then raise exception 'Der Vorgang ist nicht mehr in der Vorprüfung.'; end if;
  perform public.obmann_kostenstelle_vorschlagen(p_passwort,p_id,p_topf);
  if g='' then delete from schiri_beschaffung_intern.finanzhinweis where anfrage_id=p_id;
  else insert into schiri_beschaffung_intern.finanzhinweis values(p_id,g)
    on conflict(anfrage_id) do update set grund=excluded.grund;
  end if;
end $$;
revoke all on function public.obmann_anfrage_kontingent(text,uuid),public.obmann_finanzhinweis_sichern(text,uuid,text,text)
  from public,anon,authenticated;
grant execute on function public.obmann_anfrage_kontingent(text,uuid),public.obmann_finanzhinweis_sichern(text,uuid,text,text)
  to anon,authenticated,service_role;

create function public.freigabe_arbeitskontext(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l uuid:=public.freigabe_link_id(p_token); v uuid:=public.freigabe_verein(p_token); ganz boolean;
begin
  select zugangsart='dauerhaft' and char_length(btrim(coalesce(verantwortlicher_name,'')))>=2
    into ganz from public.freigabe_links where id=l;
  return jsonb_build_object(
    'kontingente',case when ganz then coalesce((
      select jsonb_object_agg(s.id, jsonb_build_object('name',s.name,'rest_cent',r.j->'rest_cent',
        'status',case when r.j is null then 'unbekannt' when r.j->>'aktiviert'='false' then 'nicht_gestartet'
          when r.j->>'berechtigt'='false' then 'anwaerter' else 'aktiv' end))
        from public.schiedsrichter s cross join lateral (select schiri_saison_intern.person_stand(s.id) j) r
        where s.verein_id=v and s.aktiv and not coalesce(s.ist_test,false)), '{}'::jsonb) else '{}'::jsonb end,
    'faelle',coalesce((select jsonb_object_agg(a.id,jsonb_build_object('person_id',case when ganz then s.id end,
          'topf',coalesce(a.kostenstelle_beschluss,a.kostenstelle_vorschlag),
          'finanzhinweis',h.grund,
          'folge',case when q.anfrage_id is not null then to_jsonb(q)-'anfrage_id' end))
        from public.ausruestungs_anfragen a join public.schiedsrichter s on s.id=a.schiedsrichter_id
        left join schiri_beschaffung_intern.folgepruefung q on q.anfrage_id=a.id
        left join schiri_beschaffung_intern.finanzhinweis h on h.anfrage_id=a.id
        where s.verein_id=v and (ganz or a.vorlage_link_id=l) and a.typ='ausruestung'
          and a.prozess_status in ('vorgelegt','zahlung_beauftragt')), '{}'::jsonb),
    'zahlungsverlauf',coalesce((select jsonb_agg(to_jsonb(z) order by z.zeit desc) from (
      select a.id,coalesce(nullif(a.kategorie,''),'Ausrüstung') artikel,s.name person,a.zahlung_angewiesen_am zeit,
        coalesce(a.kostenstelle_beschluss,a.kostenstelle_vorschlag) topf,
        a.zahlung_angewiesen_von von,coalesce(a.nachtrag_preis_cent,a.vorlage_preis_cent) cent
        from public.ausruestungs_anfragen a join public.schiedsrichter s on s.id=a.schiedsrichter_id
        where s.verein_id=v and a.typ='ausruestung' and (ganz or a.vorlage_link_id=l)
          and a.zahlung_angewiesen_am is not null order by a.zahlung_angewiesen_am desc limit 40
      ) z),'[]'::jsonb));
end $$;

-- Eine Folgesaison ist eine Prüfnotiz, keine Vorabbuchung. Bestehende
-- Zahlungs- und Budgetautomatiken bleiben zuständig, wenn regulär freigegeben.
create function public.freigabe_folgesaison_vermerken(p_token text,p_id uuid,p_grund text) returns void
language plpgsql security definer set search_path = '' as $$
declare l uuid:=schiri_beschaffung_intern.dauerlink(p_token); v uuid:=public.freigabe_verein(p_token);
  z record; frei integer; g text:=btrim(coalesce(p_grund,''));
begin
  if length(g) not between 3 and 200 then raise exception 'Bitte den Sonderfall kurz begründen.'; end if;
  select a.id,a.vorlage_preis_cent,a.schiedsrichter_id into z from public.ausruestungs_anfragen a
    join public.schiedsrichter s on s.id=a.schiedsrichter_id
    where a.id=p_id and s.verein_id=v and not coalesce(s.ist_test,false) and a.typ='ausruestung'
    and a.prozess_status='vorgelegt' and coalesce(a.vorlage_preis_cent,0)>0 for update of a;
  if not found then raise exception 'Kein offener Vorgang gefunden.'; end if;
  frei:=(schiri_saison_intern.person_stand(z.schiedsrichter_id)->>'rest_cent')::integer;
  if frei is null or frei>=z.vorlage_preis_cent then raise exception 'Kein Budgetfehlbetrag für eine Folgesaisonprüfung.'; end if;
  insert into schiri_beschaffung_intern.folgepruefung(anfrage_id,jahr,betrag_cent,grund,erfasst_von)
    values(p_id,schiri_saison_intern.saison(v,(now() at time zone 'Europe/Berlin')::date)+1,
      z.vorlage_preis_cent-greatest(0,frei),g,public.freigabe_akteur(p_token,null))
    on conflict(anfrage_id) do update set jahr=excluded.jahr,betrag_cent=excluded.betrag_cent,grund=excluded.grund,
      erfasst_von=excluded.erfasst_von,erfasst_am=now();
end $$;

create function public.freigabe_kontingent_entscheiden(p_token text,p_positionen jsonb,p_name text,p_notiz text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.freigabe_verein(p_token); l uuid:=public.freigabe_link_id(p_token);
  dauerhaft boolean; z record; r jsonb;
begin
  select zugangsart='dauerhaft' into dauerhaft from public.freigabe_links where id=l;
  if jsonb_typeof(p_positionen) is distinct from 'array' or jsonb_array_length(p_positionen) not between 1 and 12 then
    raise exception 'Ungültige Auswahl.';
  end if;
  perform a.id from public.ausruestungs_anfragen a join jsonb_to_recordset(p_positionen) x(id uuid,topf text) on x.id=a.id
    join public.schiedsrichter s on s.id=a.schiedsrichter_id where s.verein_id=v and a.typ='ausruestung'
      and a.prozess_status='vorgelegt' and (dauerhaft or a.vorlage_link_id=l) order by a.id for update of a;
  for z in select a.schiedsrichter_id,sum(a.vorlage_preis_cent) summe_cent
    from jsonb_to_recordset(p_positionen) x(id uuid,topf text)
    join public.ausruestungs_anfragen a on a.id=x.id
    join public.schiedsrichter s on s.id=a.schiedsrichter_id
    where s.verein_id=v and a.typ='ausruestung' and a.prozess_status='vorgelegt'
      and (dauerhaft or a.vorlage_link_id=l) and coalesce(x.topf,a.kostenstelle_vorschlag)='budget'
      group by a.schiedsrichter_id loop
    r:=schiri_saison_intern.person_stand(z.schiedsrichter_id);
    if r->>'aktiviert'='true' and
      (r->>'berechtigt' is distinct from 'true' or (r->>'rest_cent')::integer<z.summe_cent) then
      raise exception 'Kontingent reicht nicht. Bitte Vereinskonto wählen oder Folgesaison zur Prüfung vermerken.';
    end if;
  end loop;
  perform public.freigabe_mit_kostenstelle(p_token,p_positionen,'freigegeben',p_name,p_notiz);
end $$;

revoke all on function public.freigabe_arbeitskontext(text),public.freigabe_folgesaison_vermerken(text,uuid,text),
  public.freigabe_kontingent_entscheiden(text,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.freigabe_arbeitskontext(text),public.freigabe_folgesaison_vermerken(text,uuid,text),
  public.freigabe_kontingent_entscheiden(text,jsonb,text,text) to anon,authenticated;

-- Eine Rechnung, ein Abrechnungsvorgang; personenbezogene Warenpositionen
-- bleiben in der normalen Prozesskette und dürfen nicht doppelt bezahlt werden.
create table schiri_beschaffung_intern.abrechnung(
  id uuid primary key default gen_random_uuid(), verein_id uuid not null references public.vereine(id),
  auftrag uuid not null, art text not null check(art in ('sammel','gruppe')),
  titel text not null check(length(btrim(titel)) between 2 and 100),
  soll_jahr integer, event_am date,
  summe_cent integer not null check(summe_cent between 1 and 10000000),
  beleg_mime text not null check(beleg_mime in ('application/pdf','image/jpeg','image/png')),
  beleg bytea not null check(octet_length(beleg) between 8 and 1048576),
  beleg_fingerabdruck text not null,
  status text not null default 'offen' check(status in ('offen','geprueft','bezahlt')),
  erstellt_am timestamptz not null default now(), geprueft_am timestamptz, bezahlt_am timestamptz, verantwortlicher text,
  unique(verein_id,auftrag), unique(verein_id,beleg_fingerabdruck),
  check ((art='gruppe' and soll_jahr is not null and event_am is not null) or
         (art='sammel' and soll_jahr is null and event_am is null)));
create index on schiri_beschaffung_intern.abrechnung(verein_id,status,erstellt_am desc);
create table schiri_beschaffung_intern.abrechnungsposition(
  anfrage_id uuid primary key references public.ausruestungs_anfragen(id),
  abrechnung_id uuid not null references schiri_beschaffung_intern.abrechnung(id),
  cent integer not null check(cent>0));
create index on schiri_beschaffung_intern.abrechnungsposition(abrechnung_id);
create table schiri_beschaffung_intern.gruppenkasse(
  verein_id uuid references public.vereine(id), soll_jahr integer, grund text not null check(length(btrim(grund)) between 3 and 200),
  bestaetigt_am timestamptz not null default now(), primary key(verein_id,soll_jahr));
alter table schiri_beschaffung_intern.abrechnung enable row level security;
alter table schiri_beschaffung_intern.abrechnungsposition enable row level security;
alter table schiri_beschaffung_intern.gruppenkasse enable row level security;
revoke all on schiri_beschaffung_intern.abrechnung,schiri_beschaffung_intern.abrechnungsposition,
  schiri_beschaffung_intern.gruppenkasse from public,anon,authenticated;

create function public.obmann_gruppenkasse_bestaetigen(p_passwort text,p_jahr integer,p_grund text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort); y integer;
begin
  if v is null then raise exception 'Kein Obmann-Zugang.'; end if;
  y:=schiri_saison_intern.saison(v,(now() at time zone 'Europe/Berlin')::date);
  -- Alt-Saisons vor dem neuen Modul nicht pauschal noch einmal öffnen.
  if not exists(select from public.vereine where id=v and oeffentliche_kennung='loebtauer-kickers')
      or p_jahr is null or p_jahr<2026 or p_jahr not in(y,y-1) or length(btrim(coalesce(p_grund,''))) not between 3 and 200 then
    raise exception 'Bitte Soll-Saison und Nachweis der Sollerfüllung prüfen.';
  end if;
  insert into schiri_beschaffung_intern.gruppenkasse(verein_id,soll_jahr,grund) values(v,p_jahr,btrim(p_grund))
  on conflict do nothing;
end $$;

create function public.obmann_abrechnung_anlegen(p_passwort text,p_auftrag uuid,p_art text,p_titel text,
  p_summe_cent integer,p_mime text,p_beleg_base64 text,p_ids uuid[] default null,
  p_soll_jahr integer default null,p_event_am date default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort); i uuid; b bytea; n integer:=0; summe bigint:=0; z record;
  heute date:=(now() at time zone 'Europe/Berlin')::date;
begin
  if v is null then raise exception 'Kein Obmann-Zugang.'; end if;
  if p_auftrag is null or coalesce(p_art,'') not in ('sammel','gruppe') or length(btrim(coalesce(p_titel,''))) not between 2 and 100
     or coalesce(p_summe_cent,0) not between 1 and 10000000 or length(coalesce(p_beleg_base64,'')) not between 12 and 1398104
     or coalesce(p_mime,'') not in ('application/pdf','image/jpeg','image/png') then
    raise exception 'Titel, Betrag und Rechnung (PDF, JPG oder PNG, bis 1 MB) prüfen.';
  end if;
  select id into i from schiri_beschaffung_intern.abrechnung where verein_id=v and auftrag=p_auftrag;
  if found then return i; end if;
  b:=decode(p_beleg_base64,'base64');
  if octet_length(b) not between 8 and 1048576 or not (
       (p_mime='application/pdf' and encode(substring(b for 5),'hex')='255044462d')
    or (p_mime='image/jpeg' and encode(substring(b for 3),'hex')='ffd8ff')
    or (p_mime='image/png' and encode(substring(b for 8),'hex')='89504e470d0a1a0a')) then
    raise exception 'Die Datei stimmt nicht mit dem gewählten Belegformat überein.';
  end if;
  if p_art='sammel' then
    if coalesce(cardinality(p_ids),0) not between 2 and 30 or p_soll_jahr is not null or p_event_am is not null then
      raise exception 'Bitte zwei bis 30 beauftragte Positionen derselben Rechnung auswählen.';
    end if;
    for z in select a.id,a.vorlage_preis_cent,a.prozess_status from public.ausruestungs_anfragen a
      join public.schiedsrichter s on s.id=a.schiedsrichter_id
      where a.id=any(p_ids) and s.verein_id=v and not coalesce(s.ist_test,false) and a.typ='ausruestung'
      and a.beschaffungsweg='weg1_obmann_besorgt' and a.prozess_status in ('uebergeben','zahlung_beauftragt')
      and a.freigabe_status='freigegeben'
      and a.vorlage_am is not null and a.vorlage_preis_cent>0 and not a.keine_zahlung_faellig
      and a.zahlung_angewiesen_am is null
      order by a.id for update of a loop
      if exists(select from schiri_beschaffung_intern.abrechnungsposition ap where ap.anfrage_id=z.id) then
        raise exception 'Mindestens eine Position ist bereits einer Rechnung zugeordnet.';
      end if;
      if z.prozess_status='uebergeben' then
        perform public.obmann_zahlung_beauftragen(p_passwort,z.id,'Sammelrechnung',false);
      end if;
      n:=n+1; summe:=summe+z.vorlage_preis_cent;
    end loop;
    if n<>cardinality(p_ids) or summe<>p_summe_cent then
      raise exception 'Die fälligen Positionen müssen zusammen genau den Rechnungsbetrag ergeben. Preis und Versandanteile zuerst abgleichen.';
    end if;
  else
    if coalesce(cardinality(p_ids),0)<>0 or p_event_am is null or not isfinite(p_event_am) or p_event_am>heute then
      raise exception 'Bitte ein tatsächliches Eventdatum und eine eigenständige Erstattung angeben.';
    end if;
    perform 1 from schiri_beschaffung_intern.gruppenkasse k where k.verein_id=v and k.soll_jahr=p_soll_jahr for update;
    if not found then raise exception 'Der Gruppenzuschlag dieser Soll-Saison ist noch nicht bestätigt.'; end if;
    select coalesce(sum(a.summe_cent),0) into summe from schiri_beschaffung_intern.abrechnung a
      where a.verein_id=v and a.art='gruppe' and a.soll_jahr=p_soll_jahr;
    if summe+p_summe_cent>20000 then raise exception 'Diese Erstattung überschreitet den freien Gruppenzuschlag.'; end if;
  end if;
  insert into schiri_beschaffung_intern.abrechnung(verein_id,auftrag,art,titel,soll_jahr,event_am,summe_cent,beleg_mime,beleg,beleg_fingerabdruck)
    values(v,p_auftrag,p_art,btrim(p_titel),p_soll_jahr,p_event_am,p_summe_cent,p_mime,b,md5(b)) returning id into i;
  if p_art='sammel' then
    insert into schiri_beschaffung_intern.abrechnungsposition(anfrage_id,abrechnung_id,cent)
      select a.id,i,a.vorlage_preis_cent from public.ausruestungs_anfragen a where a.id=any(p_ids);
  end if;
  return i;
exception when unique_violation then
  select id into i from schiri_beschaffung_intern.abrechnung where verein_id=v and auftrag=p_auftrag;
  if i is not null then return i; end if;
  raise exception 'Diese Rechnung oder mindestens eine Position ist bereits erfasst.';
end $$;

create function schiri_beschaffung_intern.abrechnung_sperre() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists(select from schiri_beschaffung_intern.abrechnungsposition p
      join schiri_beschaffung_intern.abrechnung a on a.id=p.abrechnung_id
      where p.anfrage_id=old.id and a.status<>'bezahlt') and
    (new.prozess_status is distinct from old.prozess_status or new.vorlage_preis_cent is distinct from old.vorlage_preis_cent
       or new.nachtrag_preis_cent is distinct from old.nachtrag_preis_cent
       or new.zahlung_angewiesen_am is distinct from old.zahlung_angewiesen_am) then
    raise exception 'Position gehört zu einer Sammelabrechnung. Bitte dort bearbeiten.';
  end if;
  return new;
end $$;
revoke all on function schiri_beschaffung_intern.abrechnung_sperre() from public,anon,authenticated;
create trigger z_abrechnung_sperre before update on public.ausruestungs_anfragen
  for each row execute function schiri_beschaffung_intern.abrechnung_sperre();

create function schiri_beschaffung_intern.abrechnungsstand(p_verein uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('abrechnungen',coalesce((
    select jsonb_agg(jsonb_build_object('id',a.id,'art',a.art,'titel',a.titel,'soll_jahr',a.soll_jahr,'event_am',a.event_am,
      'summe_cent',a.summe_cent,'status',a.status,'bezahlt_am',a.bezahlt_am,'von',a.verantwortlicher,'positionen',
      coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'person',s.name,'artikel',x.kategorie,'cent',p.cent) order by s.name,x.id)
        from schiri_beschaffung_intern.abrechnungsposition p join public.ausruestungs_anfragen x on x.id=p.anfrage_id
        join public.schiedsrichter s on s.id=x.schiedsrichter_id
        where p.abrechnung_id=a.id),'[]'::jsonb)) order by a.erstellt_am desc)
    from (select * from schiri_beschaffung_intern.abrechnung a where a.verein_id=p_verein order by erstellt_am desc limit 60) a),'[]'::jsonb),
    'gruppenkasse',coalesce((select jsonb_agg(jsonb_build_object('jahr',k.soll_jahr,'frei_cent',20000-coalesce(g.betrag,0),
        'bezahlt_cent',coalesce(g.bezahlt,0)) order by k.soll_jahr desc)
      from schiri_beschaffung_intern.gruppenkasse k left join lateral (select sum(a.summe_cent) betrag,
        sum(a.summe_cent) filter(where a.status='bezahlt') bezahlt from schiri_beschaffung_intern.abrechnung a
        where a.verein_id=k.verein_id and a.soll_jahr=k.soll_jahr and a.art='gruppe') g on true where k.verein_id=p_verein),'[]'::jsonb));
$$;
revoke all on function schiri_beschaffung_intern.abrechnungsstand(uuid) from public,anon,authenticated;

create function public.obmann_abrechnungen(p_passwort text) returns jsonb
language sql security definer set search_path = '' as $$
  select schiri_beschaffung_intern.abrechnungsstand(public.obmann_verein(p_passwort));
$$;
create function public.freigabe_abrechnungen(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l uuid:=public.freigabe_link_id(p_token);
begin
  if not exists(select from public.freigabe_links f where f.id=l and f.zugangsart='dauerhaft'
    and char_length(btrim(coalesce(f.verantwortlicher_name,'')))>=2) then
    -- Die eigenen Zahlungen in kurzlebigen Links bleiben erhalten;
    -- nur bereits zusammengefasste IDs werden dort ausgeblendet.
    return jsonb_build_object('abrechnungen','[]'::jsonb,'gruppenkasse','[]'::jsonb,
      'gesperrte_ids',coalesce((select jsonb_agg(p.anfrage_id) from schiri_beschaffung_intern.abrechnungsposition p
        join public.ausruestungs_anfragen a on a.id=p.anfrage_id where a.vorlage_link_id=l
          and a.prozess_status='zahlung_beauftragt'),'[]'::jsonb));
  end if;
  return schiri_beschaffung_intern.abrechnungsstand(public.freigabe_verein(p_token)) ||
     jsonb_build_object('gesperrte_ids',coalesce((select jsonb_agg(p.anfrage_id) from schiri_beschaffung_intern.abrechnungsposition p
       join schiri_beschaffung_intern.abrechnung a on a.id=p.abrechnung_id where a.verein_id=public.freigabe_verein(p_token)
       and a.status<>'bezahlt'),'[]'::jsonb));
end $$;
create function public.freigabe_abrechnung_beleg(p_token text,p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l uuid:=schiri_beschaffung_intern.dauerlink(p_token); j jsonb;
begin
  select jsonb_build_object('mime',a.beleg_mime,'base64',replace(encode(a.beleg,'base64'),chr(10),'')) into j
    from schiri_beschaffung_intern.abrechnung a where a.verein_id=public.freigabe_verein(p_token) and a.id=p_id;
  if j is null then raise exception 'Rechnung nicht gefunden.'; end if;
  return j;
end $$;
create function public.freigabe_abrechnung_bestaetigen(p_token text,p_id uuid,p_aktion text) returns void
language plpgsql security definer set search_path = '' as $$
declare l uuid:=schiri_beschaffung_intern.dauerlink(p_token);
  v uuid:=public.freigabe_verein(p_token); a schiri_beschaffung_intern.abrechnung%rowtype;
  z record; n text:=public.freigabe_akteur(p_token,null);
begin
  select * into a from schiri_beschaffung_intern.abrechnung where id=p_id and verein_id=v for update;
  if not found then raise exception 'Abrechnung nicht gefunden.'; end if;
  if p_aktion='pruefen' then
    if a.status='bezahlt' then return; end if;
    update schiri_beschaffung_intern.abrechnung set status='geprueft',geprueft_am=coalesce(geprueft_am,now()),
      verantwortlicher=n where id=p_id;
  elsif p_aktion='bezahlt' then
    if a.status='bezahlt' then return; end if;
    if a.status<>'geprueft' then raise exception 'Bitte zuerst die Rechnung prüfen.'; end if;
    update schiri_beschaffung_intern.abrechnung set status='bezahlt',bezahlt_am=now(),verantwortlicher=n where id=p_id;
    for z in select anfrage_id from schiri_beschaffung_intern.abrechnungsposition where abrechnung_id=p_id order by anfrage_id loop
      perform public.freigabe_zahlung_angewiesen(p_token,z.anfrage_id,n);
    end loop;
  else
    raise exception 'Unbekannte Aktion.';
  end if;
end $$;
revoke all on function public.obmann_gruppenkasse_bestaetigen(text,integer,text),
  public.obmann_abrechnung_anlegen(text,uuid,text,text,integer,text,text,uuid[],integer,date),
  public.obmann_abrechnungen(text),public.freigabe_abrechnungen(text),public.freigabe_abrechnung_beleg(text,uuid),
  public.freigabe_abrechnung_bestaetigen(text,uuid,text) from public,anon,authenticated;
grant execute on function public.obmann_gruppenkasse_bestaetigen(text,integer,text),
  public.obmann_abrechnung_anlegen(text,uuid,text,text,integer,text,text,uuid[],integer,date),
  public.obmann_abrechnungen(text),public.freigabe_abrechnungen(text),public.freigabe_abrechnung_beleg(text,uuid),
  public.freigabe_abrechnung_bestaetigen(text,uuid,text) to anon,authenticated;
notify pgrst,'reload schema';
