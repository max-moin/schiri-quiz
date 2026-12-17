-- Personenbezug bleibt am normalen Vorgang, nicht am Vereinsbestand.
alter table public.ausruestungs_anfragen
  drop constraint ausruestungs_anfragen_kostenstelle_vorschlag_check,
  drop constraint ausruestungs_anfragen_kostenstelle_beschluss_check,
  add constraint ausruestungs_anfragen_kostenstelle_vorschlag_check
    check (kostenstelle_vorschlag in ('budget','verein','assistenz','sonder','anwaerter')),
  add constraint ausruestungs_anfragen_kostenstelle_beschluss_check
    check (kostenstelle_beschluss in ('budget','verein','assistenz','sonder','anwaerter'));

create table schiri_beschaffung_intern.obmann_anlage(
  anfrage_id uuid primary key references public.ausruestungs_anfragen(id) on delete cascade deferrable initially deferred,
  verein_id uuid not null references public.vereine(id),
  abdruck text not null
);
alter table schiri_beschaffung_intern.obmann_anlage enable row level security;
revoke all on schiri_beschaffung_intern.obmann_anlage from public,anon,authenticated;
create index on schiri_beschaffung_intern.obmann_anlage(verein_id);

create function schiri_beschaffung_intern.ist_anwaerter(p_person uuid,p_verein uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists(
    select from schiri_saison_intern.personenbeginn e join public.vereine v on v.id=p_verein
    where e.person_id=p_person and v.oeffentliche_kennung='loebtauer-kickers'
      and e.jahr>schiri_saison_intern.saison(p_verein,(now() at time zone 'Europe/Berlin')::date));
$$;
revoke all on function schiri_beschaffung_intern.ist_anwaerter(uuid,uuid) from public,anon,authenticated;

-- Auch Anfragen aus der Schiri-Website erhalten diese Standardzuordnung.
create or replace function schiri_beschaffung_intern.vorgang_topf() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if new.typ <> 'ausruestung' then return new; end if;
  if tg_op='INSERT' then
    select verein_id into v from public.schiedsrichter where id=new.schiedsrichter_id;
    if new.kategorie='schiedsrichterfahnen' then
      new.kostenstelle_vorschlag:='assistenz';
    elsif new.kategorie='trikot' and schiri_beschaffung_intern.ist_anwaerter(new.schiedsrichter_id,v) then
      new.kostenstelle_vorschlag:='anwaerter';
    end if;
  elsif new.prozess_status='freigegeben' and old.prozess_status is distinct from new.prozess_status then
    new.kostenstelle_beschluss:=coalesce(new.kostenstelle_beschluss,new.kostenstelle_vorschlag);
  elsif new.prozess_status in ('geprueft','eingereicht') and old.prozess_status is distinct from new.prozess_status
    and not exists(select from schiri_saison_intern.buchung where anfrage_id=new.id)
    and old.zahlung_angewiesen_am is null and old.geld_erhalten_am is null and not old.erstattet then
    new.kostenstelle_beschluss:=null;
  end if;
  return new;
end $$;
revoke all on function schiri_beschaffung_intern.vorgang_topf() from public,anon,authenticated;

-- Geschützte Sonderzuordnungen sind keine Wahl des Schiedsrichters/Clients.
create function schiri_beschaffung_intern.personen_topf_schuetzen() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.typ='ausruestung' and old.prozess_status in ('eingereicht','geprueft','vorgelegt')
    and (old.kostenstelle_vorschlag='anwaerter' or (old.kategorie='schiedsrichterfahnen' and old.kostenstelle_vorschlag='assistenz'))
    and (new.kostenstelle_vorschlag is distinct from old.kostenstelle_vorschlag
      or (new.kostenstelle_beschluss is not null and new.kostenstelle_beschluss is distinct from old.kostenstelle_vorschlag)) then
    raise exception 'Die Sonderkostenstelle dieses Artikels ist fest zugeordnet.';
  end if;
  return new;
end $$;
revoke all on function schiri_beschaffung_intern.personen_topf_schuetzen() from public,anon,authenticated;
create trigger personen_topf_schuetzen before update of kostenstelle_vorschlag,kostenstelle_beschluss
on public.ausruestungs_anfragen for each row execute function schiri_beschaffung_intern.personen_topf_schuetzen();

create or replace function public.obmann_kostenstelle_vorschlagen(p_passwort text,p_id uuid,p_topf text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_verein uuid:=public.obmann_verein(p_passwort); a public.ausruestungs_anfragen%rowtype;
begin
  if p_topf is null or p_topf not in ('budget','verein','assistenz','sonder','anwaerter') then raise exception 'Unbekannte Kostenstelle.'; end if;
  select t.* into a from public.ausruestungs_anfragen t join public.schiedsrichter s on s.id=t.schiedsrichter_id
    where t.id=p_id and t.typ='ausruestung' and s.verein_id=v_verein for update of t;
  if not found or a.prozess_status not in ('eingereicht','geprueft') or a.kostenstelle_beschluss is not null
     or a.zahlung_angewiesen_am is not null or a.geld_erhalten_am is not null or a.erstattet
     or exists(select from schiri_saison_intern.buchung where anfrage_id=p_id) then
    raise exception 'Kostenstelle kann nur vor der Vorlage geändert werden.';
  end if;
  if p_topf='anwaerter' and a.kostenstelle_vorschlag<>'anwaerter' then
    raise exception 'Die Erstausstattung wird nur automatisch zugeordnet.';
  end if;
  if a.kostenstelle_vorschlag<>p_topf then
    update public.ausruestungs_anfragen set kostenstelle_vorschlag=p_topf where id=p_id;
    insert into schiri_beschaffung_intern.verlauf(verein_id,vorgang_id,aktion,von,details)
      values(v_verein,p_id,'vorschlag','Obmann',jsonb_build_object('alt',a.kostenstelle_vorschlag,'neu',p_topf));
  end if;
end $$;

-- Normale Freigabe und Audit beibehalten, zusätzlich den Erstausstattungstopf zulassen.
create or replace function public.freigabe_mit_kostenstelle(p_token text,p_positionen jsonb,p_entscheidung text,p_name text,p_notiz text default null)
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
    if ziel not in ('budget','verein','assistenz','sonder','anwaerter')
      or (ziel='anwaerter' and a.kostenstelle_vorschlag<>'anwaerter') then raise exception 'Unbekannte Kostenstelle.'; end if;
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

-- Rolle und Herkunft eines neuen Vorgangs korrekt im bestehenden Verlauf.
create or replace function public.ausruestung_anfrage_eroeffnen() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if new.typ <> 'ausruestung' then return new; end if;
  if exists(select from schiri_beschaffung_intern.obmann_anlage where anfrage_id=new.id) then
    perform public.ausruestung_ereignis_schreiben(new.id,'eingereicht','obmann','Obmann',
      'Für den Schiedsrichter angelegt',new.preis_final_cent,false);
    if new.prozess_status='freigegeben' then
      perform public.ausruestung_ereignis_schreiben(new.id,'freigegeben','obmann','Obmann',
        new.freigabe_notiz,new.vorlage_preis_cent,false);
    end if;
  else
    select s.name into v_name from public.schiedsrichter s where s.id=new.schiedsrichter_id;
    perform public.ausruestung_ereignis_schreiben(new.id,'eingereicht','schiri',v_name,null,new.preis_schiri_cent,true);
  end if;
  return new;
end $$;

create function public.obmann_beschaffung_personen(p_passwort text) returns jsonb
language sql security definer set search_path = '' as $$
  select jsonb_build_object('pauschalfreigabe',v.oeffentliche_kennung='loebtauer-kickers',
    'personen',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,
      'anwaerter',schiri_beschaffung_intern.ist_anwaerter(s.id,v.id)) order by s.name,s.id)
      from public.schiedsrichter s where s.verein_id=v.id and s.aktiv and not coalesce(s.ist_test,false)),'[]'::jsonb))
  from public.vereine v where v.id=public.obmann_verein(p_passwort);
