-- Baut auf Saison/Budget und dem stillen Beschaffungsnachtrag auf.
create schema schiri_beschaffung_intern;
revoke all on schema schiri_beschaffung_intern from public,anon,authenticated;

alter table public.ausruestungs_anfragen
  add column kostenstelle_vorschlag text not null default 'budget'
    check (kostenstelle_vorschlag in ('budget','verein','assistenz','sonder')),
  add column kostenstelle_beschluss text
    check (kostenstelle_beschluss in ('budget','verein','assistenz','sonder'));

create table schiri_beschaffung_intern.bestellung (
  id uuid primary key default gen_random_uuid(),
  verein_id uuid not null references public.vereine(id),
  auftrag_id uuid not null,
  link_id uuid references public.freigabe_links(id),
  artikel text not null check(length(btrim(artikel)) between 2 and 100),
  kostenstelle_vorschlag text not null check(kostenstelle_vorschlag in ('verein','assistenz','sonder')),
  kostenstelle_beschluss text check(kostenstelle_beschluss in ('verein','assistenz','sonder')),
  menge integer not null check(menge between 1 and 10000),
  stueck_cent integer not null check(stueck_cent between 0 and 1000000),
  versand_cent integer not null check(versand_cent between 0 and 1000000),
  vorgeschlagen_cent bigint generated always as (menge::bigint*stueck_cent+versand_cent) stored,
  stand text not null default 'beantragt' check(stand in ('beantragt','freigegeben','abgelehnt','historisch')),
  notiz text not null check(length(btrim(notiz)) between 2 and 300),
  erstellt_am timestamptz not null default now(),
  entschieden_am timestamptz,
  entschieden_von text,
  entscheidungsnotiz text,
  eingegangen_am date,
  bezahlt_am date,
  bezahlt_cent bigint check(bezahlt_cent between 0 and 10000000),
  beleg text,
  rueckzahlung_cent bigint not null default 0 check(rueckzahlung_cent>=0 and rueckzahlung_cent<=coalesce(bezahlt_cent,0)),
  unique(verein_id,auftrag_id),
  check ((bezahlt_am is null)=(bezahlt_cent is null))
);
create index on schiri_beschaffung_intern.bestellung(verein_id,erstellt_am desc);
create index on schiri_beschaffung_intern.bestellung(link_id) where link_id is not null;

create table schiri_beschaffung_intern.bestandsausgabe (
  id uuid primary key,
  bestellung_id uuid not null references schiri_beschaffung_intern.bestellung(id),
  person_id uuid not null references public.schiedsrichter(id),
  menge integer not null check(menge>0),
  erstellt_am timestamptz not null default now()
);
create index on schiri_beschaffung_intern.bestandsausgabe(bestellung_id);
create index on schiri_beschaffung_intern.bestandsausgabe(person_id);

create table schiri_beschaffung_intern.verlauf (
  id uuid primary key default gen_random_uuid(),
  verein_id uuid not null references public.vereine(id),
  vorgang_id uuid not null,
  aktion text not null,
  von text not null,
  details jsonb not null,
  zeit timestamptz not null default now()
);
create index on schiri_beschaffung_intern.verlauf(vorgang_id,zeit desc);

alter table schiri_beschaffung_intern.bestellung enable row level security;
alter table schiri_beschaffung_intern.bestandsausgabe enable row level security;
alter table schiri_beschaffung_intern.verlauf enable row level security;
revoke all on all tables in schema schiri_beschaffung_intern from public,anon,authenticated;

create function schiri_beschaffung_intern.vorgang_topf() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.typ <> 'ausruestung' then return new; end if;
  if tg_op='INSERT' then
    if new.kategorie='schiedsrichterfahnen' then new.kostenstelle_vorschlag:='assistenz'; end if;
  elsif new.prozess_status='freigegeben' and old.prozess_status is distinct from new.prozess_status then
    new.kostenstelle_beschluss:=coalesce(new.kostenstelle_beschluss,new.kostenstelle_vorschlag);
  elsif new.prozess_status in ('geprueft','eingereicht') and old.prozess_status is distinct from new.prozess_status
    and not exists(select from schiri_saison_intern.buchung where anfrage_id=new.id)
    and old.zahlung_angewiesen_am is null and old.geld_erhalten_am is null and not old.erstattet then
    new.kostenstelle_beschluss:=null;
  end if;
  return new;
