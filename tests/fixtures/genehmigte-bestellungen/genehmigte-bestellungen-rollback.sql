-- Isolierter Test mit zwei fiktiven Vereinen nach den drei Beschaffungsmigrationen.
begin;
insert into public.vereine(id,oeffentliche_kennung) values
 ('00000000-0000-4000-8000-000000000001','TEST-A'),('00000000-0000-4000-8000-000000000002','TEST-B');
insert into public.schiedsrichter(id,verein_id,name,ist_test) values
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001','Fiktiver Anwärter',false),
 ('00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000002','Anderer Verein',false);

do $$
declare flags uuid; jerseys uuid; repeat_id uuid; ord uuid; j jsonb; k jsonb;
  a uuid:='00000000-0000-4000-8000-000000000031'; b uuid:='00000000-0000-4000-8000-000000000032';
  person uuid:='00000000-0000-4000-8000-000000000011'; fremd uuid:='00000000-0000-4000-8000-000000000022';
  heute date:=(now() at time zone 'Europe/Berlin')::date;
begin
  -- Keine Freigabe-Links, kein Mitgliedschaftsantrag nötig.
  flags:=public.obmann_genehmigte_bestellung_erfassen('verein-a',a,'Manuelle Assistenzfahnen',2,2450,300,
    'assistenz','Vorstandssitzung, Bedarf bestätigt','Vorstand',heute-3,
    p_bestellt_am=>heute-2,p_bezahlt_am=>heute-2,p_bezahlt_cent=>4900,p_beleg=>'Rechnung A');
  repeat_id:=public.obmann_genehmigte_bestellung_erfassen('verein-a',a,'Manuelle Assistenzfahnen',2,2450,300,
    'assistenz','Vorstandssitzung, Bedarf bestätigt','Vorstand',heute-3,
    p_bestellt_am=>heute-2,p_bezahlt_am=>heute-2,p_bezahlt_cent=>4900,p_beleg=>'Rechnung A');
  assert repeat_id=flags and (select count(*)=1 from schiri_beschaffung_intern.verlauf where vorgang_id=flags);
  jerseys:=public.obmann_genehmigte_bestellung_erfassen('verein-a',b,'Anwärtertrikot, kurz',2,3500,0,
    'sonder','Erstausstattung laut Vorstand','Vorstand',heute-3,p_empfaenger=>person);
  j:=public.obmann_vereinsbedarf('verein-a');
  assert exists(select from jsonb_array_elements(j) x where x->>'id'=flags::text and x->>'stand'='freigegeben'
    and x->>'bezahlt_cent'='4900' and x->>'vorgeschlagen_cent'='5200' and x->>'verfuegbar'='0');
  assert exists(select from jsonb_array_elements(j) x where x->>'id'=jerseys::text and x->>'empfaenger_id'=person::text
    and x->>'beschlossen_von'='Vorstand' and (x->>'bestellt_am') is null and (x->>'bezahlt_cent') is null);
  j:=public.obmann_beschaffungsfinanzen('verein-a');
  assert (j->>'bezahlt_cent')::int=4900 and (j->>'offen_cent')::int=7000 and (j->>'pruefung_cent')::int=0;
  assert public.obmann_vereinsbedarf('verein-b')='[]'::jsonb;
  begin
    perform public.obmann_vereinsbestellung_vermerken('verein-b',jerseys,heute-1);
    raise exception 'Vereinsgrenze nicht geprüft';
  exception when raise_exception then if sqlerrm not like 'Kein freigegebener%' then raise; end if;
  end;
  begin
    perform public.obmann_genehmigte_bestellung_erfassen('unbekannt',gen_random_uuid(),'Testartikel',1,1,0,
      'sonder','Testgrund','Vorstand',heute);
    raise exception 'Unbekannter Zugang akzeptiert';
  exception when raise_exception then if sqlerrm not like 'Kein Zugang%' then raise; end if;
  end;
  begin
    perform public.obmann_genehmigte_bestellung_erfassen('verein-a',gen_random_uuid(),'Trikot',1,2000,0,
      'sonder','Erstausstattung','Vorstand',heute,p_empfaenger=>fremd);
    raise exception 'Fremder Empfänger akzeptiert';
  exception when raise_exception then if sqlerrm not like 'Die ausgewählte Person%' then raise; end if;
  end;
  begin
    perform public.obmann_genehmigte_bestellung_erfassen('verein-a',gen_random_uuid(),'Trikot',1,2000,0,
      'budget','Erstausstattung','Vorstand',heute);
    raise exception 'Persönlicher Topf akzeptiert';
  exception when raise_exception then if sqlerrm not like 'Artikel, Menge%' then raise; end if;
  end;
  begin
    perform public.obmann_genehmigte_bestellung_erfassen('verein-a',gen_random_uuid(),'Trikot',1,2000,0,
      'sonder','Erstausstattung','',heute);
    raise exception 'Fehlender Beschluss akzeptiert';
  exception when raise_exception then if sqlerrm not like 'Bitte angeben%' then raise; end if;
  end;
  begin
    perform public.obmann_genehmigte_bestellung_erfassen('verein-a',gen_random_uuid(),'Trikot',1,2000,0,
      'sonder','Erstausstattung','Vorstand',heute,p_bezahlt_am=>heute,p_bezahlt_cent=>2100);
    raise exception 'Zahlung ohne Beleg akzeptiert';
  exception when raise_exception then if sqlerrm not like 'Eine tatsächliche Zahlung%' then raise; end if;
  end;
  begin
    perform public.obmann_genehmigte_bestellung_erfassen('verein-a',gen_random_uuid(),'Trikot',1,2000,0,
      'sonder','Erstausstattung','Vorstand',heute,p_bestellt_am=>heute,p_eingegangen_am=>heute-1);
    raise exception 'Widersprüchliche Daten akzeptiert';
  exception when raise_exception then if sqlerrm not like 'Datum prüfen%' then raise; end if;
  end;
  perform public.obmann_vereinsbestellung_vermerken('verein-a',jerseys,heute-2);
  perform public.obmann_vereinsbestellung_vermerken('verein-a',jerseys,heute-2);
  assert (select count(*)=1 from schiri_beschaffung_intern.verlauf where vorgang_id=jerseys and aktion='bestellt');
  perform public.obmann_vereinsbedarf_buchen('verein-a',jerseys,'eingang',gen_random_uuid(),heute-1);
  perform public.obmann_vereinsbedarf_buchen('verein-a',jerseys,'ausgabe',gen_random_uuid(),heute,null,null,person,2);
  perform public.obmann_vereinsbedarf_buchen('verein-a',jerseys,'bezahlt',gen_random_uuid(),heute,6700,'Rechnung B');
  j:=public.obmann_beschaffungsfinanzen('verein-a');
  assert (j->>'bezahlt_cent')::int=11600 and (j->>'offen_cent')::int=0;
  assert exists(select from jsonb_array_elements(public.obmann_vereinsbedarf('verein-a')) x
    where x->>'id'=jerseys::text and x->>'verfuegbar'='0' and x->>'bezahlt_cent'='6700');
  -- Unveränderter normaler Freigabeweg und Sichtbarkeit des Dauerzugangs.
  insert into public.freigabe_links(verein_id,token_abdruck,zugangsart,verantwortlicher_name)
    values('00000000-0000-4000-8000-000000000001','dauer-fiktiv','dauerhaft','Kassenperson');
  insert into public.freigabe_links(verein_id,token_abdruck,gueltig_bis)
    values('00000000-0000-4000-8000-000000000001','kurz-fiktiv',now()+interval '1 day');
  ord:=public.obmann_vereinsbedarf_anlegen('verein-a',gen_random_uuid(),'Normale Anfrage',1,1000,0,'verein','Neuer Bedarf');
  k:=public.freigabe_vereinsbedarf('dauer-fiktiv');
  assert exists(select from jsonb_array_elements(k) x where x->>'id'=ord::text and x->>'stand'='beantragt');
  assert exists(select from jsonb_array_elements(k) x where x->>'id'=jerseys::text and x->>'stand'='freigegeben'
    and x->>'empfaenger' is null and x->>'beleg' is null);
  assert public.freigabe_vereinsbedarf('kurz-fiktiv')='[]'::jsonb;
  perform public.freigabe_vereinsbedarf_entscheiden('dauer-fiktiv',ord,'freigegeben','verein',null);
  assert not exists(select from public.test_mail);
  assert not exists(select from public.benachrichtigungs_auftraege);
  assert not exists(select from schiri_saison_intern.buchung);
  assert not exists(select from schiri_saison_intern.startbudget);
end $$;

set local role anon;
do $$
begin
  assert public.obmann_vereinsbedarf('verein-a') @> '[{"artikel":"Manuelle Assistenzfahnen","bezahlt_cent":4900}]';
  assert not has_schema_privilege('schiri_beschaffung_intern','USAGE');
end $$;
rollback;
