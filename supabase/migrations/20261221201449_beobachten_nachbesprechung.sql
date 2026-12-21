-- Beobachten: Teilen, Nachbesprechung und Auswertung des Werkzeugs
-- (21.12.2026, Bauplan B5 und B6).
--
-- B5 Teilen: Wer beobachtet hat, wählt Notizen aus und teilt sie mit dem
--    Obmann. Geteilt wird eine Momentaufnahme (private.beobachtung_geteilt),
--    damit spätere private Änderungen nicht unbemerkt sichtbar werden.
--    Erneut teilen ersetzt sie, leeres Teilen nimmt sie zurück.
-- B5 Nachbesprechung: Der Obmann fasst geteilte Notizen zu Stärken,
--    Lernpunkten, offenen Fragen und einem Lernziel zusammen und gibt die
--    Fassung gezielt für eine Person frei. Nur dann sieht diese sie.
-- B6 Auswertung: Der Obmann sieht je Beobachtung nur Zählwerte der
--    Bedienschritte und die freiwillige Rückmeldung zum Werkzeug,
--    keine Inhalte ungeteilter Notizen.

alter table private.beobachtung
  add column rueckmeldung jsonb check (rueckmeldung is null or (jsonb_typeof(rueckmeldung) = 'object' and octet_length(rueckmeldung::text) <= 1500));

create table private.beobachtung_geteilt (
  beobachtung_id uuid primary key references private.beobachtung(id) on delete cascade,
  ereignisse jsonb not null check (jsonb_typeof(ereignisse) = 'array' and jsonb_array_length(ereignisse) between 1 and 500 and octet_length(ereignisse::text) <= 600000),
  geteilt_am timestamptz not null default now()
);

create table private.nachbesprechung (
  id uuid primary key default gen_random_uuid(),
  verein_id uuid not null,
  titel text not null check (char_length(titel) between 1 and 160),
  datum date,
  ziel_schiedsrichter_id uuid references public.schiedsrichter(id) on delete set null,
  beobachtungen uuid[] not null default '{}' check (cardinality(beobachtungen) <= 20),
  inhalt jsonb not null default '{}' check (jsonb_typeof(inhalt) = 'object' and octet_length(inhalt::text) <= 60000),
  fassung integer not null default 1,
  freigegeben_am timestamptz,
  erstellt_am timestamptz not null default now(),
  aktualisiert_am timestamptz not null default now()
);
create index nachbesprechung_verein_idx on private.nachbesprechung (verein_id, aktualisiert_am desc);
create index nachbesprechung_ziel_idx on private.nachbesprechung (ziel_schiedsrichter_id) where freigegeben_am is not null;

alter table private.beobachtung_geteilt enable row level security;
alter table private.nachbesprechung enable row level security;

