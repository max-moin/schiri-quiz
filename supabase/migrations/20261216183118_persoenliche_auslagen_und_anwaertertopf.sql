-- Persönlich zugeordnete Vereinsausgaben auf der vorhandenen Bestellung.
-- Nur explizit vorgemerkte Auslagen und keine automatische Nachricht.
create table schiri_beschaffung_intern.persoenliche_auslage(
  bestellung_id uuid primary key references schiri_beschaffung_intern.bestellung(id),
  topf text not null check(topf in ('anwaerter','assistenz')),
  vorgemerkt_am timestamptz not null default now(),
  abrechnung_id uuid references schiri_beschaffung_intern.abrechnung(id),
  cent integer check(cent>0),
  check ((abrechnung_id is null)=(cent is null))
);
alter table schiri_beschaffung_intern.persoenliche_auslage enable row level security;
revoke all on schiri_beschaffung_intern.persoenliche_auslage from public,anon,authenticated;
create index on schiri_beschaffung_intern.persoenliche_auslage(abrechnung_id) where abrechnung_id is not null;

create function schiri_beschaffung_intern.auslagen_liste(p_verein uuid,p_entwuerfe boolean) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'artikel',b.artikel,'cent',b.vorgeschlagen_cent,
    'person',s.name,'topf',a.topf,'vorgemerkt',a.bestellung_id is not null,
    'hinweis',b.notiz,'bestellt_am',b.bestellt_am) order by b.bestellt_am,b.id),'[]'::jsonb)
  from schiri_beschaffung_intern.bestellung b
  join public.schiedsrichter s on s.id=b.vorgesehene_person and s.verein_id=b.verein_id and not coalesce(s.ist_test,false)
  left join schiri_beschaffung_intern.persoenliche_auslage a on a.bestellung_id=b.id
  where b.verein_id=p_verein and b.stand='freigegeben' and b.externer_beschluss_am is not null
    and b.bestellt_am is not null and b.bezahlt_am is null and b.vorgeschlagen_cent between 1 and 10000000
    and a.abrechnung_id is null and (p_entwuerfe or a.bestellung_id is not null);
$$;
revoke all on function schiri_beschaffung_intern.auslagen_liste(uuid,boolean) from public,anon,authenticated;
create function public.obmann_persoenliche_auslagen(p_passwort text) returns jsonb
language sql security definer set search_path = '' as $$
  select schiri_beschaffung_intern.auslagen_liste(public.obmann_verein(p_passwort),true);
$$;
create function public.obmann_auslage_vormerken(p_passwort text,p_id uuid,p_topf text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort);
begin
  if p_topf is null or p_topf not in ('anwaerter','assistenz') then raise exception 'Bitte Kostenstelle wählen.'; end if;
  perform 1 from schiri_beschaffung_intern.bestellung b
    join public.schiedsrichter s on s.id=b.vorgesehene_person and s.verein_id=v and not coalesce(s.ist_test,false)
    where b.id=p_id and b.verein_id=v and b.stand='freigegeben' and b.externer_beschluss_am is not null
      and b.bestellt_am is not null and b.bezahlt_am is null and b.vorgeschlagen_cent between 1 and 10000000 for update of b;
  if not found then raise exception 'Eine bereits genehmigte, bestellte und persönlich zugeordnete Position auswählen.'; end if;
  insert into schiri_beschaffung_intern.persoenliche_auslage(bestellung_id,topf) values(p_id,p_topf)
    on conflict(bestellung_id) do update set topf=excluded.topf
      where schiri_beschaffung_intern.persoenliche_auslage.abrechnung_id is null;
  if not found then raise exception 'Die Auslage ist bereits einer Erstattung zugeordnet.'; end if;
end $$;

create function public.obmann_auslagen_einreichen(p_passwort text,p_auftrag uuid,p_titel text,p_cent integer,
  p_mime text,p_beleg_base64 text,p_bestellungen uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort); i uuid; b bytea; r record; n int:=0; summe bigint:=0;
