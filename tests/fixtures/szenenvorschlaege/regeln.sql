-- Nach schema.sql, v123, v125 und der Szenenvorschlagsmigration ausführen.
do $$
declare
  a constant uuid:='00000000-0000-0000-0001-000000000001';
  b constant uuid:='00000000-0000-0000-0001-000000000002';
  f constant uuid:='00000000-0000-0000-0002-000000000001';
  frage constant jsonb:='{"frage_text":"Wie setzt du das Spiel fort?","medium":"text","antworttyp":"multiple_choice","loesung":{"optionen":["A","B"],"richtig":"A"}}';
  q uuid; sz uuid;
begin
  assert not has_table_privilege('anon','public.fragenvorschlaege','select');
  q:=public.schiri_fragenvorschlag_speichern(a,'1111',frage,repeat('a',40),repeat('b',20),null,true);
  sz:=public.schiri_szenenvorschlag_speichern(a,'1111',' Betis  – Como ','Rote Karte?','https://video.test/clip?t=8');
  assert (select count(*)=1 from public.obmann_fragenvorschlaege_liste_v2('test-obmann-a',false));
  assert (select count(*)=2 from public.schiri_fragenvorschlaege_liste(a,'1111'));
  assert not exists(select from public.schiri_fragenvorschlag_details(b,'2222',sz));
  begin
    perform public.schiri_szenenvorschlag_speichern(b,'2222','Betis – Como','Rote Karte?','https://video.test',p_vorschlag_id=>sz);
    raise exception 'Testfehler';
  exception when others then if sqlerrm<>'Szenenvorschlag nicht gefunden.' then raise; end if; end;
  begin
    perform public.schiri_szenenvorschlag_speichern(a,'2222','Betis – Como','Rote Karte?','https://video.test');
    raise exception 'Testfehler';
  exception when others then if sqlerrm<>'Kein Zugang' then raise; end if; end;
  begin
    perform public.schiri_fragenvorschlag_speichern(a,'1111',frage,repeat('a',40),repeat('b',20),sz,true);
    raise exception 'Testfehler';
  exception when others then if sqlerrm<>'Die Art eines bestehenden Vorschlags kann nicht gewechselt werden.' then raise; end if; end;
  perform public.schiri_szenenvorschlag_speichern(a,'1111',' Betis   – Como ','Rote Karte?','https://video.test',
    p_ausschnitt=>'01:42–02:10',p_vorschlag_id=>sz,p_einreichen=>true);
  assert (select count(*)=2 from public.obmann_fragenvorschlaege_liste_v2('test-obmann-a',false));
  assert (select ziel='wochenquiz' from public.obmann_fragenvorschlaege_liste_v2('test-obmann-a',false) where id=q);
  assert (select ziel='entscheiden' and kurztitel='Betis – Como: Rote Karte?' and eingereicht_am is not null
    from public.obmann_fragenvorschlaege_liste_v2('test-obmann-a',false) where id=sz);
  assert not exists(select from public.obmann_fragenvorschlaege_liste('test-obmann-a',false) where id=sz);
  assert not exists(select from public.obmann_fragenvorschlaege_liste_v2('test-obmann-b',false));
  begin
    perform public.obmann_fragenvorschlag_status_setzen('test-obmann-a',sz,'angenommen',p_uebernommene_frage_id=>f);
    raise exception 'Eine Szene darf nicht mit einer Wochenquizfrage verknüpft werden';
  exception when check_violation then null; end;
  perform public.obmann_fragenvorschlag_status_setzen('test-obmann-a',sz,'aenderung_erbeten','Clip kürzen');
  perform public.schiri_szenenvorschlag_speichern(a,'1111','Betis – Como','Foul oder Weiterspielen?','https://video.test',
    p_vorschlag_id=>sz,p_einreichen=>true);
  assert (select count(*)=3 from public.schiri_fragenvorschlag_versionen(a,'1111',sz));
  assert (select frage_text='Betis – Como: Foul oder Weiterspielen?' from public.obmann_fragenvorschlaege_liste_v2('test-obmann-a',true) where id=sz);
  begin
    perform public.schiri_szenenvorschlag_speichern(a,'1111','Betis – Como','Rote Karte?','javascript:alert(1)');
    raise exception 'Testfehler';
  exception when others then if sqlerrm<>'Bitte einen gültigen HTTPS-Videolink angeben.' then raise; end if; end;
end $$;
