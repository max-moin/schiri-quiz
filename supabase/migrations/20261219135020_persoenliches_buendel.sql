-- Sammelanfrage für einen Schiri und freie Anwärtertrikots (19.12.2026).
--
-- 1. obmann_beschaffung_personen liefert je Anwärter zusätzlich, wie viele
--    der zwei regulären Anwärtertrikots in dieser Saison noch frei sind.
--    Gezählt wird wie in obmann_persoenliche_anfrage_anlegen, aber auch
--    noch nicht freigegebene Vorgänge zählen schon (sonst wirkt ein Trikot
--    frei, das gerade in Prüfung ist). Endet der Anwärterstatus, fällt
--    das Kontingent weg (ist_anwaerter ist dann false).
-- 2. obmann_persoenliches_buendel_anlegen legt mehrere Positionen für
--    dieselbe Person als ein Bündel an. Jede Position läuft durch die
--    bestehende Einzelanlage, damit alle Prüfungen gleich bleiben.

create or replace function schiri_beschaffung_intern.anwaerter_trikots_frei(p_person uuid, p_verein uuid)
returns integer
language sql
stable
set search_path to ''
as $$
  select case when not schiri_beschaffung_intern.ist_anwaerter(p_person, p_verein) then null
    else greatest(0, 2 - (
      select count(*) from public.ausruestungs_anfragen x
      where x.schiedsrichter_id = p_person and x.kategorie = 'trikot'
        and coalesce(x.kostenstelle_beschluss, x.kostenstelle_vorschlag) = 'anwaerter'
        and x.prozess_status not in ('zurueckgezogen', 'abgelehnt')
        and schiri_saison_intern.saison(p_verein, (x.erstellt_am at time zone 'Europe/Berlin')::date)
          = schiri_saison_intern.saison(p_verein, (now() at time zone 'Europe/Berlin')::date)
    ))::integer end;
$$;

create or replace function public.obmann_beschaffung_personen(p_passwort text)
returns jsonb
language sql
security definer
set search_path to ''
as $$
  select jsonb_build_object('pauschalfreigabe', v.oeffentliche_kennung = 'loebtauer-kickers',
    'personen', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name,
      'anwaerter', schiri_beschaffung_intern.ist_anwaerter(s.id, v.id),
      'anwaerter_trikots_frei', schiri_beschaffung_intern.anwaerter_trikots_frei(s.id, v.id))
      order by s.name, s.id)
      from public.schiedsrichter s where s.verein_id = v.id and s.aktiv and not coalesce(s.ist_test, false)), '[]'::jsonb))
  from public.vereine v where v.id = public.obmann_verein(p_passwort);
$$;

-- Für die Prüfung eines einzelnen Vorgangs: Anwärter ja/nein und freie Trikots.
create or replace function public.obmann_anwaerter_stand(p_passwort text, p_person uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare v uuid := public.obmann_verein(p_passwort);
begin
  if not exists (select from public.schiedsrichter s where s.id = p_person and s.verein_id = v) then
    raise exception 'Keine Person im eigenen Verein gefunden.';
  end if;
  return jsonb_build_object(
    'anwaerter', schiri_beschaffung_intern.ist_anwaerter(p_person, v),
    'trikots_frei', schiri_beschaffung_intern.anwaerter_trikots_frei(p_person, v),
    'trikots_gesamt', 2);
end;
$$;

create or replace function public.obmann_persoenliches_buendel_anlegen(
  p_passwort text, p_buendel uuid, p_person uuid, p_weg text, p_notiz text, p_positionen jsonb)
returns uuid[]
language plpgsql
security definer
set search_path to ''
as $$
declare
  v uuid := public.obmann_verein(p_passwort);
  pos jsonb;
  nr integer := 0;
  ids uuid[] := '{}';
  neu uuid;
  anzahl integer := jsonb_array_length(coalesce(p_positionen, '[]'::jsonb));
begin
  if v is null then raise exception 'Kein Obmann-Zugang.'; end if;
  if p_buendel is null or anzahl < 2 or anzahl > 12 then
    raise exception 'Ein Bündel braucht zwei bis zwölf Positionen.';
  end if;
  -- Zweiter Aufruf mit derselben Kennung (z. B. Netzabbruch): nichts doppelt anlegen.
  if exists (select from public.ausruestungs_buendel b where b.id = p_buendel) then
    return array(select a.id from public.ausruestungs_anfragen a where a.buendel_id = p_buendel order by a.buendel_position);
  end if;
  perform 1 from public.schiedsrichter s where s.id = p_person and s.verein_id = v and s.aktiv;
  if not found then raise exception 'Keine aktive Person im eigenen Verein gefunden.'; end if;

  insert into public.ausruestungs_buendel (id, schiedsrichter_id, absende_id, gesamt_anmerkung, beschaffungsweg, positionen_anzahl, inhalt_abdruck)
  values (p_buendel, p_person, p_buendel, nullif(btrim(coalesce(p_notiz, '')), ''), p_weg, anzahl, md5(p_positionen::text));

  for pos in select * from jsonb_array_elements(p_positionen) loop
    nr := nr + 1;
    neu := public.obmann_persoenliche_anfrage_anlegen(
      p_passwort, (pos->>'id')::uuid, p_person, pos->>'kategorie', p_weg,
      coalesce((pos->>'genehmigt')::boolean, false), (pos->>'cent')::integer,
      pos->>'farbe', pos->>'groesse', pos->>'aermel', pos->>'notiz');
    update public.ausruestungs_anfragen set buendel_id = p_buendel, buendel_position = nr where id = neu;
    ids := ids || neu;
  end loop;
  return ids;
end;
$$;

revoke all on function public.obmann_anwaerter_stand(text, uuid) from public;
revoke all on function public.obmann_persoenliches_buendel_anlegen(text, uuid, uuid, text, text, jsonb) from public;
grant execute on function public.obmann_anwaerter_stand(text, uuid) to anon, authenticated, service_role;
grant execute on function public.obmann_persoenliches_buendel_anlegen(text, uuid, uuid, text, text, jsonb) to anon, authenticated, service_role;
