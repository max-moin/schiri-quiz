-- Unveränderte Teilnehmerprüfung und Rückgabesignatur der Produktions-v3.
-- Bei einer Ort-Auswahl nur die Formatversion übertragen, nie die Lösung.
CREATE OR REPLACE FUNCTION public.wochen_fragen_v3(p_schiedsrichter_id uuid, p_pin text)
 RETURNS TABLE(id uuid, frage_text text, option_a text, option_b text, option_c text, regel_nummer smallint, regel_bezeichnung text, schwierigkeit smallint, "position" integer, typ text, antwort_hinweis text, video_url text, video_start_sekunden integer, video_end_sekunden integer, video_antworttyp text, video_stumm boolean, frage_nummer integer, medium text, antworttyp text, fordert_fortsetzung boolean, fordert_fortsetzung_fuer boolean, fordert_fortsetzung_ort boolean, fordert_strafe boolean, fordert_strafe_mannschaft boolean, fordert_strafe_rolle boolean, fordert_strafe_nummer boolean, zeigt_trikotfarben boolean, trikot_heim text, trikot_gast text, antwortoptionen jsonb, zahl_einheiten jsonb, bild_base64 text, bild_mime text, bild_alt text, fordert_begruendung boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_pin text; v_aktiv boolean; v_verein uuid;
begin
  select s.pin, s.aktiv, s.verein_id into v_pin, v_aktiv, v_verein
  from public.schiedsrichter s where s.id = p_schiedsrichter_id;
  perform public.schiri_pin_pruefen(p_schiedsrichter_id, p_pin);

  return query
  select f.id, f.frage_text, f.option_a, f.option_b, f.option_c,
         f.regel_nummer, reg.bezeichnung, f.schwierigkeit, rf.position,
         f.typ, f.antwort_hinweis, f.video_url, f.video_start_sekunden,
         f.video_end_sekunden, f.video_antworttyp, f.video_stumm,
         nr.frage_nummer, f.medium, f.antworttyp,
         l.fordert_fortsetzung, l.fordert_fortsetzung_fuer,
         l.fordert_fortsetzung_ort, l.fordert_strafe,
         l.fordert_strafe_mannschaft, l.fordert_strafe_rolle,
         l.fordert_strafe_nummer, l.zeigt_trikotfarben,
         l.trikot_heim, l.trikot_gast,
         case when f.antworttyp in ('multiple_choice','mehrfachauswahl') then
           coalesce((select jsonb_agg(jsonb_build_object('schluessel', o.schluessel, 'text', o.text) order by o.position)
                     from public.frage_antwortoptionen o where o.frage_id = f.id),
                    jsonb_strip_nulls(jsonb_build_array(
                      jsonb_build_object('schluessel','a','text',f.option_a),
                      jsonb_build_object('schluessel','b','text',f.option_b),
                      jsonb_build_object('schluessel','c','text',f.option_c))))
           when f.antworttyp = 'entscheidung' and l.fordert_fortsetzung_ort
                and starts_with(l.fortsetzung_ort, 'ort:v1:') then jsonb_build_object('ortsauswahl_version',1)
           else null end,
         case when f.antworttyp = 'zahl' then
           (select jsonb_agg(jsonb_build_object('einheit', q.einheit) order by q.erste_position)
            from (select z.einheit, min(z.position) erste_position from public.frage_zahl_loesungen z where z.frage_id=f.id group by z.einheit) q)
           else null end,
         f.bild_base64, f.bild_mime, f.bild_alt, coalesce(l.fordert_begruendung,false)
  from public.fragen f
  join public.runden_fragen rf on rf.frage_id=f.id and rf.verein_id=v_verein
  join public.runden r on r.id=rf.runde_id
  join public.wochen_frage_nummern nr on nr.verein_id=rf.verein_id and nr.frage_id=rf.frage_id and nr.runde_id=rf.runde_id
  left join public.regeln reg on reg.nummer=f.regel_nummer
  left join public.frage_entscheidungsloesungen l on l.frage_id=f.id
  where now() between r.startet_am and r.endet_am and f.aktiv
  order by nr.frage_nummer nulls last, f.erstellt_am;
end;
$function$;
