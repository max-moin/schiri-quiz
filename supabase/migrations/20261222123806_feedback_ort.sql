-- Rückmeldung zum Ausführungsort (22.12.2026).
-- Max: Bei Icon-Antworten fehlte im Feedback-Fenster der Ausführungsort.
-- Neue Kategorie 'ort'; alle bisherigen Werte bleiben gültig.
alter table public.frage_meldung_eintraege
  drop constraint frage_meldung_eintraege_kategorie_gueltig;
alter table public.frage_meldung_eintraege
  add constraint frage_meldung_eintraege_kategorie_gueltig check (kategorie = any (array[
    'antwort','feedback','text_unklar','video_technik','sonstiges',
    'fortsetzung','strafe','begruendung','musterantwort','ort']));

do $$
declare
  alt text := pg_get_functiondef('public.meldung_frage_abgeben(uuid,text,uuid,text,text)'::regprocedure);
  neu text;
begin
  neu := replace(alt,
    $a$'begruendung','musterantwort')$a$,
    $b$'begruendung','musterantwort','ort')$b$);
  if neu = alt then raise exception 'Kategorienliste nicht gefunden'; end if;
  execute neu;
end $$;