end $$;
create trigger kostenstelle_vorgang before insert or update of prozess_status on public.ausruestungs_anfragen
  for each row execute function schiri_beschaffung_intern.vorgang_topf();

-- Der bestehende Budgetmechanismus greift nur für das persönliche Budget.
create or replace trigger saisonbudget_bestellbuchung after update of prozess_status on public.ausruestungs_anfragen
  for each row when (coalesce(new.kostenstelle_beschluss,new.kostenstelle_vorschlag)='budget')
  execute function schiri_saison_intern.bestellbuchung();

alter function schiri_saison_intern.bestellpreis_nachtragen(uuid,integer,text,uuid) rename to bestellpreis_nachtragen_persoenlich;
create function schiri_saison_intern.bestellpreis_nachtragen(p_anfrage uuid,p_preis integer,p_abschluss text,p_verein uuid)
returns void language plpgsql set search_path = '' as $$
begin
  if exists(select from public.ausruestungs_anfragen a where a.id=p_anfrage
    and coalesce(a.kostenstelle_beschluss,a.kostenstelle_vorschlag)='budget') then
    perform schiri_saison_intern.bestellpreis_nachtragen_persoenlich(p_anfrage,p_preis,p_abschluss,p_verein);
  end if;
end $$;
revoke all on function schiri_saison_intern.bestellpreis_nachtragen(uuid,integer,text,uuid) from public,anon,authenticated;

