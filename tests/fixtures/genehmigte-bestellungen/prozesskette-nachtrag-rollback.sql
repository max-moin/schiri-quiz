-- Nur gegen das isolierte Beschaffungs-Basisschema ausführen.
begin;
insert into public.vereine(id,oeffentliche_kennung) values
 ('00000000-0000-4000-8000-000000000001','TEST-A'),('00000000-0000-4000-8000-000000000002','TEST-B');
insert into public.schiedsrichter(id,verein_id,name) values
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001','Testperson');

do $$
declare v uuid:='00000000-0000-4000-8000-000000000001'; p uuid:='00000000-0000-4000-8000-000000000011';
  a uuid; b uuid; r text; j jsonb; heute date:=(now() at time zone 'Europe/Berlin')::date;
begin
  insert into public.ausruestungs_anfragen(schiedsrichter_id,kategorie,beschaffungsweg,preis_final_cent)
    values(p,'hose','weg2_schiri_besorgt',3500) returning id,xmin::text into a,r;
  begin
    perform public.obmann_anfrage_nachtragen('verein-b',a,r,'abgeschlossen','Nicht im eigenen Verein',2100,'verein','Vorstand',
      p_fokus=>'abgeschlossen',p_datum=>heute,p_freigabe_datum=>heute-2,p_freigabe_cent=>3500);
    raise exception 'Fremder Verein zugelassen';
  exception when raise_exception then if sqlerrm<>'Vorgang nicht gefunden.' then raise; end if;
  end;
  begin
    perform public.obmann_anfrage_nachtragen('verein-a',a,r,'abgeschlossen','Unbelegte Freigabe',2100,'verein',
      p_fokus=>'abgeschlossen',p_datum=>heute);
    raise exception 'Vereinszahlung ohne Freigabe zugelassen';
  exception when raise_exception then if sqlerrm not like 'Bitte bereits erteilte%' then raise; end if;
  end;
  perform public.obmann_anfrage_nachtragen('verein-a',a,r,'abgeschlossen','Hose geliefert, überwiesen und erhalten',2100,'verein','Vorstand',
      p_fokus=>'abgeschlossen',p_datum=>heute-1,p_freigabe_datum=>heute-3,p_freigabe_cent=>3500);
  assert exists(select from public.ausruestungs_anfragen where id=a and prozess_status='abgeschlossen'
    and nachtrag_preis_cent=2100 and vorlage_preis_cent=3500 and gekauft_am is null and zahlung_beauftragt_am is null
    and (abgeschlossen_am at time zone 'Europe/Berlin')::date=heute-1
    and (freigabe_am at time zone 'Europe/Berlin')::date=heute-3);
  assert (select count(*)=1 from public.ausruestungsbestand where quell_anfrage_id=a);
  j:=public.obmann_anfrage_prozess('verein-a',a);
  r:=j->'nachtrag'->>'revision';
  perform public.obmann_anfrage_nachtragen('verein-a',a,r,'abgeschlossen','Kaufangabe korrigiert',2050,p_fokus=>'gekauft');
  perform public.obmann_anfrage_nachtragen('verein-a',a,r,'abgeschlossen','Beleg liegt im Vereinsordner',p_fokus=>'beleg_hochgeladen');
  assert (select count(*)=3 from public.ausruestung_ereignisse where anfrage_id=a and schritt='nachtrag' and not eingang);
  assert (select count(*)=1 from public.ausruestungsbestand where quell_anfrage_id=a);
  assert exists(select from public.ausruestungs_anfragen where id=a and prozess_status='abgeschlossen'
    and nachtrag_preis_cent=2050 and vorlage_preis_cent=3500);
  begin
    perform public.obmann_anfrage_nachtragen('verein-a',a,r,'zahlung_beauftragt','Doppelte Zahlung',2100,p_fokus=>'zahlung_beauftragt');
    raise exception 'Rücksprung zugelassen';
  exception when raise_exception then if sqlerrm not like 'Dieser Schritt%' then raise; end if;
  end;
  insert into public.ausruestungs_anfragen(schiedsrichter_id,kategorie,beschaffungsweg,prozess_status,freigabe_status,
      freigabe_am,freigabe_name,vorlage_preis_cent)
    values(p,'trikot','weg2_schiri_besorgt','freigegeben','freigegeben',now()-interval '5 days','Vorstand',3500)
    returning id,xmin::text into b,r;
  perform public.obmann_anfrage_nachtragen('verein-a',b,r,'geld_erhalten','Geldeingang nachgewiesen',3200,
      p_fokus=>'geld_erhalten',p_datum=>heute-2);
  assert exists(select from public.ausruestungs_anfragen where id=b and prozess_status='geld_erhalten'
    and (geld_erhalten_am at time zone 'Europe/Berlin')::date=heute-2 and zahlung_beauftragt_am is null and erstattet);
  assert (public.obmann_beschaffungsfinanzen('verein-a')->>'bezahlt_cent')::int=5250;
  assert not exists(select from public.test_mail);
  assert not exists(select from public.benachrichtigungs_auftraege);
  assert not exists(select from schiri_saison_intern.buchung);
  assert not exists(select from schiri_saison_intern.startbudget);
end $$;
rollback;
