-- Feinere Bezüge für Rückmeldungen zu einer Frage (19.12.2026).
-- Bei Icon-Antworten (Entscheidung) will Max wissen, ob sich ein Hinweis auf
-- die Spielfortsetzung, die persönliche Strafe oder die Begründung bezieht,
-- bei Freitext auf die Musterantwort. Die alten fünf Werte bleiben gültig.
alter table public.frage_meldung_eintraege
  drop constraint frage_meldung_eintraege_kategorie_gueltig;
alter table public.frage_meldung_eintraege
  add constraint frage_meldung_eintraege_kategorie_gueltig check (kategorie = any (array[
    'antwort','feedback','text_unklar','video_technik','sonstiges',
    'fortsetzung','strafe','begruendung','musterantwort']));

-- Die Abgabefunktion bleibt sonst unverändert: nur die Liste der erlaubten
-- Kategorien wird im bestehenden Funktionstext ersetzt.
do $$
declare
  alt text := pg_get_functiondef('public.meldung_frage_abgeben(uuid,text,uuid,text,text)'::regprocedure);
  neu text;
begin
  neu := replace(alt,
    $a$('antwort','feedback','text_unklar','video_technik','sonstiges')$a$,
    $b$('antwort','feedback','text_unklar','video_technik','sonstiges','fortsetzung','strafe','begruendung','musterantwort')$b$);
  if neu = alt then raise exception 'Kategorienliste nicht gefunden'; end if;
  execute neu;
end $$;
