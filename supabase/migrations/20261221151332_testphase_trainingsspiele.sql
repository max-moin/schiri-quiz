-- Testphase für die Trainingsspiele Stellungsspiel und Blickfeld (21.12.2026).
--
-- Stellungsspiel: Schiris bewerten jede Szene mit "passt" oder "passt nicht"
-- und optional einem Satz. Gespeichert werden Szenennummer, Regelstand und
-- die angeklickte Position, damit die Regeln nachgeschärft werden können.
--
-- Blickfeld: der gemessene Wert je Teil (1-3) in Millisekunden, für die
-- eigene kleine Studie (Verlauf je Person).
--
-- Beide Tabellen liegen in "private" und sind nur über die Funktionen unten
-- erreichbar: Schiris schreiben und lesen nur ihre eigenen Zeilen (PIN),
-- der Obmann sieht die Auswertung seines Vereins (Passwort).

create table private.stellung_rueckmeldung (
  id uuid primary key default gen_random_uuid(),
  verein_id uuid not null,
  schiedsrichter_id uuid not null references public.schiedsrichter(id) on delete cascade,
  szene integer not null check (szene between 1 and 99999999),
  art text not null check (char_length(art) between 1 and 20),
  regelstand text not null check (char_length(regelstand) between 1 and 20),
  schiri_x numeric(5,1) check (schiri_x between 0 and 105),
  schiri_y numeric(5,1) check (schiri_y between 0 and 68),
  punkte smallint check (punkte between 0 and 100),
  urteil text not null check (urteil in ('passt', 'passt_nicht')),
  kommentar text not null default '' check (char_length(kommentar) <= 500),
  erstellt_am timestamptz not null default now()
);
create index stellung_rueckmeldung_verein_idx on private.stellung_rueckmeldung (verein_id, erstellt_am desc);

create table private.blickfeld_ergebnis (
  id uuid primary key default gen_random_uuid(),
  verein_id uuid not null,
  schiedsrichter_id uuid not null references public.schiedsrichter(id) on delete cascade,
  teil smallint not null check (teil between 1 and 3),
  wert_ms smallint not null check (wert_ms between 10 and 2000),
  treffer smallint not null check (treffer between 0 and 100),
  durchgaenge smallint not null check (durchgaenge between 1 and 100),
  erstellt_am timestamptz not null default now()
);
create index blickfeld_ergebnis_person_idx on private.blickfeld_ergebnis (schiedsrichter_id, erstellt_am);

alter table private.stellung_rueckmeldung enable row level security;
alter table private.blickfeld_ergebnis enable row level security;

-- ---------- Schiris ----------

create function public.schiri_stellung_rueckmelden(
  p_schiedsrichter_id uuid, p_pin text, p_szene integer, p_art text, p_regelstand text,
  p_x numeric, p_y numeric, p_punkte integer, p_urteil text, p_kommentar text default ''
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_verein uuid;
  v_id uuid;
  v_kommentar text := btrim(coalesce(p_kommentar, ''));
begin
  v_verein := public.schiri_pin_pruefen(p_schiedsrichter_id, p_pin);
  if p_urteil not in ('passt', 'passt_nicht') then raise exception 'Bitte passt oder passt nicht wählen.'; end if;
  if char_length(v_kommentar) > 500 then raise exception 'Der Kommentar ist zu lang.'; end if;
  insert into private.stellung_rueckmeldung
    (verein_id, schiedsrichter_id, szene, art, regelstand, schiri_x, schiri_y, punkte, urteil, kommentar)
  values (v_verein, p_schiedsrichter_id, p_szene, btrim(p_art), btrim(p_regelstand),
    round(p_x, 1), round(p_y, 1), p_punkte, p_urteil, v_kommentar)
  returning id into v_id;
  return v_id;
end $$;

create function public.schiri_blickfeld_speichern(
  p_schiedsrichter_id uuid, p_pin text, p_teil integer, p_wert_ms integer, p_treffer integer, p_durchgaenge integer
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_verein uuid;
  v_id uuid;
begin
  v_verein := public.schiri_pin_pruefen(p_schiedsrichter_id, p_pin);
  insert into private.blickfeld_ergebnis (verein_id, schiedsrichter_id, teil, wert_ms, treffer, durchgaenge)
  values (v_verein, p_schiedsrichter_id, p_teil, p_wert_ms, p_treffer, p_durchgaenge)
  returning id into v_id;
  return v_id;
end $$;

create function public.schiri_blickfeld_verlauf(p_schiedsrichter_id uuid, p_pin text)
returns table (teil smallint, wert_ms smallint, treffer smallint, durchgaenge smallint, erstellt_am timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.schiri_pin_pruefen(p_schiedsrichter_id, p_pin);
  return query select b.teil, b.wert_ms, b.treffer, b.durchgaenge, b.erstellt_am
  from private.blickfeld_ergebnis b
  where b.schiedsrichter_id = p_schiedsrichter_id
  order by b.erstellt_am;
end $$;

-- ---------- Obmann: Auswertung ----------

create function public.obmann_stellung_rueckmeldungen(p_passwort text)
returns table (szene integer, art text, regelstand text, person text, schiri_x numeric, schiri_y numeric,
  punkte smallint, urteil text, kommentar text, erstellt_am timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_verein uuid := public.obmann_verein(p_passwort);
begin
  return query select r.szene, r.art, r.regelstand, s.name, r.schiri_x, r.schiri_y, r.punkte, r.urteil, r.kommentar, r.erstellt_am
  from private.stellung_rueckmeldung r join public.schiedsrichter s on s.id = r.schiedsrichter_id
  where r.verein_id = v_verein
  order by r.erstellt_am desc;
end $$;

create function public.obmann_blickfeld_ergebnisse(p_passwort text)
returns table (person text, teil smallint, wert_ms smallint, treffer smallint, durchgaenge smallint, erstellt_am timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_verein uuid := public.obmann_verein(p_passwort);
begin
  return query select s.name, b.teil, b.wert_ms, b.treffer, b.durchgaenge, b.erstellt_am
  from private.blickfeld_ergebnis b join public.schiedsrichter s on s.id = b.schiedsrichter_id
  where b.verein_id = v_verein
  order by s.name, b.erstellt_am;
end $$;

revoke all on function
  public.schiri_stellung_rueckmelden(uuid, text, integer, text, text, numeric, numeric, integer, text, text),
  public.schiri_blickfeld_speichern(uuid, text, integer, integer, integer, integer),
  public.schiri_blickfeld_verlauf(uuid, text),
  public.obmann_stellung_rueckmeldungen(text),
  public.obmann_blickfeld_ergebnisse(text)
from public, anon, authenticated;
grant execute on function
  public.schiri_stellung_rueckmelden(uuid, text, integer, text, text, numeric, numeric, integer, text, text),
  public.schiri_blickfeld_speichern(uuid, text, integer, integer, integer, integer),
  public.schiri_blickfeld_verlauf(uuid, text),
  public.obmann_stellung_rueckmeldungen(text),
  public.obmann_blickfeld_ergebnisse(text)
to anon, authenticated;