begin
  if v is null then raise exception 'Kein Obmann-Zugang.'; end if;
  if p_auftrag is null or length(btrim(coalesce(p_titel,''))) not between 2 and 100
    or coalesce(p_cent,0) not between 1 and 10000000
    or length(coalesce(p_beleg_base64,'')) not between 12 and 1398104
    or coalesce(p_mime,'') not in ('application/pdf','image/jpeg','image/png')
    or coalesce(cardinality(p_bestellungen),0) not between 1 and 30 then
    raise exception 'Bitte Positionen, Titel, Rechnungsbetrag und Beleg prüfen.';
  end if;
  select id into i from schiri_beschaffung_intern.abrechnung where verein_id=v and auftrag=p_auftrag;
  if found then return i; end if;
  b:=decode(p_beleg_base64,'base64');
  if octet_length(b) not between 8 and 1048576 or not (
       (p_mime='application/pdf' and encode(substring(b for 5),'hex')='255044462d')
    or (p_mime='image/jpeg' and encode(substring(b for 3),'hex')='ffd8ff')
    or (p_mime='image/png' and encode(substring(b for 8),'hex')='89504e470d0a1a0a')) then
    raise exception 'Die Datei stimmt nicht mit dem Belegformat überein.';
  end if;
  for r in select o.id,o.vorgeschlagen_cent from schiri_beschaffung_intern.bestellung o
    join schiri_beschaffung_intern.persoenliche_auslage a on a.bestellung_id=o.id
    where o.id=any(p_bestellungen) and o.verein_id=v and o.stand='freigegeben'
      and o.bestellt_am is not null and o.bezahlt_am is null and a.abrechnung_id is null
    order by o.id for update of o,a loop
    n:=n+1; summe:=summe+r.vorgeschlagen_cent;
  end loop;
  -- Bei einer Wiederholung kann die erste Anfrage inzwischen committed sein.
  select id into i from schiri_beschaffung_intern.abrechnung where verein_id=v and auftrag=p_auftrag;
  if found then return i; end if;
  if n<>cardinality(p_bestellungen) or summe<>p_cent then
    raise exception 'Die gewählten Auslagen müssen dem Belegbetrag entsprechen und noch offen sein.';
  end if;
  insert into schiri_beschaffung_intern.abrechnung(verein_id,auftrag,art,titel,summe_cent,beleg_mime,beleg,beleg_fingerabdruck)
    values(v,p_auftrag,'sammel',btrim(p_titel),p_cent,p_mime,b,md5(b)) returning id into i;
  update schiri_beschaffung_intern.persoenliche_auslage a set abrechnung_id=i,cent=o.vorgeschlagen_cent
    from schiri_beschaffung_intern.bestellung o where a.bestellung_id=o.id and o.id=any(p_bestellungen) and o.verein_id=v;
  return i;
exception when unique_violation then
  select id into i from schiri_beschaffung_intern.abrechnung where verein_id=v and auftrag=p_auftrag;
  if i is not null then return i; end if;
  raise exception 'Dieser Beleg ist bereits erfasst.';
end $$;

-- Alte Einzelwege dürfen eine vorgemerkte Auslage nicht als Vereinszahlung erfassen.
create function schiri_beschaffung_intern.auslage_sperre() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  select x.cent,k.status into a from schiri_beschaffung_intern.persoenliche_auslage x
    left join schiri_beschaffung_intern.abrechnung k on k.id=x.abrechnung_id
    where x.bestellung_id=old.id;
  if found and (new.bezahlt_am is distinct from old.bezahlt_am or new.bezahlt_cent is distinct from old.bezahlt_cent
     or new.beleg is distinct from old.beleg) then
    if a.status is distinct from 'bezahlt' or new.bezahlt_cent is distinct from a.cent::bigint or old.bezahlt_am is not null then
      raise exception 'Persönliche Auslage nur über die Abrechnung als bezahlt bestätigen.';
    end if;
  end if;
  return new;
end $$;
revoke all on function schiri_beschaffung_intern.auslage_sperre() from public,anon,authenticated;
create trigger persoenliche_auslage_sperre before update of bezahlt_am,bezahlt_cent,beleg on schiri_beschaffung_intern.bestellung
  for each row execute function schiri_beschaffung_intern.auslage_sperre();

