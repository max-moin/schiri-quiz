-- Nur kurzlebige synthetische Daten; keine echten Wochen umschalten.
begin;
set local statement_timeout='8s';
do $$
declare
  verein_a uuid:=gen_random_uuid(); verein_b uuid:=gen_random_uuid();
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); f uuid:=gen_random_uuid();
  w uuid; zukunft uuid;
  pass_a text:='qa_wochenquiz_a_' || gen_random_uuid()::text;
  pass_b text:='qa_wochenquiz_b_' || gen_random_uuid()::text;
begin
  select id into strict w from public.runden where now()>=startet_am and now()<endet_am order by startet_am desc limit 1;
  select id into strict zukunft from public.runden where startet_am>now() order by startet_am limit 1;
  insert into public.vereine(id,name,kennung) values(verein_a,'Rollback-Quizfreigabe A',pass_a),(verein_b,'Rollback-Quizfreigabe B',pass_b);
  insert into public.obmann_zugang(id,passwort,verein_id) values(-190114,pass_a,verein_a),(-190115,pass_b,verein_b);
  insert into public.schiedsrichter(id,name,pin,ist_test,aktiv,verein_id)
    values(a,'Rollback A','3817',false,true,verein_a),(b,'Rollback B','9123',false,true,verein_b);
  insert into public.fragen(id,frage_text,medium,antworttyp,typ,aktiv,option_a,option_b,option_c,richtige_option)
    values(f,'Rollback-Frage','text','multiple_choice','multiple_choice',true,'A','B','C','a');
  insert into public.runden_fragen(verein_id,runde_id,frage_id,position) values(verein_a,w,f,1),(verein_b,w,f,1);
  perform set_config('sr_qa.sicht_a',pass_a,true);
  perform set_config('sr_qa.sicht_b',pass_b,true);
  perform set_config('sr_qa.woche',w::text,true);
  perform set_config('sr_qa.zukunft',zukunft::text,true);
  perform set_config('sr_qa.a',a::text,true);
  perform set_config('sr_qa.b',b::text,true);
  perform set_config('sr_qa.frage',f::text,true);
end $$;
set local role anon;
do $$
declare
  pa text:=current_setting('sr_qa.sicht_a'); pb text:=current_setting('sr_qa.sicht_b');
  w uuid:=current_setting('sr_qa.woche')::uuid; z uuid:=current_setting('sr_qa.zukunft')::uuid;
  a uuid:=current_setting('sr_qa.a')::uuid; b uuid:=current_setting('sr_qa.b')::uuid;
  f uuid:=current_setting('sr_qa.frage')::uuid;
begin
  if has_table_privilege('public.wochenquiz_zuordnungen_freigegeben','select') then
    raise exception 'Direkter Zugriff auf interne Zuordnungen'; end if;
  begin
    perform public.obmann_wochenquiz_freigabe_setzen('absichtlich_falsch',w,false);
    raise exception 'Unberechtigte Freigabe wurde zugelassen';
  exception when others then
    if sqlerrm='Unberechtigte Freigabe wurde zugelassen' then raise; end if;
  end;
  begin
    perform public.obmann_wochenquiz_freigabe_setzen(pa,gen_random_uuid(),false);
    raise exception 'Unbekannte Woche wurde angelegt';
  exception when invalid_parameter_value then null;
  end;
  if (select sichtbar from public.obmann_wochenquiz_freigaben(pa,array[w,z]) where runde_id=w) is distinct from true
     or (select sichtbar from public.obmann_wochenquiz_freigaben(pa,array[w,z]) where runde_id=z) is distinct from false then
    raise exception 'Falscher Anfangsstand'; end if;
  if not exists(select 1 from public.wochen_fragen_v3(a,'3817') where id=f) then
    raise exception 'Laufende Woche verschwand beim Rollout'; end if;
  if not (select korrekt from public.antwort_abgeben(a,f,'a','3817')) then
    raise exception 'Offene Woche war nicht beantwortbar'; end if;
  perform public.obmann_wochenquiz_freigabe_setzen(pa,w,false);
  if (select sichtbar from public.obmann_wochenquiz_freigaben(pb,array[w])) is distinct from true
     or not exists(select 1 from public.wochen_fragen_v3(b,'9123') where id=f) then
    raise exception 'Der Schalter hat einen anderen Verein geändert'; end if;
  if exists(select 1 from public.wochen_fragen(a,'3817') where id=f)
     or exists(select 1 from public.wochen_fragen_v2(a,'3817') where id=f)
     or exists(select 1 from public.wochen_fragen_v3(a,'3817') where id=f)
     or exists(select 1 from public.meine_antworten_v2(a,'3817')) then
    raise exception 'Ausgeblendete Woche lieferte Karten oder Antworten'; end if;
  begin
    perform public.antwort_abgeben(a,f,'b','3817');
    raise exception 'Alte Karte konnte Antwort schreiben';
  exception when raise_exception then
    if sqlerrm<>'Frage nicht gefunden oder aktuell nicht aktiv' then raise; end if;
  end;
  begin
    perform public.quiz_hinweisjoker(a,'3817',f,'denkanstoss','{}');
    raise exception 'Alte Karte konnte Joker verwenden';
  exception when raise_exception then
    if sqlerrm<>'Nicht im aktuellen Wochenquiz' then raise; end if;
  end;
  perform public.obmann_wochenquiz_freigabe_setzen(pa,w,true);
  if not exists(select 1 from public.wochen_fragen_v3(a,'3817') where id=f)
     or not exists(select 1 from public.meine_antworten_v2(a,'3817')) then
    raise exception 'Freigabe stellte Karte und Antwort nicht wieder her'; end if;
end $$;
reset role;
do $$
declare a uuid:=current_setting('sr_qa.a')::uuid; f uuid:=current_setting('sr_qa.frage')::uuid;
begin
  if (select count(*) from public.runden_fragen where frage_id=f)<>2 then
    raise exception 'Zuordnung wurde verändert'; end if;
  if not exists(select 1 from public.antworten where schiedsrichter_id=a and frage_id=f and korrekt) then
    raise exception 'Vorher gespeicherte Antwort fehlt'; end if;
end $$;
rollback;
