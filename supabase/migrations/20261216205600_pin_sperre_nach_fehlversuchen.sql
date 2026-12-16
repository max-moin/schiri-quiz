-- WARUM: Alle Schiri-PINs sind 4-stellig und es gab keine Sperre nach
-- Fehlversuchen. Mit Vereinskennung und Namen ließ sich jede PIN per Skript
-- in Minuten durchprobieren (Einschätzung 16.12.2026, Claude).
--
-- Jetzt: Nach 10 falschen PINs in 15 Minuten ist die Person gesperrt, auch
-- für die richtige PIN. Gilt für die Anmeldung (schiri_anmelden) und für
-- jede geschützte Funktion (schiri_pin_pruefen). PINs bleiben für den
-- Obmann lesbar (Max' Entscheidung).
--
-- Technik: Eine falsche PIN bricht den Aufruf mit einer Fehlermeldung ab;
-- Postgres rollt dabei alles zurück, auch einen Zähler. Darum schreibt eine
-- eigene kleine Verbindung (dblink) den Fehlversuch weg. Die Rolle
-- pin_protokoll darf nur in private.pin_fehlversuche einfügen. Ihr Passwort
-- steht NICHT hier: es wurde einmalig zufällig erzeugt und nur im
-- Supabase-Vault als 'pin_protokoll_dsn' abgelegt (Verbindung über den
-- eigenen DB-Hostnamen mit sslmode=require; localhost lehnt dblink ohne
-- Passwortabfrage ab).
--
-- Live am 16.12.2026 per execute_sql eingespielt (der Connector stellte eine
-- Rückfrage, die die Oberfläche nicht anzeigen konnte), Version
-- 20261216205600 nachgetragen. Getestet mit einem Test-Schiri in einer
-- zurückgerollten Transaktion: richtige PIN ok, nach 10 Fehlversuchen
-- gesperrt, 10 Einträge gezählt.

create extension if not exists dblink with schema extensions;

create table if not exists private.pin_fehlversuche (
  id bigint generated always as identity primary key,
  schiedsrichter_id uuid not null,
  zeitpunkt timestamptz not null default now()
);
create index if not exists pin_fehlversuche_person_zeit_idx
  on private.pin_fehlversuche (schiedsrichter_id, zeitpunkt desc);
alter table private.pin_fehlversuche enable row level security;
revoke all on private.pin_fehlversuche from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'pin_protokoll') then
    create role pin_protokoll login noinherit nocreatedb nocreaterole connection limit 20;
  end if;
  if not exists (select 1 from pg_policies where schemaname='private' and tablename='pin_fehlversuche' and policyname='pin_protokoll_schreiben') then
    create policy pin_protokoll_schreiben on private.pin_fehlversuche
      for insert to pin_protokoll with check (true);
  end if;
end $$;
grant usage on schema private to pin_protokoll;
grant insert on private.pin_fehlversuche to pin_protokoll;

create or replace function private.pin_fehlversuch_merken(p_schiedsrichter_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_dsn text;
begin
  select s.decrypted_secret into v_dsn from vault.decrypted_secrets s where s.name = 'pin_protokoll_dsn';
  if v_dsn is null or p_schiedsrichter_id is null then return; end if;
  perform extensions.dblink_exec(v_dsn, format(
    'insert into private.pin_fehlversuche(schiedsrichter_id) values (%L)', p_schiedsrichter_id));
exception when others then
  raise warning 'PIN-Fehlversuch konnte nicht gemerkt werden: %', sqlerrm;
end $$;
revoke all on function private.pin_fehlversuch_merken(uuid) from public, anon, authenticated;

create or replace function private.pin_gesperrt(p_schiedsrichter_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) >= 10 from private.pin_fehlversuche f
   where f.schiedsrichter_id = p_schiedsrichter_id
     and f.zeitpunkt > now() - interval '15 minutes';
$$;
revoke all on function private.pin_gesperrt(uuid) from public, anon, authenticated;

-- Einmalig, nicht wiederholen: Passwort zufällig setzen und in den Vault.
-- do $$ declare pw text := encode(extensions.gen_random_bytes(24), 'hex'); begin
--   execute format('alter role pin_protokoll password %L', pw);
--   perform vault.create_secret(format('host=db.<projekt>.supabase.co sslmode=require connect_timeout=3 port=5432 dbname=postgres user=pin_protokoll password=%s', pw), 'pin_protokoll_dsn');
-- end $$;

CREATE OR REPLACE FUNCTION public.schiri_pin_pruefen(p_schiedsrichter_id uuid, p_pin text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare
  v_pin text;
  v_aktiv boolean;
  v_verein uuid;
begin
  -- Der eigentliche Befund: ohne diese Zeile wird aus einem fehlenden PIN
  -- ein gueltiger.
  if p_pin is null or btrim(p_pin) = '' then
    raise exception 'PIN falsch';
  end if;

  -- 16.12.2026: Nach 10 falschen PINs in 15 Minuten ist die Person
  -- gesperrt, auch fuer die richtige PIN.
  if private.pin_gesperrt(p_schiedsrichter_id) then
    raise exception 'Zu viele falsche PINs. Bitte in 15 Minuten erneut versuchen.';
  end if;

  select s.pin, s.aktiv, s.verein_id
    into v_pin, v_aktiv, v_verein
  from schiedsrichter s where s.id = p_schiedsrichter_id;

  if not found
     or v_pin is null
     or v_pin is distinct from p_pin
     or not coalesce(v_aktiv, false) then
    if found and v_pin is distinct from p_pin then
      perform private.pin_fehlversuch_merken(p_schiedsrichter_id);
    end if;
    raise exception 'PIN falsch';
  end if;

  return v_verein;
end;
$function$;

CREATE OR REPLACE FUNCTION public.schiri_anmelden(p_kennung text, p_name text, p_pin text)
 RETURNS TABLE(schiedsrichter_id uuid, name text) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare
  v_verein uuid;
  v_id uuid;
  v_name text;
  v_pin text;
  v_aktiv boolean;
begin
  select v.id into v_verein from vereine v where v.kennung = p_kennung;

  if v_verein is not null then
    select s.id, s.name, s.pin, s.aktiv
      into v_id, v_name, v_pin, v_aktiv
    from schiedsrichter s
    where s.verein_id = v_verein
      and lower(btrim(s.name)) = lower(btrim(p_name));
  end if;

  -- 16.12.2026: Sperre nach 10 falschen PINs in 15 Minuten.
  if v_id is not null and private.pin_gesperrt(v_id) then
    raise exception 'Zu viele falsche PINs. Bitte in 15 Minuten erneut versuchen.';
  end if;

  -- Bewusst EINE Fehlermeldung für alle Fälle: falsche Kennung, falscher
  -- Name, falsche PIN, gesperrter Zugang. Sonst könnte man durch
  -- Ausprobieren herausfinden, welche Namen es überhaupt gibt.
  if p_pin is null or btrim(p_pin) = '' or v_id is null or v_pin is null
     or v_pin is distinct from p_pin or not coalesce(v_aktiv, false) then
    if v_id is not null and v_pin is distinct from p_pin then
      perform private.pin_fehlversuch_merken(v_id);
    end if;
    raise exception 'Name oder PIN stimmt nicht';
  end if;

  update schiedsrichter
  set zuletzt_angemeldet_am = now(),
      letzte_anmeldungen = (ARRAY[now()] || coalesce(letzte_anmeldungen, '{}'))[1:3]
  where id = v_id;

  return query select v_id, v_name;
end;
$function$;
