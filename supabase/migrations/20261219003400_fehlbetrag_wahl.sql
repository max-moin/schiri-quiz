-- Wahl beim Budgetfehlbetrag (19.12.2026, Wunsch Max): Reicht das
-- Saisonbudget eines Schiris nicht, entscheidet der Vereinsverantwortliche
-- bei der Freigabe, ob der Rest vom Verein übernommen wird oder vom Budget
-- der nächsten Saison abgeht. Gespeichert wird die Wahl je Anfrage in der
-- bisherigen Folgeprüfung; gebucht wird wie bisher erst bei der Bestellung.

alter table schiri_beschaffung_intern.folgepruefung
  add column if not exists art text not null default 'pruefen'
  check (art in ('pruefen','verein','folgejahr'));

create or replace function public.freigabe_kontingent_entscheiden(p_token text, p_positionen jsonb, p_name text, p_notiz text default null)
returns void language plpgsql security definer set search_path to '' as $function$
declare v uuid:=public.freigabe_verein(p_token); l uuid:=public.freigabe_link_id(p_token);
  dauerhaft boolean; z record; r jsonb; frei integer; fehlt integer;
  y integer:=schiri_saison_intern.saison(public.freigabe_verein(p_token),(now() at time zone 'Europe/Berlin')::date);
begin
  select zugangsart='dauerhaft' into dauerhaft from public.freigabe_links where id=l;
  if jsonb_typeof(p_positionen) is distinct from 'array' or jsonb_array_length(p_positionen) not between 1 and 12 then
    raise exception 'Ungültige Auswahl.';
  end if;
  perform a.id from public.ausruestungs_anfragen a join jsonb_to_recordset(p_positionen) x(id uuid,topf text,rest text) on x.id=a.id
    join public.schiedsrichter s on s.id=a.schiedsrichter_id where s.verein_id=v and a.typ='ausruestung'
      and a.prozess_status='vorgelegt' and (dauerhaft or a.vorlage_link_id=l) order by a.id for update of a;
  for z in select a.schiedsrichter_id,sum(a.vorlage_preis_cent) summe_cent,
      bool_and(x.rest in ('verein','folgejahr')) gewaehlt, min(x.rest) rest_min, max(x.rest) rest_max,
      array_agg(a.id) ids
    from jsonb_to_recordset(p_positionen) x(id uuid,topf text,rest text)
    join public.ausruestungs_anfragen a on a.id=x.id
    join public.schiedsrichter s on s.id=a.schiedsrichter_id
    where s.verein_id=v and a.typ='ausruestung' and a.prozess_status='vorgelegt'
      and (dauerhaft or a.vorlage_link_id=l) and coalesce(x.topf,a.kostenstelle_vorschlag)='budget'
      group by a.schiedsrichter_id loop
    r:=schiri_saison_intern.person_stand(z.schiedsrichter_id);
    if r->>'aktiviert'='true' then
      if r->>'berechtigt' is distinct from 'true' then
        raise exception 'Für diese Person gibt es kein Budget. Bitte Vereinskonto wählen.';
      end if;
      frei:=(r->>'rest_cent')::integer;
      if frei<z.summe_cent then
        if not coalesce(z.gewaehlt,false) or z.rest_min<>z.rest_max then
          raise exception 'Budget reicht nicht. Bitte wählen, ob der Verein den Rest übernimmt oder er ins nächste Budget geht.';
        end if;
        fehlt:=z.summe_cent-greatest(0,frei);
        if z.rest_min='folgejahr' and fehlt>10000 then
          raise exception 'Der Rest ist größer als ein ganzes Jahresbudget. Bitte Vereinskonto wählen.';
        end if;
        insert into schiri_beschaffung_intern.folgepruefung(anfrage_id,jahr,betrag_cent,grund,erfasst_von,art)
          select i,y+1,fehlt,case z.rest_min when 'verein' then 'Rest übernimmt der Verein'
            else 'Rest geht ins Budget '||(y+1) end,public.freigabe_akteur(p_token,p_name),z.rest_min
          from unnest(z.ids) i
          on conflict(anfrage_id) do update set jahr=excluded.jahr,betrag_cent=excluded.betrag_cent,grund=excluded.grund,
            erfasst_von=excluded.erfasst_von,erfasst_am=now(),art=excluded.art;
      end if;
    end if;
  end loop;
  perform public.freigabe_mit_kostenstelle(p_token,
    (select jsonb_agg(jsonb_build_object('id',x.id,'topf',x.topf)) from jsonb_to_recordset(p_positionen) x(id uuid,topf text)),
    'freigegeben',p_name,p_notiz);
end $function$;

-- Buchung bei der Bestellung: Ohne Wahl bleibt ein Fehlbetrag wie bisher
-- "pruefen". Mit Wahl wird sofort gebucht.
create or replace function schiri_saison_intern.abbuchen(p_person uuid, p_jahr integer, p_cent integer, p_id uuid, p_quelle text, p_notiz text, p_anfrage uuid default null)
returns void language plpgsql set search_path to '' as $function$
declare frei integer; offen integer:=p_cent; teil record; anteil_cent integer; wahl text; betrag integer; notiz text:=p_notiz;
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
    select art into wahl from schiri_beschaffung_intern.folgepruefung where anfrage_id=p_anfrage;
    if wahl='folgejahr' and p_cent-greatest(0,frei)>10000 then wahl:=null; end if;
    if wahl='verein' then
      if frei<=0 then return; end if; -- Verein trägt alles, nichts vom Budget.
      betrag:=frei;
      notiz:=left(p_notiz||' · '||replace(to_char((p_cent-frei)/100.0,'FM999990.00'),'.',',')||' € übernimmt der Verein',200);
    elsif wahl='folgejahr' then
      betrag:=p_cent;
      notiz:=left(p_notiz||' · '||replace(to_char((p_cent-greatest(0,frei))/100.0,'FM999990.00'),'.',',')||' € aus Budget '||(p_jahr+1),200);
    else
      insert into schiri_saison_intern.buchung(id,person_id,saison,betrag,quelle,anfrage_id,notiz,status)
        values(p_id,p_person,p_jahr,p_cent,p_quelle,p_anfrage,p_notiz,'pruefen');
      return;
    end if;
    insert into schiri_saison_intern.buchung(id,person_id,saison,betrag,quelle,anfrage_id,notiz,status)
      values(p_id,p_person,p_jahr,betrag,p_quelle,p_anfrage,notiz,'gebucht');
    offen:=least(betrag,greatest(0,frei));
    for teil in select * from schiri_saison_intern.rest(p_person,p_jahr) r where r.cent>0 order by r.jahr loop
      exit when offen=0;
      anteil_cent:=least(offen,teil.cent);
      insert into schiri_saison_intern.anteil values(p_id,teil.jahr,anteil_cent);
      offen:=offen-anteil_cent;
    end loop;
    if betrag-greatest(0,frei)>0 then
      insert into schiri_saison_intern.anteil values(p_id,p_jahr+1,betrag-greatest(0,frei));
    end if;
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
end $function$;