create function public.obmann_kostenstelle_vorschlagen(p_passwort text,p_id uuid,p_topf text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_verein uuid:=public.obmann_verein(p_passwort); a public.ausruestungs_anfragen%rowtype;
begin
  if p_topf is null or p_topf not in ('budget','verein','assistenz','sonder') then raise exception 'Unbekannte Kostenstelle.'; end if;
  select t.* into a from public.ausruestungs_anfragen t join public.schiedsrichter s on s.id=t.schiedsrichter_id
    where t.id=p_id and t.typ='ausruestung' and s.verein_id=v_verein for update of t;
  if not found or a.prozess_status not in ('eingereicht','geprueft') or a.kostenstelle_beschluss is not null
     or a.zahlung_angewiesen_am is not null or a.geld_erhalten_am is not null or a.erstattet
     or exists(select from schiri_saison_intern.buchung where anfrage_id=p_id) then
    raise exception 'Kostenstelle kann nur vor der Vorlage geändert werden.';
  end if;
  if a.kostenstelle_vorschlag<>p_topf then
    update public.ausruestungs_anfragen set kostenstelle_vorschlag=p_topf where id=p_id;
    insert into schiri_beschaffung_intern.verlauf(verein_id,vorgang_id,aktion,von,details)
      values(v_verein,p_id,'vorschlag','Obmann',jsonb_build_object('alt',a.kostenstelle_vorschlag,'neu',p_topf));
  end if;
end $$;

create function public.obmann_anfrage_kostenstelle(p_passwort text,p_id uuid) returns jsonb
language sql security definer set search_path = '' as $$
  select jsonb_build_object('vorschlag',a.kostenstelle_vorschlag,'beschluss',a.kostenstelle_beschluss)
    from public.ausruestungs_anfragen a join public.schiedsrichter s on s.id=a.schiedsrichter_id
    where a.id=p_id and a.typ='ausruestung' and s.verein_id=public.obmann_verein(p_passwort);
$$;

create function public.freigabe_kostenstellen(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.freigabe_verein(p_token); l uuid:=public.freigabe_link_id(p_token); dauerhaft boolean;
begin
  select zugangsart='dauerhaft' into dauerhaft from public.freigabe_links where id=l;
  return coalesce((select jsonb_object_agg(a.id,jsonb_build_object('vorschlag',a.kostenstelle_vorschlag,'beschluss',a.kostenstelle_beschluss))
    from public.ausruestungs_anfragen a join public.schiedsrichter s on s.id=a.schiedsrichter_id
    where s.verein_id=v and a.typ='ausruestung' and a.prozess_status='vorgelegt' and a.vorlage_am is not null
      and (dauerhaft or a.vorlage_link_id=l)), '{}'::jsonb);
end $$;

-- Ein Button, eine Transaktion: Kostenstelle und Entscheidung werden gemeinsam gespeichert.
create function public.freigabe_mit_kostenstelle(p_token text,p_positionen jsonb,p_entscheidung text,p_name text,p_notiz text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.freigabe_verein(p_token); l uuid:=public.freigabe_link_id(p_token);
  n text:=public.freigabe_akteur(p_token,p_name); dauerhaft boolean; p record; a public.ausruestungs_anfragen%rowtype; ziel text;
begin
  if p_entscheidung is distinct from 'freigegeben' or jsonb_typeof(p_positionen) is distinct from 'array'
    or jsonb_array_length(p_positionen) not between 1 and 12 then raise exception 'Ungültige Freigabeauswahl.'; end if;
  select zugangsart='dauerhaft' into dauerhaft from public.freigabe_links where id=l;
  if (select count(distinct id) from jsonb_to_recordset(p_positionen) r(id uuid,topf text))<>jsonb_array_length(p_positionen)
    then raise exception 'Bitte jede Position genau einmal auswählen.'; end if;
  for p in select * from jsonb_to_recordset(p_positionen) r(id uuid,topf text) order by id loop
    select t.* into a from public.ausruestungs_anfragen t join public.schiedsrichter s on s.id=t.schiedsrichter_id
      where t.id=p.id and t.typ='ausruestung' and s.verein_id=v and t.prozess_status='vorgelegt' and t.vorlage_am is not null
        and (dauerhaft or t.vorlage_link_id=l) for update of t;
    if not found then raise exception 'Mindestens eine Position steht nicht mehr zur Entscheidung.'; end if;
    ziel:=coalesce(p.topf,a.kostenstelle_vorschlag);
    if ziel not in ('budget','verein','assistenz','sonder') then raise exception 'Unbekannte Kostenstelle.'; end if;
    if ziel<>coalesce(a.kostenstelle_beschluss,a.kostenstelle_vorschlag) and
      (a.zahlung_angewiesen_am is not null or a.geld_erhalten_am is not null or a.erstattet
        or exists(select from schiri_saison_intern.buchung where anfrage_id=a.id)) then
      raise exception 'Eine bereits gebuchte oder bezahlte Position kann hier nicht umgebucht werden.';
    end if;
    update public.ausruestungs_anfragen set kostenstelle_beschluss=ziel where id=a.id;
    perform public.freigabe_entscheiden(p_token,a.id,p_entscheidung,p_name,p_notiz);
    insert into schiri_beschaffung_intern.verlauf(verein_id,vorgang_id,aktion,von,details)
      values(v,a.id,'kostenstelle_freigegeben',n,jsonb_build_object('vorschlag',a.kostenstelle_vorschlag,'beschluss',ziel));
  end loop;
end $$;

create function public.obmann_vereinsbedarf_anlegen(p_passwort text,p_auftrag uuid,p_artikel text,p_menge integer,
  p_stueck_cent integer,p_versand_cent integer,p_topf text,p_notiz text,p_bezahlt_am date default null,p_beleg text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort); l uuid; i uuid; b text:=nullif(btrim(coalesce(p_beleg,'')),'');
begin
  if p_auftrag is null or length(btrim(coalesce(p_artikel,''))) not between 2 and 100
     or length(btrim(coalesce(p_notiz,''))) not between 2 and 300
     or coalesce(p_menge,0) not between 1 and 10000 or coalesce(p_stueck_cent,-1) not between 0 and 1000000
     or coalesce(p_versand_cent,-1) not between 0 and 1000000
     or coalesce(p_topf,'') not in ('verein','assistenz','sonder')
     or (p_bezahlt_am is not null and (p_bezahlt_am>(now() at time zone 'Europe/Berlin')::date
          or b is null or length(b)>200 or p_stueck_cent::bigint*p_menge+p_versand_cent>10000000)) then
    raise exception 'Artikel, Menge, Preis, Kostenstelle und Begründung prüfen. Nachträge brauchen Datum und Beleg.';
  end if;
  select id into i from schiri_beschaffung_intern.bestellung where verein_id=v and auftrag_id=p_auftrag;
  if found then return i; end if;
  if p_bezahlt_am is null then
    select id into l from public.freigabe_links where verein_id=v and widerrufen_am is null
      and (gueltig_bis is null or gueltig_bis>now()) order by (zugangsart='dauerhaft') desc, erstellt_am desc limit 1;
    if not found then raise exception 'Erst unter Mehr einen gültigen Freigabe-Link einrichten.'; end if;
  end if;
  insert into schiri_beschaffung_intern.bestellung(verein_id,auftrag_id,link_id,artikel,kostenstelle_vorschlag,
    kostenstelle_beschluss,menge,stueck_cent,versand_cent,stand,notiz,bezahlt_am,bezahlt_cent,beleg)
  values(v,p_auftrag,l,btrim(p_artikel),p_topf,case when p_bezahlt_am is not null then p_topf end,
    p_menge,p_stueck_cent,p_versand_cent,case when p_bezahlt_am is null then 'beantragt' else 'historisch' end,btrim(p_notiz),
    p_bezahlt_am,case when p_bezahlt_am is not null then p_stueck_cent::bigint*p_menge+p_versand_cent end,b)
  on conflict (verein_id,auftrag_id) do nothing returning id into i;
  if not found then select id into strict i from schiri_beschaffung_intern.bestellung where verein_id=v and auftrag_id=p_auftrag; return i; end if;
  insert into schiri_beschaffung_intern.verlauf(verein_id,vorgang_id,aktion,von,details) values
    (v,i,case when p_bezahlt_am is null then 'angefragt' else 'nachgetragen' end,'Obmann',jsonb_build_object('topf',p_topf,'bezahlt_am',p_bezahlt_am));
  return i;
end $$;

create function public.freigabe_vereinsbedarf_entscheiden(p_token text,p_id uuid,p_entscheidung text,p_topf text,p_name text,p_notiz text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.freigabe_verein(p_token); l uuid:=public.freigabe_link_id(p_token);
  n text:=public.freigabe_akteur(p_token,p_name); dauerhaft boolean; a schiri_beschaffung_intern.bestellung%rowtype;
begin
  if coalesce(p_entscheidung,'') not in ('freigegeben','abgelehnt')
     or coalesce(p_topf,'') not in ('verein','assistenz','sonder')
     or length(coalesce(p_notiz,''))>300
     or (p_entscheidung='abgelehnt' and length(btrim(coalesce(p_notiz,'')))<3) then
    raise exception 'Bitte Kostenstelle und ggf. Ablehnungsgrund angeben.';
  end if;
  select zugangsart='dauerhaft' into dauerhaft from public.freigabe_links where id=l;
  select * into a from schiri_beschaffung_intern.bestellung where id=p_id and verein_id=v and stand='beantragt'
    and (dauerhaft or link_id=l) for update;
  if not found then raise exception 'Die Position steht nicht mehr zur Entscheidung.'; end if;
  update schiri_beschaffung_intern.bestellung set stand=p_entscheidung,
    kostenstelle_beschluss=case when p_entscheidung='freigegeben' then p_topf end,
    entschieden_am=now(),entschieden_von=n,entscheidungsnotiz=nullif(btrim(coalesce(p_notiz,'')),'') where id=p_id;
  insert into schiri_beschaffung_intern.verlauf(verein_id,vorgang_id,aktion,von,details) values
    (v,p_id,p_entscheidung,n,jsonb_build_object('vorschlag',a.kostenstelle_vorschlag,
      'beschluss',case when p_entscheidung='freigegeben' then p_topf end,'notiz',p_notiz));
end $$;

create function public.obmann_vereinsbedarf_buchen(p_passwort text,p_id uuid,p_aktion text,p_auftrag uuid,
  p_tag date default null,p_cent bigint default null,p_grund text default null,p_person uuid default null,p_menge integer default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort); a schiri_beschaffung_intern.bestellung%rowtype;
  heute date:=(now() at time zone 'Europe/Berlin')::date; g text:=nullif(btrim(coalesce(p_grund,'')),'');
begin
  if p_auftrag is null then raise exception 'Buchungskennung fehlt.'; end if;
  select * into a from schiri_beschaffung_intern.bestellung where id=p_id and verein_id=v for update;
  if not found then raise exception 'Vereinsvorgang nicht gefunden.'; end if;
  if exists(select from schiri_beschaffung_intern.verlauf where id=p_auftrag and verein_id=v and vorgang_id=p_id and aktion=p_aktion) then return; end if;
  if a.stand not in ('freigegeben','historisch') then raise exception 'Der Vereinsbedarf ist noch nicht freigegeben.'; end if;
  if coalesce(p_tag,heute)>heute or length(coalesce(g,''))>200 then raise exception 'Datum oder Beleg prüfen.'; end if;
  case p_aktion
    when 'eingang' then
      if a.eingegangen_am is not null then return; end if;
      update schiri_beschaffung_intern.bestellung set eingegangen_am=coalesce(p_tag,heute) where id=p_id;
    when 'bezahlt' then
      if a.bezahlt_am is not null then raise exception 'Die Zahlung wurde bereits erfasst.'; end if;
      if p_cent is null or p_cent not between 0 and 10000000 or p_tag is null or g is null then
        raise exception 'Tatsächlichen Betrag, Zahlungsdatum und Beleg angeben.';
      end if;
      update schiri_beschaffung_intern.bestellung set bezahlt_am=p_tag,bezahlt_cent=p_cent,beleg=g where id=p_id;
    when 'rueckzahlung' then
      if a.bezahlt_am is null or p_cent is null or p_cent<1 or p_cent>a.bezahlt_cent-a.rueckzahlung_cent or g is null then
        raise exception 'Rückzahlung muss belegt sein und darf die Nettoausgabe nicht überschreiten.';
      end if;
      update schiri_beschaffung_intern.bestellung set rueckzahlung_cent=rueckzahlung_cent+p_cent where id=p_id;
    when 'ausgabe' then
      if a.eingegangen_am is null or coalesce(p_menge,0)<1 or not exists(select from public.schiedsrichter s
        where s.id=p_person and s.verein_id=v and s.aktiv and not coalesce(s.ist_test,false))
        or p_menge>a.menge-(select coalesce(sum(menge),0) from schiri_beschaffung_intern.bestandsausgabe where bestellung_id=p_id) then
        raise exception 'Person oder verfügbare Menge prüfen.';
      end if;
      insert into schiri_beschaffung_intern.bestandsausgabe(id,bestellung_id,person_id,menge) values(p_auftrag,p_id,p_person,p_menge);
    else raise exception 'Unbekannte Aktion.';
  end case;
  insert into schiri_beschaffung_intern.verlauf(id,verein_id,vorgang_id,aktion,von,details) values
    (p_auftrag,v,p_id,p_aktion,'Obmann',jsonb_strip_nulls(jsonb_build_object('datum',coalesce(p_tag,heute),'cent',p_cent,
      'beleg',g,'person',p_person,'menge',p_menge)));
end $$;

-- Ausgabe reduziert nur die Stückzahl. Der Einkauf bleibt genau eine Rechnung.
create function schiri_beschaffung_intern.bestand(p_verein uuid,p_link uuid,p_gesamt boolean,p_mit_beleg boolean)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'artikel',b.artikel,'menge',b.menge,'stand',b.stand,
    'vorschlag',b.kostenstelle_vorschlag,'beschluss',b.kostenstelle_beschluss,'vorgeschlagen_cent',b.vorgeschlagen_cent,
    'eingegangen_am',b.eingegangen_am,'bezahlt_am',b.bezahlt_am,'bezahlt_cent',b.bezahlt_cent,'rueckzahlung_cent',b.rueckzahlung_cent,
    'notiz',b.notiz,'beleg',case when p_mit_beleg then b.beleg end,'entscheidung',b.entscheidungsnotiz,
    'verfuegbar',case when b.eingegangen_am is not null then b.menge-coalesce(m.vergeben,0) else 0 end)
    order by b.erstellt_am desc),'[]'::jsonb)
  from schiri_beschaffung_intern.bestellung b
    left join lateral(select sum(x.menge) vergeben from schiri_beschaffung_intern.bestandsausgabe x where x.bestellung_id=b.id) m on true
    where b.verein_id=p_verein and (p_gesamt or b.link_id=p_link);
$$;

create function public.obmann_vereinsbedarf(p_passwort text) returns jsonb
language sql security definer set search_path = '' as $$
  select schiri_beschaffung_intern.bestand(public.obmann_verein(p_passwort),null,true,true);
$$;

create function public.freigabe_vereinsbedarf(p_token text) returns jsonb
language sql security definer set search_path = '' as $$
  select schiri_beschaffung_intern.bestand(public.freigabe_verein(p_token),l.id,l.zugangsart='dauerhaft',false)
  from public.freigabe_links l where l.id=public.freigabe_link_id(p_token);
$$;

create function public.obmann_vereinsbedarf_personen(p_passwort text) returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name) order by s.name,s.id),'[]'::jsonb)
    from public.schiedsrichter s where s.verein_id=public.obmann_verein(p_passwort)
      and s.aktiv and not coalesce(s.ist_test,false);
