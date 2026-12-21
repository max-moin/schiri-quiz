-- Beobachten: Notizen zur Spielbeobachtung (21.12.2026, Bauplan B4).
--
-- Jede Person sichert ihre eigenen Beobachtungen. Erfasst wird offline auf dem
-- Gerät; diese Funktionen nehmen den Stand an, sobald wieder Netz da ist.
-- Ohne Klarnamen: Das Spiel wird über Mannschaften und Altersklasse beschrieben.
--
-- private.beobachtung         letzter Stand je Beobachtung (Kopfdaten und Notizen)
-- private.beobachtung_vorgang jeder einzelne Vorgang (Tipp, Bewertung, Rückgängig …),
--                             einmalig je opId. Dient der Auswertung des Werkzeugs
--                             (wie oft Rückgängig, Korrekturen) und macht
--                             wiederholtes Senden nach einem Funkloch harmlos.
--
-- Nur die eigene Person liest und schreibt (PIN). Keine Obmann-Sicht in
-- diesem Schritt; Teilen und Nachbesprechung kommen später (B5).

create table private.beobachtung (
  id uuid primary key,
  verein_id uuid not null,
  schiedsrichter_id uuid not null references public.schiedsrichter(id) on delete cascade,
  spiel jsonb not null check (jsonb_typeof(spiel) = 'object' and octet_length(spiel::text) <= 2000),
  format jsonb not null check (jsonb_typeof(format) = 'object' and octet_length(format::text) <= 500),
  rollen text[] not null check (cardinality(rollen) between 1 and 3 and rollen <@ array['sr', 'sra1', 'sra2']),
  phase text not null check (phase in ('vor', 'h1', 'pause1', 'h2', 'pause2', 'v1', 'pause3', 'v2', 'es', 'ende')),
  anker jsonb check (anker is null or (jsonb_typeof(anker) = 'object' and octet_length(anker::text) <= 500)),
  ereignisse jsonb not null default '[]' check (jsonb_typeof(ereignisse) = 'array' and jsonb_array_length(ereignisse) <= 2000 and octet_length(ereignisse::text) <= 1500000),
  geaendert_ms bigint not null default 0,
  erstellt_am timestamptz not null default now(),
  aktualisiert_am timestamptz not null default now()
);
create index beobachtung_person_idx on private.beobachtung (schiedsrichter_id, aktualisiert_am desc);
create index beobachtung_verein_idx on private.beobachtung (verein_id);

create table private.beobachtung_vorgang (
  beobachtung_id uuid not null references private.beobachtung(id) on delete cascade,
  op_id text not null check (char_length(op_id) between 1 and 80),
  art text not null check (char_length(art) between 1 and 20),
  vorgang jsonb not null check (jsonb_typeof(vorgang) = 'object' and octet_length(vorgang::text) <= 8000),
  empfangen_am timestamptz not null default now(),
  primary key (beobachtung_id, op_id)
);

alter table private.beobachtung enable row level security;
alter table private.beobachtung_vorgang enable row level security;

-- Stand und neue Vorgänge annehmen. Gibt die Zahl der neu angekommenen Vorgänge zurück.
create function public.schiri_beobachtung_abgleichen(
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
    (id, verein_id, schiedsrichter_id, spiel, format, rollen, phase, anker, ereignisse, geaendert_ms)
  values (
    v_id, v_verein, p_schiedsrichter_id,
    coalesce(p_beobachtung->'spiel', '{}'::jsonb),
    coalesce(p_beobachtung->'format', '{}'::jsonb),
    array(select jsonb_array_elements_text(coalesce(p_beobachtung->'rollen', '[]'::jsonb))),
    p_beobachtung->>'phase',
    nullif(p_beobachtung->'anker', 'null'::jsonb),
    coalesce(p_beobachtung->'ereignisse', '[]'::jsonb),
    coalesce((p_beobachtung->>'geaendertMs')::bigint, 0)
  )
  on conflict (id) do update set
    spiel = excluded.spiel, format = excluded.format, rollen = excluded.rollen, phase = excluded.phase,
    anker = excluded.anker, ereignisse = excluded.ereignisse, geaendert_ms = excluded.geaendert_ms,
    aktualisiert_am = now()
  where b.schiedsrichter_id = excluded.schiedsrichter_id and b.geaendert_ms <= excluded.geaendert_ms;

  insert into private.beobachtung_vorgang (beobachtung_id, op_id, art, vorgang)
  select v_id, v->>'opId', left(coalesce(nullif(v->>'op', ''), 'unbekannt'), 20), v
  from jsonb_array_elements(v_vorgaenge) v
  where jsonb_typeof(v) = 'object' and coalesce(v->>'opId', '') <> ''
  on conflict do nothing;
  get diagnostics v_neu = row_count;
  return v_neu;
end $$;

-- Eigene Beobachtungen, z. B. auf einem neuen Gerät.
create function public.schiri_beobachtungen(p_schiedsrichter_id uuid, p_pin text)
returns table (id uuid, spiel jsonb, format jsonb, rollen text[], phase text, anker jsonb, ereignisse jsonb, geaendert_ms bigint)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.schiri_pin_pruefen(p_schiedsrichter_id, p_pin);
  return query select b.id, b.spiel, b.format, b.rollen, b.phase, b.anker, b.ereignisse, b.geaendert_ms
  from private.beobachtung b
  where b.schiedsrichter_id = p_schiedsrichter_id
  order by b.aktualisiert_am desc
  limit 200;
end $$;

-- Eigene Beobachtung samt Vorgängen endgültig löschen.
create function public.schiri_beobachtung_loeschen(p_schiedsrichter_id uuid, p_pin text, p_beobachtung_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform public.schiri_pin_pruefen(p_schiedsrichter_id, p_pin);
  delete from private.beobachtung b where b.id = p_beobachtung_id and b.schiedsrichter_id = p_schiedsrichter_id;
  return found;
end $$;

revoke all on function
  public.schiri_beobachtung_abgleichen(uuid, text, jsonb, jsonb),
  public.schiri_beobachtungen(uuid, text),
  public.schiri_beobachtung_loeschen(uuid, text, uuid)
from public, anon, authenticated;
grant execute on function
  public.schiri_beobachtung_abgleichen(uuid, text, jsonb, jsonb),
  public.schiri_beobachtungen(uuid, text),
  public.schiri_beobachtung_loeschen(uuid, text, uuid)
to anon, authenticated;
