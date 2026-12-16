-- WARUM: Aufräumrunde 16.12.2026 (Claude) nach dem Supabase-Advisor.
-- Live eingespielt als Version 20261216201209 (gleicher Name).
-- 1) 27 Fremdschlüssel hatten keinen passenden Index. Bei den kleinen
--    Tabellen merkt man das heute kaum, aber Löschen/Joins über diese
--    Spalten werden sonst mit jeder Saison langsamer. Rein additiv.
-- 2) Ein Web-Push-Auftrag vom 25.10. stand seit damals auf "offen", weil
--    der automatische Schiri-Push bewusst noch nicht eingeschaltet ist.
--    Er wird genauso abgeschlossen, wie es der Push-Claim selbst täte
--    ('aufgegeben' / 'push_veraltet'), damit er nach dem Einschalten
--    nicht als Altlast nachgeschickt wird. Idempotent.
create index if not exists antworten_frage_id_fk_idx on public.antworten (frage_id);
create index if not exists bestellung_vorgesehene_person_fk_idx on schiri_beschaffung_intern.bestellung (vorgesehene_person);
create index if not exists duell_reaktionen_frage_id_fk_idx on public.duell_reaktionen (frage_id);
create index if not exists duell_sessions_verein_id_fk_idx on public.duell_sessions (verein_id);
create index if not exists duell_teilnehmer_schiedsrichter_id_fk_idx on public.duell_teilnehmer (schiedsrichter_id);
create index if not exists entscheidungs_szenarien_regel_nummer_fk_idx on public.entscheidungs_szenarien (regel_nummer);
create index if not exists frage_meldungen_runde_id_fk_idx on public.frage_meldungen (runde_id);
create index if not exists frage_meldungen_schiedsrichter_id_fk_idx on public.frage_meldungen (schiedsrichter_id);
create index if not exists fragen_quelle_typ_fk_idx on public.fragen (quelle_typ);
create index if not exists fragen_regel_nummer_fk_idx on public.fragen (regel_nummer);
create index if not exists fragen_runde_id_fk_idx on public.fragen (runde_id);
create index if not exists historie_fortschritt_frage_id_fk_idx on public.historie_fortschritt (frage_id);
create index if not exists interessenten_verein_id_fk_idx on public.interessenten (verein_id);
create index if not exists kickers_umfrage_verein_fk_idx on private.kickers_umfrage (verein);
create index if not exists meldungen_schiedsrichter_id_fk_idx on public.meldungen (schiedsrichter_id);
create index if not exists push_abos_verein_id_fk_idx on public.push_abos (verein_id);
create index if not exists runden_fragen_frage_id_fk_idx on public.runden_fragen (frage_id);
create index if not exists schiri_push_terminausnahmen_termin_id_fk_idx on public.schiri_push_terminausnahmen (termin_id);
create index if not exists termin_rueckmeldungen_schiedsrichter_id_fk_idx on public.termin_rueckmeldungen (schiedsrichter_id);
create index if not exists termin_vorschlaege_erstellter_termin_id_fk_idx on public.termin_vorschlaege (erstellter_termin_id);
create index if not exists termin_vorschlaege_schiedsrichter_id_fk_idx on public.termin_vorschlaege (schiedsrichter_id);
create index if not exists terminfindung_stimmen_schiedsrichter_id_fk_idx on public.terminfindung_stimmen (schiedsrichter_id);
create index if not exists terminfindungen_erstellter_termin_fk_idx on public.terminfindungen (erstellter_termin);
create index if not exists terminfindungen_gewaehlter_vorschlag_fk_idx on public.terminfindungen (gewaehlter_vorschlag);
create index if not exists terminfindungen_verein_id_fk_idx on public.terminfindungen (verein_id);
create index if not exists verlauf_verein_id_fk_idx on schiri_beschaffung_intern.verlauf (verein_id);
create index if not exists website_blockseiten_updated_by_fk_idx on public.website_blockseiten (updated_by);

update public.benachrichtigungs_auftraege a
   set status = 'aufgegeben', letzter_fehlercode = 'push_veraltet',
       gesperrt_bis = null, aktualisiert_am = now()
  from public.benachrichtigungs_ereignisse e
 where e.id = a.ereignis_id and a.kanal = 'web_push'
   and a.status in ('offen','fehlgeschlagen')
   and e.erstellt_am < now() - interval '24 hours';
