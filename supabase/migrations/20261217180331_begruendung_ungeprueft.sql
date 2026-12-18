-- Begründung in drei Stufen (17.12.2026, Max):
--   fordert_begruendung=false                              -> keine Begründung
--   fordert_begruendung=true, begruendung_pruefen=false    -> Pflicht, aber ungeprüft:
--        geht nicht an die KI und zählt nicht für richtig/falsch
--   fordert_begruendung=true, begruendung_pruefen=true     -> wie bisher, KI-geprüft
-- Bestehende Fragen behalten über den Default true ihre KI-Prüfung (Stufe 3).
--
-- Bei Stufe 2 schreibt api/entscheidung-bewerten.js
-- _begruendung = {richtig:true, geprueft:false}. Damit bleiben alle
-- Speicherfunktionen unverändert; die Anzeigefunktionen geben dann
-- begruendung_richtig = null zurück (neutral, ohne grün/rot).
--
-- Die Funktionen werden aus ihrer Live-Fassung umgeschrieben (pg_get_functiondef
-- + gezielte Ersetzung). Passt eine Ersetzung nicht genau einmal, bricht die
-- Migration ab und ändert nichts.

alter table public.frage_entscheidungsloesungen
  add column begruendung_pruefen boolean not null default true;

alter table public.frage_entscheidungsloesungen
  drop constraint entscheidung_begruendung_config,
  add constraint entscheidung_begruendung_config check (
    begruendung_gewicht between 0 and 5
    and coalesce(length(begruendung_muster),0)<=2000
    and (not fordert_begruendung or not begruendung_pruefen
         or coalesce(length(btrim(begruendung_muster)),0) between 1 and 2000));

create function pg_temp.umschreiben(p_funktion regprocedure, p_alt text, p_neu text)
returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_funktion);
begin
  if (length(d) - length(replace(d, p_alt, ''))) / length(p_alt) <> 1 then
    raise exception 'Ersetzung passt nicht genau einmal in %', p_funktion;
  end if;
  execute replace(d, p_alt, p_neu);
end $$;

-- Server erfährt die Stufe
select pg_temp.umschreiben('public.entscheidung_kontext_v3(uuid,uuid,text,jsonb)',
  $a$'begruendung_gewicht',l.begruendung_gewicht,$a$,
  $a$'begruendung_gewicht',l.begruendung_gewicht,'begruendung_pruefen',l.begruendung_pruefen,$a$);

-- Obmann-App speichert die Stufe (alte App-Versionen ohne Schlüssel ändern nichts)
select pg_temp.umschreiben('public.frage_entscheidungsloesung_setzen(uuid,jsonb)',
  $a$    fordert_begruendung = case when p_loesung ? 'fordert_begruendung' then (p_loesung->>'fordert_begruendung')::boolean else fordert_begruendung end,
$a$,
  $a$    fordert_begruendung = case when p_loesung ? 'fordert_begruendung' then (p_loesung->>'fordert_begruendung')::boolean else fordert_begruendung end,
    begruendung_pruefen = case when p_loesung ? 'begruendung_pruefen' then (p_loesung->>'begruendung_pruefen')::boolean else begruendung_pruefen end,
$a$);

-- Anzeige: ungeprüfte Begründung ohne Bewertung
select pg_temp.umschreiben('public.entscheidung_ergebnis_bauen(jsonb,jsonb,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,text)',
  $a$'begruendung_richtig', case when coalesce((p_loesung->>'fordert_begruendung')::boolean,false) then$a$,
  $a$'begruendung_richtig', case when coalesce((p_loesung->>'fordert_begruendung')::boolean,false) and coalesce((p_antwort#>>'{_begruendung,geprueft}')::boolean,true) then$a$);
select pg_temp.umschreiben(f::regprocedure,
  $a$case when coalesce((ae.loesung_snapshot->>'fordert_begruendung')::boolean,false) then$a$,
  $a$case when coalesce((ae.loesung_snapshot->>'fordert_begruendung')::boolean,false) and coalesce((ae.gegebene_antwort#>>'{_begruendung,geprueft}')::boolean,true) then$a$)
from unnest(array['public.meine_antworten_v2(uuid,text)','public.obmann_person_verlauf(text,text)','public.obmann_wochenauswertung(text,uuid)']) f;

-- Obmann-App liest die Stufe (Rückgabetyp ändert sich -> neu anlegen)
drop function public.obmann_frage_entscheidungsloesung_details_v3(text, uuid);
create function public.obmann_frage_entscheidungsloesung_details_v3(p_passwort text, p_frage_id uuid)
 returns table(frage_id uuid, spielfortsetzung text, spielfortsetzungen_gueltig text[], fortsetzung_fuer text, fortsetzung_ort text, persoenliche_strafe text, strafe_fuer_mannschaft text, strafe_fuer_rolle text, strafe_rollen_gueltig text[], strafe_rueckennummer smallint, strafen jsonb, trikot_heim text, trikot_gast text, fordert_fortsetzung boolean, fordert_fortsetzung_fuer boolean, fordert_fortsetzung_ort boolean, fordert_strafe boolean, fordert_strafe_mannschaft boolean, fordert_strafe_rolle boolean, fordert_strafe_nummer boolean, zeigt_trikotfarben boolean, fordert_begruendung boolean, begruendung_muster text, begruendung_gewicht smallint, begruendung_pruefen boolean)
 language plpgsql security definer set search_path to 'public'
as $function$
begin
  perform public.obmann_verein(p_passwort);
  return query
  select l.frage_id, l.spielfortsetzung, l.spielfortsetzungen_gueltig,
         l.fortsetzung_fuer, l.fortsetzung_ort,
         l.persoenliche_strafe, l.strafe_fuer_mannschaft, l.strafe_fuer_rolle,
         l.strafe_rollen_gueltig, l.strafe_rueckennummer,
         public.entscheidung_strafen_liste(l.frage_id),
         l.trikot_heim, l.trikot_gast,
         l.fordert_fortsetzung, l.fordert_fortsetzung_fuer,
         l.fordert_fortsetzung_ort, l.fordert_strafe,
         l.fordert_strafe_mannschaft, l.fordert_strafe_rolle,
         l.fordert_strafe_nummer, l.zeigt_trikotfarben, l.fordert_begruendung, l.begruendung_muster, l.begruendung_gewicht,
         l.begruendung_pruefen
  from public.frage_entscheidungsloesungen l
  where l.frage_id = p_frage_id;
end;
$function$;
revoke all on function public.obmann_frage_entscheidungsloesung_details_v3(text, uuid) from public;
grant execute on function public.obmann_frage_entscheidungsloesung_details_v3(text, uuid) to anon, authenticated, service_role;
