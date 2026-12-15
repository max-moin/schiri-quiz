-- Nach schema.sql und der Migration in derselben isolierten Testdatenbank ausführen.
do $$
declare v constant uuid:='00000000-0000-0000-0000-000000000001';
  aktiv constant uuid:='00000000-0000-0000-0001-000000000001';
  anwaerter constant uuid:='00000000-0000-0000-0001-000000000002';
  fremd constant uuid:='00000000-0000-0000-0001-000000000003';
  y integer:=public.obmann_aktive_saison('test-obmann'); op uuid:=gen_random_uuid(); b uuid; anfrage uuid;
begin
  assert not has_schema_privilege('anon','schiri_saison_intern','USAGE');
  assert not (public.mein_ausruestungsbudget(aktiv,'1111')->>'aktiviert')::boolean;
  perform public.obmann_saisonbudget_starten('test-obmann',y,array[anwaerter]);
  assert (public.mein_ausruestungsbudget(aktiv,'1111')->>'rest_cent')::integer=10000;
  assert (public.mein_ausruestungsbudget(anwaerter,'2222')->>'nutzbar_ab')::integer=y+1;
  assert public.mein_ausruestungsbudget(anwaerter,'2222')->>'rest_cent' is null;
  assert public.mein_ausruestungsbudget(fremd,'3333') is null;
  begin
    perform public.mein_ausruestungsbudget(aktiv,'2222'); raise exception 'Test: PIN hätte abgelehnt werden müssen';
  exception when others then if sqlerrm<>'Kein Zugang' then raise; end if; end;
  begin
    perform public.obmann_budget_abbuchen('test-anderer',aktiv,y,1,'Kein Zugriff',op); raise exception 'Test: Zugriff über Vereinsgrenze';
  exception when others then if sqlerrm<>'Person oder Saison ist nicht verfügbar.' then raise; end if; end;
  perform public.obmann_budget_abbuchen('test-obmann',aktiv,y,4500,'Trikot und Versand',op);
  perform public.obmann_budget_abbuchen('test-obmann',aktiv,y,4500,'Trikot und Versand',op);
  assert (public.mein_ausruestungsbudget(aktiv,'1111')->>'rest_cent')::integer=5500;
  perform public.obmann_budget_korrigieren('test-obmann',aktiv,op,'Beleg korrigiert');
  assert (public.mein_ausruestungsbudget(aktiv,'1111')->>'rest_cent')::integer=10000;
  insert into public.ausruestungs_anfragen(schiedsrichter_id,prozess_status,vorlage_preis_cent,freigabe_am,freigabe_status)
    values(aktiv,'freigegeben',3500,now(),'freigegeben') returning id into anfrage;
  update public.ausruestungs_anfragen set prozess_status='bestellt' where id=anfrage;
  update public.ausruestungs_anfragen set prozess_status='beleg_geprueft' where id=anfrage;
  assert (public.mein_ausruestungsbudget(aktiv,'1111')->>'rest_cent')::integer=6500;
  assert (select count(*)=1 from schiri_saison_intern.buchung where anfrage_id=anfrage);
  insert into public.ausruestungs_anfragen(schiedsrichter_id,prozess_status,vorlage_preis_cent,freigabe_am,freigabe_status)
    values(aktiv,'freigegeben',10000,now(),'freigegeben') returning id into anfrage;
  update public.ausruestungs_anfragen set prozess_status='bestellt' where id=anfrage;
  assert (select status='pruefen' from schiri_saison_intern.buchung where anfrage_id=anfrage);
  assert (public.mein_ausruestungsbudget(aktiv,'1111')->>'rest_cent')::integer=6500;

  -- The four original allowances leave 20 + 40 + 5 + 0 EUR.
  -- Fill precisely those historical tranches, without changing today's clock.
  insert into public.schiedsrichter(verein_id,name,pin) values(v,'Abgelaufene Saisons','4444') returning id into b;
  update schiri_saison_intern.startbudget set jahr=2020 where verein_id=v;
  update schiri_saison_intern.personenbeginn set jahr=2020 where person_id=b;
  for i in 0..3 loop
    op:=gen_random_uuid();
    insert into schiri_saison_intern.buchung values(op,b,2020+i, (array[8000,6000,9500,10000])[i+1],'manuell',null,null,'Beispiel','gebucht',now());
    insert into schiri_saison_intern.anteil values(op,2020+i,(array[8000,6000,9500,10000])[i+1]);
  end loop;
  assert (select sum(cent)=16500 from schiri_saison_intern.rest(b,2024));
  assert (select sum(cent)=24500 from schiri_saison_intern.rest(b,2025));
  perform schiri_saison_intern.abbuchen(b,2024,2500,gen_random_uuid(),'manuell','Älteste zuerst');
  assert (select cent=0 from schiri_saison_intern.rest(b,2024) where jahr=2020);
  assert (select cent=3500 from schiri_saison_intern.rest(b,2024) where jahr=2021);
  assert schiri_saison_intern.saison(v,'2028-07-01')=2028;
  insert into schiri_saison_intern.saisonstart values(v,'2028-07-12',2028);
  assert schiri_saison_intern.saison(v,'2028-07-11')=2027;
  assert schiri_saison_intern.saison(v,'2028-07-12')=2028;
end $$;