$$;

create function schiri_beschaffung_intern.finanzstand(p_verein uuid,p_jahr integer,p_link uuid,p_gesamt boolean) returns jsonb
language sql stable set search_path = '' as $$
  with kalender as (
    select (now() at time zone 'Europe/Berlin')::date heute
  ), jahr as (
    select coalesce(p_jahr,schiri_saison_intern.saison(p_verein,heute)) y,
      schiri_saison_intern.saison(p_verein,heute) aktuell from kalender
  ), person_ausgaben as (
    select s.id,s.name,coalesce(a.kostenstelle_beschluss,a.kostenstelle_vorschlag) topf,
      case when z.zahlung is not null then 'bezahlt'
           when a.prozess_status in ('abgelehnt','zurueckgezogen','abgeschlossen') then 'entfaellt'
           when a.freigabe_status='freigegeben' then 'offen' else 'pruefung' end phase,
      case when z.zahlung is not null then coalesce(a.nachtrag_preis_cent,a.vorlage_preis_cent)
           else coalesce(a.vorlage_preis_cent,a.preis_final_cent,a.preis_schiri_cent,a.preis_richtwert_cent) end cent,
      coalesce(z.zahlung,a.erstellt_am) tag
    from public.ausruestungs_anfragen a join public.schiedsrichter s on s.id=a.schiedsrichter_id
      cross join lateral (select coalesce(a.zahlung_angewiesen_am,a.geld_erhalten_am,a.nachtrag_vereinszahlung_am,
        case when a.erstattet and a.prozess_status='abgeschlossen' then a.abgeschlossen_am end) zahlung) z
    where a.typ='ausruestung' and s.verein_id=p_verein and not coalesce(s.ist_test,false)
      and (p_gesamt or a.vorlage_link_id=p_link) and (z.zahlung is not null or not a.keine_zahlung_faellig)
  ), zeilen as (
    select p.id,p.name,p.topf,p.phase,p.cent::bigint from person_ausgaben p,jahr
      where p.phase<>'entfaellt' and schiri_saison_intern.saison(p_verein,(p.tag at time zone 'Europe/Berlin')::date)=jahr.y
    union all
    select null,'Vereinsbestand',coalesce(b.kostenstelle_beschluss,b.kostenstelle_vorschlag),
      case when b.bezahlt_am is not null then 'bezahlt' when b.stand='beantragt' then 'pruefung' else 'offen' end,
      coalesce(b.bezahlt_cent-b.rueckzahlung_cent,b.vorgeschlagen_cent)
      from schiri_beschaffung_intern.bestellung b,jahr where b.verein_id=p_verein and b.stand<>'abgelehnt'
        and (p_gesamt or b.link_id=p_link) and schiri_saison_intern.saison(p_verein,
          coalesce(b.bezahlt_am,(b.erstellt_am at time zone 'Europe/Berlin')::date))=jahr.y
  ), gruppen as (
    select id,name,topf,coalesce(sum(cent) filter(where phase='pruefung'),0) pruefung_cent,
      coalesce(sum(cent) filter(where phase='offen'),0) offen_cent,coalesce(sum(cent) filter(where phase='bezahlt'),0) bezahlt_cent,
      count(*) filter(where cent is null) ohne_betrag
    from zeilen group by id,name,topf
  )
  select jsonb_build_object('jahr',jahr.y,'aktuell',jahr.aktuell,'gesamt',p_gesamt,
    'pruefung_cent',coalesce((select sum(g.pruefung_cent) from gruppen g),0),
    'offen_cent',coalesce((select sum(g.offen_cent) from gruppen g),0),
    'bezahlt_cent',coalesce((select sum(g.bezahlt_cent) from gruppen g),0),
    'ohne_betrag',coalesce((select sum(g.ohne_betrag) from gruppen g),0),
    'positionen',coalesce((select jsonb_agg(to_jsonb(g) order by g.name,g.topf) from gruppen g),'[]'::jsonb)) from jahr;
