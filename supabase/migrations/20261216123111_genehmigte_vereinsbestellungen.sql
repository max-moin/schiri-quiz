-- Dokumentiert einen schon erfolgten externen Beschluss. Kein Freigabe-Link,
-- keine erneute Entscheidung, keine Bestellung/Zahlung an Dritte ausgelöst.
alter table schiri_beschaffung_intern.bestellung
  add column externer_beschluss_am date,
  add column bestellt_am date,
  add column vorgesehene_person uuid references public.schiedsrichter(id),
  add constraint vereinsbestellung_datum_reihenfolge
    check (bestellt_am is null or eingegangen_am is null or bestellt_am <= eingegangen_am);

create function public.obmann_genehmigte_bestellung_erfassen(
  p_passwort text, p_auftrag uuid, p_artikel text, p_menge integer,
  p_stueck_cent integer, p_versand_cent integer, p_topf text, p_notiz text,
  p_genehmigt_von text, p_genehmigt_am date, p_empfaenger uuid default null,
  p_bestellt_am date default null, p_eingegangen_am date default null,
  p_bezahlt_am date default null, p_bezahlt_cent bigint default null, p_beleg text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := public.obmann_verein(p_passwort);
  heute date := (now() at time zone 'Europe/Berlin')::date;
  a text := btrim(coalesce(p_artikel,''));
  n text := btrim(coalesce(p_notiz,''));
  g text := btrim(coalesce(p_genehmigt_von,''));
  b text := nullif(btrim(coalesce(p_beleg,'')),'');
  i uuid;
begin
  if v is null then raise exception 'Kein Obmann-Zugang.'; end if;
  if p_auftrag is null or length(a) not between 2 and 100 or length(n) not between 2 and 300
     or coalesce(p_menge,0) not between 1 and 10000
     or coalesce(p_stueck_cent,-1) not between 0 and 1000000
     or coalesce(p_versand_cent,-1) not between 0 and 1000000
     or coalesce(p_topf,'') not in ('verein','assistenz','sonder') then
    raise exception 'Artikel, Menge, Preis, Grund und Vereinskostentopf prüfen.';
  end if;
  if p_genehmigt_am is null or p_genehmigt_am > heute or not isfinite(p_genehmigt_am)
     or length(g) not between 2 and 100 then
    raise exception 'Bitte angeben, wer die Bestellung wann genehmigt hat.';
  end if;
  if greatest(p_bestellt_am,p_eingegangen_am,p_bezahlt_am) > heute
     or (p_bestellt_am is not null and not isfinite(p_bestellt_am))
     or (p_eingegangen_am is not null and not isfinite(p_eingegangen_am))
     or p_bestellt_am > p_eingegangen_am then
    raise exception 'Datum prüfen: Wareneingang kann nicht vor der Bestellung liegen.';
  end if;
  if (p_bezahlt_am is null and (p_bezahlt_cent is not null or b is not null))
     or (p_bezahlt_am is not null and (not isfinite(p_bezahlt_am)
        or coalesce(p_bezahlt_cent,-1) not between 0 and 10000000 or b is null or length(b)>200)) then
    raise exception 'Eine tatsächliche Zahlung braucht Datum, Betrag und Belegverweis.';
  end if;
  -- Dieselbe Kennung bleibt bei einem Netzwerkwiederholungsversuch erhalten.
  select id into i from schiri_beschaffung_intern.bestellung where verein_id=v and auftrag_id=p_auftrag;
  if found then return i; end if;
  if p_empfaenger is not null and not exists(select from public.schiedsrichter s
      where s.id=p_empfaenger and s.verein_id=v and s.aktiv and not coalesce(s.ist_test,false)) then
    raise exception 'Die ausgewählte Person gehört nicht zum aktiven Verein.';
  end if;

  insert into schiri_beschaffung_intern.bestellung(verein_id,auftrag_id,artikel,kostenstelle_vorschlag,
    kostenstelle_beschluss,menge,stueck_cent,versand_cent,stand,notiz,entschieden_am,entschieden_von,
    entscheidungsnotiz,externer_beschluss_am,vorgesehene_person,bestellt_am,eingegangen_am,bezahlt_am,bezahlt_cent,beleg)
  values(v,p_auftrag,a,p_topf,p_topf,p_menge,p_stueck_cent,p_versand_cent,'freigegeben',n,
    p_genehmigt_am::timestamp at time zone 'Europe/Berlin',g,'Vorliegende Genehmigung dokumentiert',
    p_genehmigt_am,p_empfaenger,p_bestellt_am,p_eingegangen_am,p_bezahlt_am,p_bezahlt_cent,b)
  on conflict (verein_id,auftrag_id) do nothing returning id into i;
  if not found then
    select id into strict i from schiri_beschaffung_intern.bestellung where verein_id=v and auftrag_id=p_auftrag;
    return i;
  end if;
  insert into schiri_beschaffung_intern.verlauf(verein_id,vorgang_id,aktion,von,details) values
    (v,i,'genehmigt_erfasst','Obmann',jsonb_strip_nulls(jsonb_build_object('beschlossen_von',g,
      'beschlossen_am',p_genehmigt_am,'topf',p_topf,'person',p_empfaenger,'bestellt_am',p_bestellt_am,
      'eingegangen_am',p_eingegangen_am,'bezahlt_am',p_bezahlt_am,'bezahlt_cent',p_bezahlt_cent)));
  return i;
end $$;

create function public.obmann_vereinsbestellung_vermerken(p_passwort text,p_id uuid,p_tag date)
returns void language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort); a schiri_beschaffung_intern.bestellung%rowtype;
begin
  if v is null then raise exception 'Kein Obmann-Zugang.'; end if;
  select * into a from schiri_beschaffung_intern.bestellung where id=p_id and verein_id=v for update;
  if not found or a.stand<>'freigegeben' then raise exception 'Kein freigegebener Vereinsvorgang gefunden.'; end if;
  if p_tag is null or not isfinite(p_tag) or p_tag>(now() at time zone 'Europe/Berlin')::date or p_tag>a.eingegangen_am then
    raise exception 'Bestelldatum prüfen.';
  end if;
  if a.bestellt_am is not null then
    if a.bestellt_am=p_tag then return; end if;
    raise exception 'Für diesen Vorgang wurde bereits eine Bestellung vermerkt.';
  end if;
  update schiri_beschaffung_intern.bestellung set bestellt_am=p_tag where id=p_id;
  insert into schiri_beschaffung_intern.verlauf(verein_id,vorgang_id,aktion,von,details)
    values(v,p_id,'bestellt','Obmann',jsonb_build_object('datum',p_tag));
