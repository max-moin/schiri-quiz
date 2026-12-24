begin;
do $$
declare v uuid; fremd uuid; s uuid; fremder uuid; a uuid; fa uuid;
  geheim text:='rollback-push-'||gen_random_uuid(); n int;
begin
  insert into public.vereine(name) values('Rollback-Push-'||gen_random_uuid()) returning id into v;
  insert into public.vereine(name) values('Rollback-Push-Fremd-'||gen_random_uuid()) returning id into fremd;
  insert into public.obmann_zugang(id,passwort,verein_id)
    select coalesce(max(id),0)+1,geheim,v from public.obmann_zugang;
  insert into public.schiedsrichter(name,pin,verein_id) values('Rollback-Aktiv','test',v) returning id into s;
  insert into public.schiedsrichter(name,pin,verein_id) values('Rollback-Fremd','test',fremd) returning id into fremder;
  insert into public.push_abos(schiedsrichter_id,verein_id,endpunkt,p256dh,auth,geraet,gueltig_bis)
    values(s,v,'https://web.push.apple.com/rollback-'||gen_random_uuid(),'nur-synthetisch','nur-synthetisch','Testgerät',now()+interval '1 day') returning id into a;
  insert into public.push_abos(schiedsrichter_id,verein_id,endpunkt,p256dh,auth,geraet,gueltig_bis)
    values(fremder,fremd,'https://web.push.apple.com/rollback-'||gen_random_uuid(),'nur-synthetisch','nur-synthetisch','Fremdes Testgerät',now()+interval '1 day') returning id into fa;
  select count(*) into n from public.obmann_push_geraete(geheim);
  if n<>1 then raise exception 'Fremde Geräte sichtbar'; end if;
  begin
    perform * from public.obmann_push_test_abo(geheim,fa); raise exception 'Fremdes Gerät erlaubt';
  exception when others then if sqlerrm='Fremdes Gerät erlaubt' then raise; end if; end;
  begin
    perform * from public.obmann_push_test_abo(geheim,a); raise exception 'Test ohne Themenwahl erlaubt';
  exception when others then if sqlerrm='Test ohne Themenwahl erlaubt' then raise; end if; end;
  insert into public.schiri_push_praeferenzen(schiedsrichter_id,quiz_neu) values(s,true);
  select count(*) into n from public.obmann_push_test_abo(geheim,a);
  if n<>1 then raise exception 'Gezieltes Gerät nicht gefunden'; end if;
  begin
    perform * from public.obmann_push_test_abo(geheim,a); raise exception 'Rate Limit fehlt';
  exception when others then if sqlerrm='Rate Limit fehlt' then raise; end if; end;
  if has_function_privilege('anon','public.obmann_push_test_abo(text,uuid)','execute')
    or has_function_privilege('anon','public.obmann_push_geraete(text)','execute') then raise exception 'Private RPC öffentlich'; end if;
  if not has_function_privilege('service_role','public.obmann_push_test_abo(text,uuid)','execute') then raise exception 'Serverrecht fehlt'; end if;
end $$;
select 'Eigene Geräte, Geräte-Opt-in, Rate Limit und Rechte geprüft' as ergebnis;
rollback;
