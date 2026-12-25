-- Neue Fragenquelle Referee Academy; OSS-App archiviert (Max, 25.12.2026).
-- Alle 48 OSS-Fragen waren bereits deaktiviert, gelöscht wird nichts.
insert into public.fragen_quellenkatalog(typ, titel, untergliederung, detail_label, vorschlaege, revision, sortierung)
values ('referee_academy', 'Referee Academy', false, 'Weitere Angabe', '[]'::jsonb, 1,
  (select coalesce(max(sortierung), 0) + 10 from public.fragen_quellenkatalog))
on conflict (typ) do nothing;

update public.fragen_quellenkatalog
set archiviert = true, revision = revision + 1
where typ = 'oss_app' and archiviert is not true;