$$;

create function public.obmann_beschaffungsfinanzen(p_passwort text,p_jahr integer default null) returns jsonb
language sql security definer set search_path = '' as $$
  select schiri_beschaffung_intern.finanzstand(public.obmann_verein(p_passwort),p_jahr,null,true);
$$;

create function public.freigabe_beschaffungsfinanzen(p_token text,p_jahr integer default null) returns jsonb
language sql security definer set search_path = '' as $$
  select schiri_beschaffung_intern.finanzstand(public.freigabe_verein(p_token),p_jahr,l.id,l.zugangsart='dauerhaft')
  from public.freigabe_links l where l.id=public.freigabe_link_id(p_token);
$$;

revoke all on all functions in schema schiri_beschaffung_intern from public,anon,authenticated;
do $$
declare signatur text;
begin
  foreach signatur in array array['obmann_kostenstelle_vorschlagen(text,uuid,text)','obmann_anfrage_kostenstelle(text,uuid)',
    'freigabe_kostenstellen(text)','freigabe_mit_kostenstelle(text,jsonb,text,text,text)',
    'obmann_vereinsbedarf_anlegen(text,uuid,text,integer,integer,integer,text,text,date,text)',
    'freigabe_vereinsbedarf_entscheiden(text,uuid,text,text,text,text)',
    'obmann_vereinsbedarf_buchen(text,uuid,text,uuid,date,bigint,text,uuid,integer)',
    'obmann_vereinsbedarf(text)','obmann_vereinsbedarf_personen(text)','freigabe_vereinsbedarf(text)',
    'obmann_beschaffungsfinanzen(text,integer)','freigabe_beschaffungsfinanzen(text,integer)'] loop
    execute 'revoke all on function public.'||signatur||' from public,anon,authenticated';
    execute 'grant execute on function public.'||signatur||' to anon,authenticated';
  end loop;
end $$;
notify pgrst,'reload schema';