create or replace function schiri_beschaffung_intern.abrechnungsstand(p_verein uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('auslagen',schiri_beschaffung_intern.auslagen_liste(p_verein,false),'abrechnungen',coalesce((
    select jsonb_agg(jsonb_build_object('id',a.id,'art',a.art,'titel',a.titel,'soll_jahr',a.soll_jahr,'event_am',a.event_am,
      'summe_cent',a.summe_cent,'status',a.status,'bezahlt_am',a.bezahlt_am,'von',a.verantwortlicher,'positionen',
      coalesce((select jsonb_agg(k.position order by k.name,k.id) from (
        select x.id,s.name,jsonb_build_object('id',x.id,'person',s.name,'artikel',x.kategorie,'cent',p.cent,
          'topf',coalesce(x.kostenstelle_beschluss,x.kostenstelle_vorschlag)) position
        from schiri_beschaffung_intern.abrechnungsposition p join public.ausruestungs_anfragen x on x.id=p.anfrage_id
        join public.schiedsrichter s on s.id=x.schiedsrichter_id and s.verein_id=p_verein
        where p.abrechnung_id=a.id
        union all
        select o.id,s.name,jsonb_build_object('id',o.id,'person',s.name,'artikel_text',o.artikel,
          'topf',v.topf,'rolle',case when v.topf='anwaerter' then 'Anwärter' end,'cent',v.cent)
        from schiri_beschaffung_intern.persoenliche_auslage v join schiri_beschaffung_intern.bestellung o on o.id=v.bestellung_id
        join public.schiedsrichter s on s.id=o.vorgesehene_person and s.verein_id=p_verein
        where v.abrechnung_id=a.id and o.verein_id=p_verein
      ) k),'[]'::jsonb)) order by a.erstellt_am desc)
    from (select * from schiri_beschaffung_intern.abrechnung a where a.verein_id=p_verein
      order by (status='bezahlt'),erstellt_am desc limit 60) a),'[]'::jsonb),
    'gruppenkasse',coalesce((select jsonb_agg(jsonb_build_object('jahr',k.soll_jahr,'frei_cent',20000-coalesce(g.betrag,0),
       'bezahlt_cent',coalesce(g.bezahlt,0)) order by k.soll_jahr desc)
      from schiri_beschaffung_intern.gruppenkasse k left join lateral (select sum(a.summe_cent) betrag,
        sum(a.summe_cent) filter(where a.status='bezahlt') bezahlt from schiri_beschaffung_intern.abrechnung a
        where a.verein_id=k.verein_id and a.soll_jahr=k.soll_jahr and a.art='gruppe') g on true where k.verein_id=p_verein),'[]'::jsonb));
$$;

create or replace function public.freigabe_abrechnung_bestaetigen(p_token text,p_id uuid,p_aktion text) returns void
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
    for z in select bestellung_id,cent from schiri_beschaffung_intern.persoenliche_auslage where abrechnung_id=p_id order by bestellung_id loop
      update schiri_beschaffung_intern.bestellung set bezahlt_am=(now() at time zone 'Europe/Berlin')::date,
        bezahlt_cent=z.cent,beleg='Auslagenerstattung '||p_id::text where id=z.bestellung_id and verein_id=v and bezahlt_am is null;
      if not found then raise exception 'Eine Position ist bereits bezahlt; nichts wurde bestätigt.'; end if;
      insert into schiri_beschaffung_intern.verlauf(verein_id,vorgang_id,aktion,von,details) values
        (v,z.bestellung_id,'auslage_erstattet',n,jsonb_build_object('cent',z.cent,'abrechnung',p_id));
    end loop;
  else raise exception 'Unbekannte Aktion.';
  end if;
end $$;

create or replace function schiri_beschaffung_intern.finanzstand(p_verein uuid,p_jahr integer,p_link uuid,p_gesamt boolean) returns jsonb
language sql stable set search_path = '' as $$
  with kalender as (select (now() at time zone 'Europe/Berlin')::date heute), jahr as (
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
    select s.id,coalesce(s.name,'Vereinsbestand'),coalesce(a.topf,b.kostenstelle_beschluss,b.kostenstelle_vorschlag),
      case when b.bezahlt_am is not null then 'bezahlt' when b.stand='beantragt' then 'pruefung' else 'offen' end,
      coalesce(b.bezahlt_cent-b.rueckzahlung_cent,b.vorgeschlagen_cent)
      from schiri_beschaffung_intern.bestellung b
      left join schiri_beschaffung_intern.persoenliche_auslage a on a.bestellung_id=b.id
      left join public.schiedsrichter s on p_gesamt and a.bestellung_id is not null
        and s.id=b.vorgesehene_person and s.verein_id=p_verein and not coalesce(s.ist_test,false)
      cross join jahr where b.verein_id=p_verein and b.stand<>'abgelehnt'
        and (p_gesamt or (b.link_id=p_link and a.bestellung_id is null)) and schiri_saison_intern.saison(p_verein,
          coalesce(b.bezahlt_am,(b.erstellt_am at time zone 'Europe/Berlin')::date))=jahr.y
  ), gruppen as (
    select id,name,topf,coalesce(sum(cent) filter(where phase='pruefung'),0) pruefung_cent,
      coalesce(sum(cent) filter(where phase='offen'),0) offen_cent,coalesce(sum(cent) filter(where phase='bezahlt'),0) bezahlt_cent,
      count(*) filter(where cent is null) ohne_betrag from zeilen group by id,name,topf
  )
  select jsonb_build_object('jahr',jahr.y,'aktuell',jahr.aktuell,'gesamt',p_gesamt,
    'pruefung_cent',coalesce((select sum(g.pruefung_cent) from gruppen g),0),
    'offen_cent',coalesce((select sum(g.offen_cent) from gruppen g),0),
    'bezahlt_cent',coalesce((select sum(g.bezahlt_cent) from gruppen g),0),
    'ohne_betrag',coalesce((select sum(g.ohne_betrag) from gruppen g),0),
    'positionen',coalesce((select jsonb_agg(to_jsonb(g) order by g.name,g.topf) from gruppen g),'[]'::jsonb)) from jahr;
$$;

revoke all on function public.obmann_persoenliche_auslagen(text),public.obmann_auslage_vormerken(text,uuid,text),
  public.obmann_auslagen_einreichen(text,uuid,text,integer,text,text,uuid[]) from public,anon,authenticated;
grant execute on function public.obmann_persoenliche_auslagen(text),public.obmann_auslage_vormerken(text,uuid,text),
  public.obmann_auslagen_einreichen(text,uuid,text,integer,text,text,uuid[]) to anon,authenticated;
notify pgrst,'reload schema';