end $$;

create or replace function schiri_beschaffung_intern.bestand(p_verein uuid,p_link uuid,p_gesamt boolean,p_mit_beleg boolean)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'artikel',b.artikel,'menge',b.menge,'stand',b.stand,
    'vorschlag',b.kostenstelle_vorschlag,'beschluss',b.kostenstelle_beschluss,'vorgeschlagen_cent',b.vorgeschlagen_cent,
    'bestellt_am',b.bestellt_am,'eingegangen_am',b.eingegangen_am,'bezahlt_am',b.bezahlt_am,
    'bezahlt_cent',b.bezahlt_cent,'rueckzahlung_cent',b.rueckzahlung_cent,'notiz',b.notiz,
    'beleg',case when p_mit_beleg then b.beleg end,'entscheidung',b.entscheidungsnotiz,
    'beschlossen_am',b.externer_beschluss_am,
    'beschlossen_von',case when p_mit_beleg and b.externer_beschluss_am is not null then b.entschieden_von end,
    'empfaenger_id',s.id,'empfaenger',s.name,
    'verfuegbar',case when b.eingegangen_am is not null then b.menge-coalesce(m.vergeben,0) else 0 end)
    order by b.erstellt_am desc),'[]'::jsonb)
  from schiri_beschaffung_intern.bestellung b
    left join public.schiedsrichter s on p_mit_beleg and s.id=b.vorgesehene_person and s.verein_id=b.verein_id
    left join lateral(select sum(x.menge) vergeben from schiri_beschaffung_intern.bestandsausgabe x where x.bestellung_id=b.id) m on true
    where b.verein_id=p_verein and (p_gesamt or b.link_id=p_link);
$$;

revoke all on function public.obmann_genehmigte_bestellung_erfassen(text,uuid,text,integer,integer,integer,text,text,text,date,uuid,date,date,date,bigint,text) from public,anon,authenticated;
revoke all on function public.obmann_vereinsbestellung_vermerken(text,uuid,date) from public,anon,authenticated;
grant execute on function public.obmann_genehmigte_bestellung_erfassen(text,uuid,text,integer,integer,integer,text,text,text,date,uuid,date,date,date,bigint,text) to anon,authenticated;
grant execute on function public.obmann_vereinsbestellung_vermerken(text,uuid,date) to anon,authenticated;
notify pgrst,'reload schema';