$$;

create function public.obmann_persoenliche_anfrage_anlegen(p_passwort text,p_id uuid,p_person uuid,p_kategorie text,
  p_weg text,p_bereits_genehmigt boolean,p_cent integer default null,p_farbe text default null,
  p_groesse text default null,p_aermel text default null,p_notiz text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort); topf text:='budget'; kickers boolean; anwaerter boolean;
  a boolean:=coalesce(p_bereits_genehmigt,false); jetzt timestamptz:=now(); grund text; abd text;
  f text:=nullif(btrim(p_farbe),''); g text:=nullif(btrim(p_groesse),'');
  arm text:=nullif(btrim(p_aermel),''); n text:=nullif(btrim(p_notiz),''); jahr integer;
begin
  if v is null then raise exception 'Kein Obmann-Zugang.'; end if;
  if p_id is null or p_person is null or coalesce(p_kategorie,'') not in (
      'trikot','hose','stutzen','schuhe','spielnotizkarten','spesenquittungen',
      'schiedsrichtermappe','gelbe_karte','rote_karte','pfeife','headset','funkfahnen','schiedsrichterfahnen','sporttasche','sonstiges')
    or coalesce(p_weg,'') not in ('weg1_obmann_besorgt','weg2_schiri_besorgt')
    or (p_cent is not null and p_cent not between 1 and 500000)
    or (p_kategorie='sonstiges' and length(coalesce(n,''))<2)
    or (arm is not null and (p_kategorie<>'trikot' or arm not in ('kurz','lang')))
    or greatest(length(f),length(g))>80 or length(n)>1000 then raise exception 'Bitte Artikel, Merkmale und Betrag prüfen.'; end if;
  perform 1 from public.schiedsrichter s where s.id=p_person and s.verein_id=v and s.aktiv and not coalesce(s.ist_test,false) for update;
  if not found then raise exception 'Keine aktive Person im eigenen Verein gefunden.'; end if;
  abd:=md5(jsonb_build_array(p_person,p_kategorie,p_weg,a,p_cent,f,g,arm,n)::text);
  if exists(select from schiri_beschaffung_intern.obmann_anlage x where x.anfrage_id=p_id and x.verein_id=v and x.abdruck=abd) then
    return p_id;
  end if;
  if exists(select from public.ausruestungs_anfragen where id=p_id) then raise exception 'Dieser Vorgang ist bereits erfasst.'; end if;
  select oeffentliche_kennung='loebtauer-kickers' into kickers from public.vereine where id=v;
  anwaerter:=schiri_beschaffung_intern.ist_anwaerter(p_person,v);
  if p_kategorie='schiedsrichterfahnen' then topf:='assistenz';
  elsif p_kategorie='trikot' and anwaerter then topf:='anwaerter'; end if;
  if a then
    if kickers is distinct from true or topf not in ('anwaerter','assistenz') then raise exception 'Diese Position braucht eine Vorstandsgenehmigung.'; end if;
    if p_cent is null then raise exception 'Für eine bereits genehmigte Position bitte den Betrag angeben.'; end if;
    if topf='anwaerter' then
      jahr:=schiri_saison_intern.saison(v,(jetzt at time zone 'Europe/Berlin')::date);
      if (select count(*) from public.ausruestungs_anfragen x where x.schiedsrichter_id=p_person and x.kategorie='trikot'
          and coalesce(x.kostenstelle_beschluss,x.kostenstelle_vorschlag)='anwaerter' and x.freigabe_status='freigegeben'
          and x.prozess_status not in ('zurueckgezogen','abgelehnt')
          and schiri_saison_intern.saison(v,(x.erstellt_am at time zone 'Europe/Berlin')::date)=jahr)>=2 then
        raise exception 'Die zwei regulären Anwärtertrikots sind bereits erfasst. Eine weitere Freigabe ist nötig.';
      end if;
    end if;
    grund:=case when topf='anwaerter' then 'Vereinsregel · Anwärter-Erstausstattung' else 'Vereinsregel · Assistentenfahnen' end;
  end if;
  insert into schiri_beschaffung_intern.obmann_anlage values(p_id,v,abd);
  insert into public.ausruestungs_anfragen(id,schiedsrichter_id,typ,kategorie,farbe,groesse,aermellaenge,anmerkung,beschaffungsweg,
    preis_final_cent,status,prozess_status,obmann_gesehen,schiri_gesehen,kostenstelle_vorschlag,kostenstelle_beschluss,
    freigabe_status,freigabe_name,freigabe_notiz,freigabe_am,vorlage_am,vorlage_preis_cent,entschieden_am)
  values(p_id,p_person,'ausruestung',p_kategorie,f,g,arm,n,p_weg,
    p_cent,case when a then 'angenommen' else 'offen' end,case when a then 'freigegeben' else 'eingereicht' end,
    true,false,topf,case when a then topf end,
    case when a then 'freigegeben' else 'nicht_vorgelegt' end,case when a then 'Vereinsbeschluss (vorab)' end,grund,
    case when a then jetzt end,case when a then jetzt end,case when a then p_cent end,case when a then jetzt end);
  if a then
    insert into schiri_beschaffung_intern.verlauf(verein_id,vorgang_id,aktion,von,details)
      values(v,p_id,'vorab_genehmigt','Obmann',jsonb_build_object('topf',topf,'grund',grund,'cent',p_cent));
  end if;
  return p_id;
end $$;
revoke all on function public.obmann_beschaffung_personen(text),
  public.obmann_persoenliche_anfrage_anlegen(text,uuid,uuid,text,text,boolean,integer,text,text,text,text) from public,anon,authenticated;
grant execute on function public.obmann_beschaffung_personen(text),
  public.obmann_persoenliche_anfrage_anlegen(text,uuid,uuid,text,text,boolean,integer,text,text,text,text) to anon,authenticated;
notify pgrst,'reload schema';
