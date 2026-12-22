-- Joker im Wochenquiz vorerst pausieren (22.12.2026)
--
-- Max: Das Angebot "Noch eine Chance?" nach jeder falschen Antwort nervt
-- mehr, als es hilft. Bis das Jokerkonzept überarbeitet ist, sind Joker im
-- Quiz nicht einsetzbar. Boxen, Bestand und Verlauf bleiben unverändert;
-- zum Wiedereinschalten genügt es, private.joker_im_quiz_aktiv() auf true
-- zu setzen.
--
--  * Nach einer falschen Antwort gibt es kein Jokerangebot mehr.
--  * 50/50, Zweiter Versuch und Hinweisjoker lehnt der Server ab.
--  * mein_jokerbestand meldet quiz_aktiv = false; die Website blendet den
--    Joker-Knopf an den Fragen dann aus.
--  * Ein beim Abschalten noch offenes Angebot wird beim nächsten Abschicken
--    mit der Erstantwort aufgelöst, statt erneut nachzufragen.

create function private.joker_im_quiz_aktiv()
returns boolean language sql immutable set search_path = '' as $f$ select false $f$;
revoke all on function private.joker_im_quiz_aktiv() from public, anon, authenticated;

create function pg_temp.ersetze(p_fn text, p_alt text, p_neu text, p_anzahl integer default 1)
returns void language plpgsql as $f$
declare d text; n integer;
begin
  d := pg_get_functiondef(p_fn::regproc);
  n := (length(d) - length(replace(d, p_alt, ''))) / length(p_alt);
  if n <> p_anzahl then
    raise exception 'ersetze %: % statt % Treffer für «%»', p_fn, n, p_anzahl, p_alt;
  end if;
  execute replace(d, p_alt, p_neu);
end $f$;

select pg_temp.ersetze('private.quiz_joker_aktion',
  ' if v.status=''fertig'' then return v.letztes_ergebnis||jsonb_build_object(''joker_eingesetzt'',v.halbhalb is not null or v.zweiter is not null); end if;
',
  ' if v.status=''fertig'' then return v.letztes_ergebnis||jsonb_build_object(''joker_eingesetzt'',v.halbhalb is not null or v.zweiter is not null); end if;
 if not private.joker_im_quiz_aktiv() then
  if p_aktion in (''halbhalb'',''joker'') then raise exception ''Joker sind im Quiz gerade pausiert''; end if;
  if p_aktion=''antwort'' and v.status=''angebot'' then p_aktion:=''aufloesen''; end if;
 end if;
');
select pg_temp.ersetze('private.quiz_joker_aktion',
  '   and exists(select 1 from private.jokerbestand j join private.jokerboxen b on b.id=j.box where j.person=p_person and j.typ=''zweiter-versuch''',
  '   and private.joker_im_quiz_aktiv()
   and exists(select 1 from private.jokerbestand j join private.jokerboxen b on b.id=j.box where j.person=p_person and j.typ=''zweiter-versuch''');

select pg_temp.ersetze('public.quiz_hinweisjoker',
  ' v:=public.schiri_pin_pruefen(p_schiedsrichter_id,p_pin);',
  ' v:=public.schiri_pin_pruefen(p_schiedsrichter_id,p_pin);
 if not private.joker_im_quiz_aktiv() then raise exception ''Joker sind im Quiz gerade pausiert''; end if;');

select pg_temp.ersetze('public.mein_jokerbestand',
  'return jsonb_build_object(''bestand'',bestand,',
  'return jsonb_build_object(''quiz_aktiv'',private.joker_im_quiz_aktiv(),''bestand'',bestand,');
