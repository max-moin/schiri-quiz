-- Dokumentationsweg, keine Workflow-Aktion. Der eingefrorene Freigabepreis bleibt erhalten.
alter table public.ausruestungs_anfragen
  add column nachtrag_preis_cent integer check (nachtrag_preis_cent between 0 and 1000000),
  add column letzter_nachtrag uuid,
  add column nachtrag_vereinszahlung_am timestamptz;

-- Zusätzlich zum Ereignisversand reagiert die Vorstandsmail direkt auf Statusänderungen.
create or replace trigger benachrichtigung_vorstand_vorlage_trigger
after update of prozess_status on public.ausruestungs_anfragen for each row
when (old.letzter_nachtrag is not distinct from new.letzter_nachtrag)
execute function public.benachrichtigung_vorstand_vorlage_trigger();

create or replace function public.obmann_anfrage_prozess(p_passwort text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_verein uuid := public.obmann_verein(p_passwort); v_result jsonb;
begin
  select public.ausruestung_prozess_jsonb(a.id, 'obmann') || jsonb_build_object(
    'preis_richtwert_cent',a.preis_richtwert_cent,'preis_schiri_cent',a.preis_schiri_cent,
    'nachtrag',jsonb_build_object('revision',a.xmin::text,'preis_cent',a.nachtrag_preis_cent,
      'freigabe_belegt',a.freigabe_status='freigegeben',
      'zustaende',(select jsonb_agg(jsonb_build_object('schritt',k.ziel,'titel',public.ausruestung_schritt_titel(k.ziel))
                   order by array_position(array['eingereicht','geprueft','vorgelegt','freigegeben','bestellt','gekauft','eingegangen',
                         'beleg_hochgeladen','uebergeben','beleg_geprueft','zahlung_beauftragt','zahlung_angewiesen','geld_erhalten',
                         'abgeschlossen','abgelehnt','zurueckgezogen'],k.ziel))
                    from (select distinct u.nach ziel from public.ausruestung_uebergaenge() u
                          where u.weg in ('beide',coalesce(a.beschaffungsweg,'weg2_schiri_besorgt'))
                          union select a.prozess_status) k)))
  into v_result from public.ausruestungs_anfragen a
  join public.schiedsrichter s on s.id=a.schiedsrichter_id
  where a.id=p_id and a.typ='ausruestung' and s.verein_id=v_verein;
  if v_result is null then raise exception 'Vorgang nicht gefunden.'; end if;
  return v_result;
end $$;

-- Stille Nachträge buchen gezielt selbst. Reguläre Aktionen bleiben beim bisherigen Trigger.
create or replace function schiri_saison_intern.bestellbuchung() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v uuid; y integer; cent integer:=coalesce(new.nachtrag_preis_cent,new.vorlage_preis_cent,0);
begin
  if new.letzter_nachtrag is distinct from old.letzter_nachtrag
     or new.prozess_status is not distinct from old.prozess_status or new.typ is distinct from 'ausruestung'
     or new.prozess_status not in ('bestellt','beleg_geprueft') or new.freigabe_status is distinct from 'freigegeben'
     or (new.prozess_status='beleg_geprueft' and coalesce(new.keine_zahlung_faellig,false)) or cent<=0 then return new; end if;
  select s.verein_id into v from public.schiedsrichter s join schiri_saison_intern.startbudget k on k.verein_id=s.verein_id
    where s.id=new.schiedsrichter_id and s.aktiv and not coalesce(s.ist_test,false) and new.freigabe_am>=k.aktiviert_am;
  if not found then return new; end if;
  y:=schiri_saison_intern.saison(v,(now() at time zone 'Europe/Berlin')::date);
  if exists(select from schiri_saison_intern.personenbeginn where person_id=new.schiedsrichter_id and jahr>y) then return new; end if;
  perform schiri_saison_intern.abbuchen(new.schiedsrichter_id,y,cent,gen_random_uuid(),
    'bestellung','Ausrüstung · '||coalesce(new.kategorie,'Bestellung'),new.id);
  return new;
end $$;

create function schiri_saison_intern.bestellpreis_nachtragen(p_anfrage uuid,p_preis integer,p_abschluss text,p_verein uuid)
returns void language plpgsql set search_path = '' as $$
declare a public.ausruestungs_anfragen%rowtype; b schiri_saison_intern.buchung%rowtype;
  y integer:=schiri_saison_intern.saison(p_verein,(now() at time zone 'Europe/Berlin')::date);
  v_cent integer; v_rest integer; v_anteil integer; t record;
begin
  select * into strict a from public.ausruestungs_anfragen where id=p_anfrage;
  perform 1 from public.schiedsrichter where id=a.schiedsrichter_id for update;
  select * into b from schiri_saison_intern.buchung where anfrage_id=p_anfrage;
  if not found then
    v_cent:=coalesce(p_preis,a.nachtrag_preis_cent,a.vorlage_preis_cent,0);
    if v_cent>0 and a.freigabe_status='freigegeben' and coalesce(p_abschluss,'verein')='verein'
       and (p_abschluss='verein' or (not a.keine_zahlung_faellig and a.prozess_status in ('bestellt','eingegangen',
           'uebergeben','beleg_geprueft','zahlung_beauftragt','zahlung_angewiesen','geld_erhalten')))
       and exists(select from schiri_saison_intern.startbudget k join public.schiedsrichter s on s.verein_id=k.verein_id
         left join schiri_saison_intern.personenbeginn e on e.person_id=s.id
         where k.verein_id=p_verein and s.id=a.schiedsrichter_id and s.aktiv and not coalesce(s.ist_test,false)
           and a.freigabe_am>=k.aktiviert_am and coalesce(e.jahr,k.jahr)<=y) then
      perform schiri_saison_intern.abbuchen(a.schiedsrichter_id,y,v_cent,gen_random_uuid(),'bestellung',
        'Ausrüstung · '||coalesce(a.kategorie,'Bestellung'),p_anfrage);
    end if;
    return;
  end if;
  -- Bei geändertem Kostenträger oder Preis 0 ist eine nachvollziehbare Gegenbuchung nötig.
  if exists(select from schiri_saison_intern.buchung where storno_von=b.id) then return; end if;
  if p_abschluss in ('selbst','kein_kauf') or p_preis=0 then
    if b.status='pruefen' then
      delete from schiri_saison_intern.buchung where id=b.id;
    else
      insert into schiri_saison_intern.buchung(id,person_id,saison,betrag,quelle,storno_von,notiz,status)
        values(gen_random_uuid(),b.person_id,y,-b.betrag,'korrektur',b.id,'Stiller Ausrüstungsnachtrag','gebucht') returning id into b.storno_von;
      insert into schiri_saison_intern.anteil select b.storno_von,jahr,-cent from schiri_saison_intern.anteil where buchung_id=b.id;
    end if;
    return;
  end if;
  if p_preis is null or p_preis=b.betrag then return; end if;
  if b.status='pruefen' then
    update schiri_saison_intern.buchung set betrag=p_preis where id=b.id;
    return;
  end if;
  v_rest:=abs(p_preis-b.betrag);
  if p_preis<b.betrag then
    for t in select jahr,cent from schiri_saison_intern.anteil where buchung_id=b.id order by jahr desc loop
      exit when v_rest=0;
      v_anteil:=least(v_rest,t.cent);
      if v_anteil=t.cent then
        delete from schiri_saison_intern.anteil where buchung_id=b.id and jahr=t.jahr;
      else
        update schiri_saison_intern.anteil set cent=cent-v_anteil where buchung_id=b.id and jahr=t.jahr;
      end if;
      v_rest:=v_rest-v_anteil;
    end loop;
  else
    if b.saison<>y then raise exception 'Die Buchung stammt aus einer früheren Saison. Bitte das Budget separat korrigieren.'; end if;
    for t in select jahr,cent from schiri_saison_intern.rest(b.person_id,y) where cent>0 order by jahr loop
      exit when v_rest=0;
      v_anteil:=least(v_rest,t.cent);
      insert into schiri_saison_intern.anteil values(b.id,t.jahr,v_anteil)
        on conflict (buchung_id,jahr) do update set cent=anteil.cent+excluded.cent;
      v_rest:=v_rest-v_anteil;
    end loop;
  end if;
  if v_rest<>0 then raise exception 'Budgetbuchung konnte nicht vollständig korrigiert werden. Bitte Budget separat prüfen.'; end if;
  update schiri_saison_intern.buchung set betrag=p_preis where id=b.id;
end $$;
revoke all on function schiri_saison_intern.bestellpreis_nachtragen(uuid,integer,text,uuid) from public,anon,authenticated;

create function public.obmann_anfrage_nachtragen(p_passwort text,p_id uuid,p_revision text,p_ziel text,p_grund text,
  p_preis_cent integer default null,p_abschluss text default null,p_externe_freigabe text default null,p_papierbeleg boolean default false,
  p_fokus text default null,p_datum date default null,p_freigabe_datum date default null,p_freigabe_cent integer default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_verein uuid:=public.obmann_verein(p_passwort); a public.ausruestungs_anfragen%rowtype;
  v_revision text; v_weg text; v_id uuid:=gen_random_uuid(); v_status text;
  v_grund text:=btrim(coalesce(p_grund,'')); v_name text:=nullif(btrim(coalesce(p_externe_freigabe,'')),'');
  v_wechsel boolean; v_war_offen boolean; v_war_zahlung_offen boolean; v_beleg boolean; v_neue_freigabe boolean;
  v_fokus_nr integer; v_ist_nr integer; v_zeit timestamptz:=now();
  v_bezahlt boolean; v_nur_notiz boolean;
begin
  select t.* into a from public.ausruestungs_anfragen t
    join public.schiedsrichter s on s.id=t.schiedsrichter_id
    where t.id=p_id and t.typ='ausruestung' and s.verein_id=v_verein for update of t;
  if not found then raise exception 'Vorgang nicht gefunden.'; end if;
  select t.xmin::text into v_revision from public.ausruestungs_anfragen t where t.id=p_id;
  if p_revision is distinct from v_revision then raise exception 'Der Vorgang hat sich geändert. Bitte schließen und neu öffnen.'; end if;
  v_weg:=coalesce(a.beschaffungsweg,'weg2_schiri_besorgt');
  v_wechsel:=p_ziel is distinct from a.prozess_status;
  v_bezahlt:=a.erstattet or a.zahlung_angewiesen_am is not null or a.geld_erhalten_am is not null
    or a.nachtrag_vereinszahlung_am is not null;
  if p_ziel is null or (v_wechsel and not exists(select from public.ausruestung_uebergaenge() u
      where u.nach=p_ziel and u.weg in ('beide',v_weg))) then raise exception 'Dieser Status passt nicht zum Bestellweg.'; end if;
  if length(v_grund) not between 1 and 240 or length(coalesce(v_name,''))>100
     or (p_preis_cent is not null and p_preis_cent not between 0 and 1000000)
     or (p_freigabe_cent is not null and p_freigabe_cent not between 0 and 1000000) then
    raise exception 'Bitte einen gültigen Betrag und einen kurzen Grund eingeben.';
  end if;
  if p_fokus is not null then
    select nr into v_fokus_nr from public.ausruestung_schritt_katalog(v_weg) where schluessel=p_fokus;
    select nr into v_ist_nr from public.ausruestung_schritt_katalog(v_weg)
      where schluessel=case when a.prozess_status='freigegeben' then 'entscheidung' else a.prozess_status end;
    if v_fokus_nr is null or (v_wechsel and (v_ist_nr is null or v_fokus_nr<=v_ist_nr
      or p_ziel<>case when p_fokus='entscheidung' then 'freigegeben' else p_fokus end
      or (a.keine_zahlung_faellig and p_fokus in ('zahlung_beauftragt','zahlung_angewiesen','geld_erhalten')))) then
      raise exception 'Dieser Schritt kann nicht nachgetragen werden.';
    end if;
  end if;
  if p_datum is not null then
    if not v_wechsel or not isfinite(p_datum) or p_datum>(now() at time zone 'Europe/Berlin')::date then
      raise exception 'Das Datum ist nur für einen neuen Nachtrag möglich und darf nicht in der Zukunft liegen.';
    end if;
    v_zeit:=case when p_datum=(now() at time zone 'Europe/Berlin')::date then now()
                 else p_datum::timestamp at time zone 'Europe/Berlin' end;
  end if;
  if v_wechsel and v_bezahlt and (p_ziel not in ('geld_erhalten','abgeschlossen')
      or (p_abschluss is not null and p_abschluss<>'verein')) then
    raise exception 'Eine bereits dokumentierte Zahlung kann nicht zurückgesetzt oder erneut ausgelöst werden.';
  end if;
  if v_wechsel and p_ziel in ('zahlung_angewiesen','geld_erhalten') and p_preis_cent is null
      and a.nachtrag_preis_cent is null then
    raise exception 'Bitte den tatsächlich gezahlten Betrag angeben.';
  end if;
  if (v_wechsel and p_ziel='abgeschlossen' and coalesce(p_abschluss,'') not in ('verein','selbst','kein_kauf'))
     or (p_abschluss is not null and not (v_wechsel and p_ziel='abgeschlossen'))
     or (p_abschluss in ('verein','selbst') and p_preis_cent is null) then
    raise exception 'Bitte Abschlussart und tatsächlichen Preis angeben.';
  end if;
  v_nur_notiz:=not v_wechsel and (p_preis_cent is null or p_preis_cent is not distinct from a.nachtrag_preis_cent);
  if v_nur_notiz and p_fokus is null then return; end if;
  if v_wechsel and p_ziel='vorgelegt' and (a.vorlage_preis_cent is null or a.vorlage_link_id is null) then
    raise exception 'Es gibt noch keine echte Vorlage. Bitte dafür den normalen Weg verwenden.';
  end if;
  v_neue_freigabe:=v_wechsel and a.freigabe_status<>'freigegeben' and
    (p_ziel in ('freigegeben','bestellt','gekauft','eingegangen','uebergeben','beleg_hochgeladen',
      'beleg_geprueft','zahlung_beauftragt','zahlung_angewiesen','geld_erhalten') or (p_ziel='abgeschlossen' and p_abschluss='verein'));
  if v_neue_freigabe and (v_name is null or coalesce(a.vorlage_preis_cent,p_freigabe_cent,
      case when p_fokus is null then coalesce(a.preis_final_cent,p_preis_cent) end) is null) then
    raise exception 'Bitte bereits erteilte Freigabe mit Name und Betrag dokumentieren.';
  end if;
  if v_neue_freigabe and p_ziel<>'freigegeben' and (p_freigabe_datum is null or not isfinite(p_freigabe_datum)
      or p_freigabe_datum>(v_zeit at time zone 'Europe/Berlin')::date) then
    raise exception 'Bitte auch das Datum der vorliegenden Freigabe angeben.';
  end if;
  v_beleg:=coalesce(p_papierbeleg,false) and v_wechsel and p_ziel in ('beleg_hochgeladen','beleg_geprueft') and a.beleg_art is null;
  if v_wechsel and p_ziel in ('beleg_hochgeladen','beleg_geprueft') and a.beleg_art is null and not v_beleg then
    raise exception 'Bitte vorhandenen Beleg erfassen oder den Papierbeleg bestätigen.';
  end if;
  if v_wechsel and p_ziel='zahlung_beauftragt' and not v_neue_freigabe and (a.freigabe_status<>'freigegeben' or a.vorlage_preis_cent is null) then
    raise exception 'Für einen echten Zahlungsauftrag muss die Freigabe vorliegen.';
  end if;
  if v_wechsel and p_ziel='zahlung_beauftragt' and (a.erstattet or a.geld_erhalten_am is not null) then
    raise exception 'Eine bereits erhaltene Zahlung darf nicht erneut beauftragt werden.';
  end if;
  if a.buendel_id is not null then
    perform 1 from public.benachrichtigung_buendel_pruefungen q where q.buendel_id=a.buendel_id for update;
  end if;
  v_war_offen:=a.prozess_status in ('eingereicht','geprueft','vorgelegt');
  v_war_zahlung_offen:=v_weg='weg2_schiri_besorgt' and a.freigabe_status='freigegeben' and not a.keine_zahlung_faellig
    and a.prozess_status not in ('zahlung_angewiesen','geld_erhalten','abgeschlossen','zurueckgezogen','abgelehnt');
  v_status:=case when not v_wechsel then a.status when p_ziel in ('eingereicht','geprueft','vorgelegt') then 'offen'
    when p_ziel='abgelehnt' then 'abgelehnt' when p_ziel in ('zurueckgezogen','abgeschlossen') then 'erledigt' else 'angenommen' end;

  update public.ausruestungs_anfragen set prozess_status=p_ziel,status=v_status,
    nachtrag_preis_cent=coalesce(p_preis_cent,a.nachtrag_preis_cent),letzter_nachtrag=v_id,
    nachtrag_vereinszahlung_am=case when p_abschluss='verein'
      then coalesce(a.nachtrag_vereinszahlung_am,a.zahlung_angewiesen_am,a.geld_erhalten_am,v_zeit) else a.nachtrag_vereinszahlung_am end,
    freigabe_status=case when v_neue_freigabe then 'freigegeben' when v_wechsel and p_ziel='vorgelegt' then 'vorgelegt'
      when v_wechsel and p_ziel='abgelehnt' then 'abgelehnt'
      when v_wechsel and (p_ziel in ('eingereicht','geprueft') or (a.prozess_status='vorgelegt' and a.freigabe_status='vorgelegt'))
        then 'nicht_vorgelegt' else a.freigabe_status end,
    vorlage_preis_cent=case when v_neue_freigabe then coalesce(a.vorlage_preis_cent,p_freigabe_cent,a.preis_final_cent,p_preis_cent) else a.vorlage_preis_cent end,
    freigabe_name=case when v_neue_freigabe then v_name else a.freigabe_name end,
    freigabe_am=case when v_neue_freigabe and p_ziel='freigegeben' then v_zeit
      when v_neue_freigabe then p_freigabe_datum::timestamp at time zone 'Europe/Berlin' else a.freigabe_am end,
    abgeschlossen_am=case when v_wechsel and p_ziel='abgeschlossen' then v_zeit when v_wechsel then null else a.abgeschlossen_am end,
    entschieden_am=case when v_wechsel and p_ziel in ('abgelehnt','freigegeben') then v_zeit else a.entschieden_am end,
    geprueft_am=case when v_wechsel and p_ziel='geprueft' then coalesce(a.geprueft_am,v_zeit) else a.geprueft_am end,
    freigabe_notiz=case when v_wechsel and p_ziel='abgelehnt' then v_grund else a.freigabe_notiz end,
    gekauft_am=case when v_wechsel and p_ziel='gekauft' then coalesce(a.gekauft_am,v_zeit) else a.gekauft_am end,
    selbstkauf_bestaetigt=coalesce(a.selbstkauf_bestaetigt,false) or (v_wechsel and p_ziel='gekauft'),
    selbstkauf_bestaetigt_am=case when v_wechsel and p_ziel='gekauft' then coalesce(a.selbstkauf_bestaetigt_am,v_zeit) else a.selbstkauf_bestaetigt_am end,
    bestellt_am=case when v_wechsel and p_ziel='bestellt' then coalesce(a.bestellt_am,v_zeit) else a.bestellt_am end,
    wareneingang_am=case when v_wechsel and p_ziel='eingegangen' then coalesce(a.wareneingang_am,v_zeit) else a.wareneingang_am end,
    abgeholt_am=case when v_wechsel and (p_ziel='uebergeben' or (v_weg='weg1_obmann_besorgt' and p_abschluss in ('verein','selbst')))
      then coalesce(a.abgeholt_am,v_zeit) else a.abgeholt_am end,
    abholung_bestaetigt=coalesce(a.abholung_bestaetigt,false) or (v_wechsel and p_ziel='uebergeben') or coalesce(v_wechsel and v_weg='weg1_obmann_besorgt' and p_abschluss in ('verein','selbst'),false),
    keine_zahlung_faellig=case when p_abschluss in ('selbst','kein_kauf') then true when p_abschluss='verein' then false
      when v_wechsel and p_ziel in ('zahlung_beauftragt','zahlung_angewiesen','geld_erhalten') then false else a.keine_zahlung_faellig end,
    beleg_art=case when v_beleg then 'papier' else a.beleg_art end,
    beleg_version=a.beleg_version+case when v_beleg then 1 else 0 end,
    rechnung_hochgeladen_am=case when v_beleg and p_ziel='beleg_hochgeladen' then v_zeit else a.rechnung_hochgeladen_am end,
    beleg_geprueft_am=case when v_wechsel and p_ziel='beleg_geprueft' then coalesce(a.beleg_geprueft_am,v_zeit) else a.beleg_geprueft_am end,
    zahlung_beauftragt_am=case when v_wechsel and p_ziel='zahlung_beauftragt' then coalesce(a.zahlung_beauftragt_am,v_zeit) else a.zahlung_beauftragt_am end,
    zahlung_angewiesen_am=case when v_wechsel and p_ziel='zahlung_angewiesen' then coalesce(a.zahlung_angewiesen_am,v_zeit) else a.zahlung_angewiesen_am end,
    geld_erhalten_am=case when v_wechsel and p_ziel='geld_erhalten' then coalesce(a.geld_erhalten_am,v_zeit) else a.geld_erhalten_am end,
    erstattet=coalesce(a.erstattet,false) or (v_wechsel and p_ziel='geld_erhalten')
      or coalesce(v_wechsel and v_weg='weg2_schiri_besorgt' and p_abschluss='verein',false)
    where id=p_id;

  -- Ein abgeschlossener Kauf wird auch ohne die übersprungenen Zwischenaktionen
  -- in den Bestand übernommen. Vorhandene manuelle Bestandsstücke bleiben unberührt.
  if v_wechsel and (p_abschluss in ('verein','selbst') or p_ziel='geld_erhalten'
     or (v_weg='weg2_schiri_besorgt' and p_ziel in ('beleg_hochgeladen','beleg_geprueft','zahlung_beauftragt','zahlung_angewiesen'))) then
    insert into public.ausruestungsbestand(schiedsrichter_id,kategorie,bezeichnung,farbe,groesse,aermellaenge,
      anzahl,zustand,anmerkung,finanzierung,quell_anfrage_id)
    values(a.schiedsrichter_id,a.kategorie,case when a.kategorie='sonstiges' then left(coalesce(nullif(btrim(a.anmerkung),''),'Sonstiges'),80) end,
      a.farbe,a.groesse,a.aermellaenge,1,'einsatzbereit','Still nachgetragen',
      case when p_ziel='geld_erhalten' then 'verein' else coalesce(p_abschluss,'unbekannt') end,p_id)
    on conflict (quell_anfrage_id) do update set finanzierung=excluded.finanzierung,aktualisiert_am=now()
      where excluded.finanzierung<>'unbekannt';
  end if;
  if not v_nur_notiz then
    perform schiri_saison_intern.bestellpreis_nachtragen(p_id,p_preis_cent,p_abschluss,v_verein);
  end if;

  -- Ein bestehender Sammelversand darf nicht erstmals durch einen stillen
  -- Nachtrag entscheidungsreif werden. Bereits eingereihte Aufträge bleiben bestehen.
  if a.buendel_id is not null and v_wechsel then
    delete from public.benachrichtigung_buendel_pruefungen q where q.buendel_id=a.buendel_id and
      ((q.phase='entscheidung' and v_war_offen and not exists(select from public.ausruestungs_anfragen m
         where m.buendel_id=q.buendel_id and m.prozess_status in ('eingereicht','geprueft','vorgelegt')))
       or (q.phase='zahlung' and v_war_zahlung_offen and not exists(select from public.ausruestungs_anfragen m
         where m.buendel_id=q.buendel_id and coalesce(m.beschaffungsweg,'weg2_schiri_besorgt')='weg2_schiri_besorgt'
         and m.freigabe_status='freigegeben' and not m.keine_zahlung_faellig
         and m.prozess_status not in ('zahlung_angewiesen','geld_erhalten','abgeschlossen','zurueckgezogen','abgelehnt'))));
  end if;

  -- Nur ein Ereignis im Verlauf, keine Statusereignisse der anderen Rollen.
  insert into public.ausruestung_ereignisse(anfrage_id,verein_id,runde,schritt,akteur_rolle,notiz,betrag_cent,eingang,schluessel)
  values(p_id,v_verein,a.prozess_runde,'nachtrag','obmann',
    concat(case when v_wechsel then concat(public.ausruestung_schritt_titel(a.prozess_status),' → ',public.ausruestung_schritt_titel(p_ziel))
           else concat('Angabe zu ',public.ausruestung_schritt_titel(coalesce(p_fokus,p_ziel))) end,
      case when p_datum is not null then concat(' · Datum: ',to_char(p_datum,'DD.MM.YYYY')) end,
      case when v_neue_freigabe then concat(' · Freigabe dokumentiert: ',v_name) end,
      case when p_preis_cent is distinct from a.nachtrag_preis_cent and p_preis_cent is not null
           then concat(' · alter Betrag: ',coalesce(a.nachtrag_preis_cent,a.vorlage_preis_cent,a.preis_final_cent)::text,' Cent') end,
      case when p_abschluss is not null then ' · '||p_abschluss end,' · ',v_grund),p_preis_cent,false,p_id::text||':nachtrag:'||v_id::text);
end $$;
revoke all on function public.obmann_anfrage_nachtragen(text,uuid,text,text,text,integer,text,text,boolean,text,date,date,integer) from public,anon,authenticated;
grant execute on function public.obmann_anfrage_nachtragen(text,uuid,text,text,text,integer,text,text,boolean,text,date,date,integer) to anon,authenticated;
notify pgrst,'reload schema';