-- ---------- Abgleich nimmt jetzt auch die Rückmeldung zum Werkzeug mit ----------
create or replace function public.schiri_beobachtung_abgleichen(
  p_schiedsrichter_id uuid, p_pin text, p_beobachtung jsonb, p_vorgaenge jsonb default '[]'
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_verein uuid;
  v_id uuid;
  v_besitzer uuid;
  v_neu integer;
  v_vorgaenge jsonb := coalesce(p_vorgaenge, '[]'::jsonb);
begin
  v_verein := public.schiri_pin_pruefen(p_schiedsrichter_id, p_pin);
  if jsonb_typeof(p_beobachtung) is distinct from 'object' then raise exception 'Beobachtung fehlt.'; end if;
  if jsonb_typeof(v_vorgaenge) <> 'array' or jsonb_array_length(v_vorgaenge) > 200 then
    raise exception 'Zu viele Vorgänge auf einmal.';
  end if;
  begin
    v_id := (p_beobachtung->>'id')::uuid;
  exception when others then
    raise exception 'Beobachtung ohne gültige Kennung.';
  end;
  if v_id is null then raise exception 'Beobachtung ohne gültige Kennung.'; end if;

  select b.schiedsrichter_id into v_besitzer from private.beobachtung b where b.id = v_id for update;
  if v_besitzer is not null and v_besitzer <> p_schiedsrichter_id then
    raise exception 'Diese Beobachtung gehört zu einer anderen Person.';
  end if;

  insert into private.beobachtung as b
    (id, verein_id, schiedsrichter_id, spiel, format, rollen, phase, anker, ereignisse, geaendert_ms, rueckmeldung)
  values (
    v_id, v_verein, p_schiedsrichter_id,
    coalesce(p_beobachtung->'spiel', '{}'::jsonb),
    coalesce(p_beobachtung->'format', '{}'::jsonb),
    array(select jsonb_array_elements_text(coalesce(p_beobachtung->'rollen', '[]'::jsonb))),
    p_beobachtung->>'phase',
    nullif(p_beobachtung->'anker', 'null'::jsonb),
    coalesce(p_beobachtung->'ereignisse', '[]'::jsonb),
    coalesce((p_beobachtung->>'geaendertMs')::bigint, 0),
    nullif(p_beobachtung->'rueckmeldung', 'null'::jsonb)
  )
  on conflict (id) do update set
    spiel = excluded.spiel, format = excluded.format, rollen = excluded.rollen, phase = excluded.phase,
    anker = excluded.anker, ereignisse = excluded.ereignisse, geaendert_ms = excluded.geaendert_ms,
    rueckmeldung = excluded.rueckmeldung, aktualisiert_am = now()
  where b.schiedsrichter_id = excluded.schiedsrichter_id and b.geaendert_ms <= excluded.geaendert_ms;

  insert into private.beobachtung_vorgang (beobachtung_id, op_id, art, vorgang)
  select v_id, v->>'opId', left(coalesce(nullif(v->>'op', ''), 'unbekannt'), 20), v
  from jsonb_array_elements(v_vorgaenge) v
  where jsonb_typeof(v) = 'object' and coalesce(v->>'opId', '') <> ''
  on conflict do nothing;
  get diagnostics v_neu = row_count;
  return v_neu;
end $$;

-- Lesen gibt jetzt auch Rückmeldung und Teil-Stand zurück (neuer Rückgabetyp).
drop function public.schiri_beobachtungen(uuid, text);
create function public.schiri_beobachtungen(p_schiedsrichter_id uuid, p_pin text)
returns table (id uuid, spiel jsonb, format jsonb, rollen text[], phase text, anker jsonb, ereignisse jsonb, geaendert_ms bigint,
  rueckmeldung jsonb, geteilt_ids jsonb, geteilt_am timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.schiri_pin_pruefen(p_schiedsrichter_id, p_pin);
  return query select b.id, b.spiel, b.format, b.rollen, b.phase, b.anker, b.ereignisse, b.geaendert_ms, b.rueckmeldung,
    (select jsonb_agg(e->'id') from jsonb_array_elements(g.ereignisse) e), g.geteilt_am
  from private.beobachtung b left join private.beobachtung_geteilt g on g.beobachtung_id = b.id
  where b.schiedsrichter_id = p_schiedsrichter_id
  order by b.aktualisiert_am desc
  limit 200;
end $$;

-- ---------- Schiris: teilen und Freigaben lesen ----------

-- Ausgewählte Notizen als Momentaufnahme teilen. Leere Liste = Teilen zurücknehmen.
create function public.schiri_beobachtung_teilen(
  p_schiedsrichter_id uuid, p_pin text, p_beobachtung_id uuid, p_ereignisse jsonb
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_anzahl integer;
begin
  perform public.schiri_pin_pruefen(p_schiedsrichter_id, p_pin);
  if not exists (select 1 from private.beobachtung b where b.id = p_beobachtung_id and b.schiedsrichter_id = p_schiedsrichter_id) then
    raise exception 'Beobachtung erst online sichern, dann teilen.';
  end if;
  if jsonb_typeof(coalesce(p_ereignisse, '[]'::jsonb)) <> 'array' then raise exception 'Notizen fehlen.'; end if;
  v_anzahl := jsonb_array_length(coalesce(p_ereignisse, '[]'::jsonb));
  if v_anzahl = 0 then
    delete from private.beobachtung_geteilt g where g.beobachtung_id = p_beobachtung_id;
    return 0;
  end if;
  insert into private.beobachtung_geteilt as g (beobachtung_id, ereignisse)
  values (p_beobachtung_id, p_ereignisse)
  on conflict (beobachtung_id) do update set ereignisse = excluded.ereignisse, geteilt_am = now();
  return v_anzahl;
end $$;

-- Für die eigene Person freigegebene Nachbesprechungen.
create function public.schiri_nachbesprechungen(p_schiedsrichter_id uuid, p_pin text)
returns table (id uuid, titel text, datum date, inhalt jsonb, fassung integer, freigegeben_am timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.schiri_pin_pruefen(p_schiedsrichter_id, p_pin);
  return query select n.id, n.titel, n.datum, n.inhalt, n.fassung, n.freigegeben_am
  from private.nachbesprechung n
  where n.ziel_schiedsrichter_id = p_schiedsrichter_id and n.freigegeben_am is not null
  order by n.datum desc nulls last, n.freigegeben_am desc;
end $$;

-- ---------- Obmann ----------

-- Geteilte Notizen des Vereins (nur die Momentaufnahmen, nie der private Stand).
create function public.obmann_beobachtungen_geteilt(p_passwort text)
returns table (beobachtung_id uuid, person text, spiel jsonb, format jsonb, rollen text[], ereignisse jsonb, geteilt_am timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_verein uuid := public.obmann_verein(p_passwort);
begin
  return query select b.id, s.name, b.spiel, b.format, b.rollen, g.ereignisse, g.geteilt_am
  from private.beobachtung_geteilt g
  join private.beobachtung b on b.id = g.beobachtung_id
  join public.schiedsrichter s on s.id = b.schiedsrichter_id
  where b.verein_id = v_verein
  order by b.spiel->>'datum' desc nulls last, g.geteilt_am desc;
end $$;

-- Auswertung des Werkzeugs: Zählwerte und Rückmeldung, keine Notizinhalte.
create function public.obmann_beobachten_nutzung(p_passwort text)
returns table (beobachtung_id uuid, person text, spiel jsonb, phase text, rollen text[], notizen integer, bewertet integer,
  mit_szene integer, spielereignisse integer, vorgaenge jsonb, geteilt boolean, rueckmeldung jsonb, erstellt_am timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_verein uuid := public.obmann_verein(p_passwort);
begin
  return query select b.id, s.name, b.spiel, b.phase, b.rollen,
    (select count(*)::int from jsonb_array_elements(b.ereignisse) e where e->>'art' = 'notiz' and not coalesce((e->>'geloescht')::boolean, false)),
    (select count(*)::int from jsonb_array_elements(b.ereignisse) e where e->>'art' = 'notiz' and not coalesce((e->>'geloescht')::boolean, false) and coalesce(e->>'einschaetzung', '') <> ''),
    (select count(*)::int from jsonb_array_elements(b.ereignisse) e where e->>'art' = 'notiz' and not coalesce((e->>'geloescht')::boolean, false) and coalesce(e->>'szene', '') <> ''),
    (select count(*)::int from jsonb_array_elements(b.ereignisse) e where e->>'art' = 'spiel' and not coalesce((e->>'geloescht')::boolean, false)),
    coalesce((select jsonb_object_agg(x.art, x.anzahl) from (select v.art, count(*) as anzahl from private.beobachtung_vorgang v where v.beobachtung_id = b.id group by v.art) x), '{}'::jsonb),
    exists (select 1 from private.beobachtung_geteilt g where g.beobachtung_id = b.id),
    b.rueckmeldung, b.erstellt_am
  from private.beobachtung b join public.schiedsrichter s on s.id = b.schiedsrichter_id
  where b.verein_id = v_verein
  order by b.erstellt_am desc;
end $$;

create function public.obmann_beobachten_personen(p_passwort text)
returns table (id uuid, name text)
language plpgsql security definer set search_path = '' as $$
declare v_verein uuid := public.obmann_verein(p_passwort);
begin
  return query select s.id, s.name from public.schiedsrichter s
  where s.verein_id = v_verein and coalesce(s.aktiv, false)
  order by s.name;
end $$;

create function public.obmann_nachbesprechungen(p_passwort text)
returns table (id uuid, titel text, datum date, ziel_schiedsrichter_id uuid, ziel_name text, beobachtungen uuid[], inhalt jsonb,
  fassung integer, freigegeben_am timestamptz, aktualisiert_am timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_verein uuid := public.obmann_verein(p_passwort);
begin
  return query select n.id, n.titel, n.datum, n.ziel_schiedsrichter_id, s.name, n.beobachtungen, n.inhalt, n.fassung, n.freigegeben_am, n.aktualisiert_am
  from private.nachbesprechung n left join public.schiedsrichter s on s.id = n.ziel_schiedsrichter_id
  where n.verein_id = v_verein
  order by n.aktualisiert_am desc;
end $$;

-- Anlegen (p_id null) oder ändern. Jede Änderung zählt die Fassung hoch;
-- eine schon freigegebene Nachbesprechung bleibt freigegeben.
create function public.obmann_nachbesprechung_speichern(
  p_passwort text, p_id uuid, p_titel text, p_datum date, p_ziel uuid, p_beobachtungen uuid[], p_inhalt jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_verein uuid := public.obmann_verein(p_passwort);
  v_id uuid;
begin
  if p_ziel is not null and not exists (select 1 from public.schiedsrichter s where s.id = p_ziel and s.verein_id = v_verein) then
    raise exception 'Diese Person gehört nicht zum Verein.';
  end if;
  if exists (select 1 from unnest(coalesce(p_beobachtungen, '{}')) x(id)
             where not exists (select 1 from private.beobachtung b join private.beobachtung_geteilt g on g.beobachtung_id = b.id where b.id = x.id and b.verein_id = v_verein)) then
    raise exception 'Nur geteilte Beobachtungen des Vereins verwenden.';
  end if;
  if p_id is null then
    insert into private.nachbesprechung (verein_id, titel, datum, ziel_schiedsrichter_id, beobachtungen, inhalt)
    values (v_verein, btrim(p_titel), p_datum, p_ziel, coalesce(p_beobachtungen, '{}'), coalesce(p_inhalt, '{}'::jsonb))
    returning id into v_id;
  else
    update private.nachbesprechung n set titel = btrim(p_titel), datum = p_datum, ziel_schiedsrichter_id = p_ziel,
      beobachtungen = coalesce(p_beobachtungen, '{}'), inhalt = coalesce(p_inhalt, '{}'::jsonb),
      fassung = n.fassung + 1, aktualisiert_am = now()
    where n.id = p_id and n.verein_id = v_verein
    returning n.id into v_id;
    if v_id is null then raise exception 'Nachbesprechung nicht gefunden.'; end if;
  end if;
  return v_id;
end $$;

create function public.obmann_nachbesprechung_freigeben(p_passwort text, p_id uuid, p_freigeben boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_verein uuid := public.obmann_verein(p_passwort);
begin
  if p_freigeben and exists (select 1 from private.nachbesprechung n where n.id = p_id and n.verein_id = v_verein and n.ziel_schiedsrichter_id is null) then
    raise exception 'Erst festlegen, für wen die Nachbesprechung ist.';
  end if;
  update private.nachbesprechung n set freigegeben_am = case when p_freigeben then now() else null end, aktualisiert_am = now()
  where n.id = p_id and n.verein_id = v_verein;
  return found;
end $$;

create function public.obmann_nachbesprechung_loeschen(p_passwort text, p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_verein uuid := public.obmann_verein(p_passwort);
begin
  delete from private.nachbesprechung n where n.id = p_id and n.verein_id = v_verein;
  return found;
end $$;

revoke all on function
  public.schiri_beobachtungen(uuid, text),
  public.schiri_beobachtung_teilen(uuid, text, uuid, jsonb),
  public.schiri_nachbesprechungen(uuid, text),
  public.obmann_beobachtungen_geteilt(text),
  public.obmann_beobachten_nutzung(text),
  public.obmann_beobachten_personen(text),
  public.obmann_nachbesprechungen(text),
  public.obmann_nachbesprechung_speichern(text, uuid, text, date, uuid, uuid[], jsonb),
  public.obmann_nachbesprechung_freigeben(text, uuid, boolean),
  public.obmann_nachbesprechung_loeschen(text, uuid)
from public, anon, authenticated;
grant execute on function
  public.schiri_beobachtungen(uuid, text),
  public.schiri_beobachtung_teilen(uuid, text, uuid, jsonb),
  public.schiri_nachbesprechungen(uuid, text),
  public.obmann_beobachtungen_geteilt(text),
  public.obmann_beobachten_nutzung(text),
  public.obmann_beobachten_personen(text),
  public.obmann_nachbesprechungen(text),
  public.obmann_nachbesprechung_speichern(text, uuid, text, date, uuid, uuid[], jsonb),
  public.obmann_nachbesprechung_freigeben(text, uuid, boolean),
  public.obmann_nachbesprechung_loeschen(text, uuid)
to anon, authenticated;
