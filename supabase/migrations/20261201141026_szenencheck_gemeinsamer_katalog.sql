-- Ein Redaktionstopf für genau die beiden vorgesehenen Vereine.
-- Entwürfe, Runden, Stimmen und private Medien bleiben getrennt.
create table private.szenencheck_katalog_vereine (
  verein_id uuid primary key references public.vereine(id) on delete cascade
);
alter table private.szenencheck_katalog_vereine enable row level security;
revoke all on private.szenencheck_katalog_vereine from public, anon, authenticated, service_role;
do $$
begin
  if (select count(*) from public.vereine where name='Löbtauer Kickers') <> 1
     or (select count(*) from public.vereine where name='Familie & Freunde') <> 1 then
    raise exception 'Die zwei Katalogvereine sind nicht eindeutig.';
  end if;
  insert into private.szenencheck_katalog_vereine(verein_id)
    select id from public.vereine where name in ('Löbtauer Kickers','Familie & Freunde');
end
$$;

create table private.szenencheck_vereinskatalog (
  einzeln boolean primary key default true check (einzeln),
  revision bigint not null check (revision > 0),
  katalog jsonb not null
);
alter table private.szenencheck_vereinskatalog enable row level security;
revoke all on private.szenencheck_vereinskatalog from public, anon, authenticated, service_role;

-- Swift begrenzt Texte in UTF-16-Codeeinheiten, PostgreSQL zählt sonst Codepoints.
create function private.szenencheck_utf16_laenge(p_text text) returns integer
language sql immutable strict set search_path=''
return length(p_text) + regexp_count(p_text, U&'[\+010000-\+10FFFF]');
revoke all on function private.szenencheck_utf16_laenge(text) from public, anon, authenticated, service_role;

create function private.szenencheck_vereinskatalog(
  p_passwort text, p_verein_id uuid, p_aktion text, p_revision bigint, p_katalog jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_verein uuid;
  v_name constant text := 'Löbtauer Kickers · Familie & Freunde';
  v_revision bigint;
  v_katalog jsonb;
  v_szene jsonb;
  v_feld text;
  v_id uuid;
  v_ids uuid[] := '{}';
  v_status text := 'ok';
begin
  if p_passwort is null or length(p_passwort) not between 1 and 256 or p_verein_id is null then
    raise exception 'Kein Zugriff auf den Vereinskatalog.' using errcode='42501';
  end if;
  v_verein := public.obmann_verein(p_passwort);
  if v_verein is null or v_verein is distinct from p_verein_id then
    raise exception 'Kein Zugriff auf den Vereinskatalog.' using errcode='42501';
  end if;
  if not exists (select 1 from private.szenencheck_katalog_vereine z where z.verein_id=v_verein) then
    raise exception 'Kein Zugriff auf den gemeinsamen Katalog.' using errcode='42501';
  end if;
  if p_aktion is null or p_aktion not in ('lesen', 'speichern') then
    raise exception 'Unbekannte Katalogaktion.' using errcode='22023';
  end if;

  if p_aktion = 'speichern' then
    if p_revision is null or p_revision not between 0 and 1000000000
       or jsonb_typeof(p_katalog) is distinct from 'object'
       or octet_length(p_katalog::text) > 2500000
       or p_katalog->'version' is distinct from '1'::jsonb
       or p_katalog - array['version','vorlagen'] <> '{}'::jsonb
       or jsonb_typeof(p_katalog->'vorlagen') is distinct from 'array' then
      raise exception 'Ungültiger Katalog.' using errcode='22023';
    end if;
    if jsonb_array_length(p_katalog->'vorlagen') > 200 then
      raise exception 'Zu viele Vorlagen.' using errcode='22023';
    end if;
    for v_szene in select value from jsonb_array_elements(p_katalog->'vorlagen') loop
      if jsonb_typeof(v_szene) is distinct from 'object'
         or v_szene - array['id','titel','kontext','video','start','ende','antwortart','optionenText'] <> '{}'::jsonb then
        raise exception 'Ungültige oder private Vorlagenfelder.' using errcode='22023';
      end if;
      foreach v_feld in array array['id','titel','kontext','video','start','ende','antwortart'] loop
        if jsonb_typeof(v_szene->v_feld) is distinct from 'string' then
          raise exception 'Unvollständige Vorlage.' using errcode='22023';
        end if;
      end loop;
      if v_szene->>'id' !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
         or v_szene->>'titel' !~ '[^[:space:]]'
         or private.szenencheck_utf16_laenge(v_szene->>'titel') > 140
         or private.szenencheck_utf16_laenge(v_szene->>'kontext') > 1600
         or private.szenencheck_utf16_laenge(v_szene->>'start') > 16
         or private.szenencheck_utf16_laenge(v_szene->>'ende') > 16
         or v_szene->>'antwortart' not in ('pfiff','karte','detail','multipleChoice','freitext')
         or (v_szene ? 'optionenText' and
             (jsonb_typeof(v_szene->'optionenText') is distinct from 'string'
              or private.szenencheck_utf16_laenge(v_szene->>'optionenText') > 1200))
         or (v_szene->>'video' <> '' and
             v_szene->>'video' !~ '^https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}$') then
        raise exception 'Ungültige Angaben in einer Vorlage.' using errcode='22023';
      end if;
      v_id := (v_szene->>'id')::uuid;
      if v_id = any(v_ids) then
        raise exception 'Vorlagenkennung ist nicht eindeutig.' using errcode='22023';
      end if;
      v_ids := array_append(v_ids, v_id);
    end loop;

    -- Ein Vergleich und eine Änderung für den geteilten Katalog, keine Sperre während
    -- der Eingabe. Zwei Schreiber mit derselben Revision können nicht beide gewinnen.
    if p_revision = 0 then
      insert into private.szenencheck_vereinskatalog(einzeln, revision, katalog)
        values (true, 1, p_katalog) on conflict (einzeln) do nothing
        returning revision, katalog into v_revision, v_katalog;
    else
      update private.szenencheck_vereinskatalog k
        set revision = k.revision + 1, katalog = p_katalog
        where k.einzeln and k.revision = p_revision
        returning k.revision, k.katalog into v_revision, v_katalog;
    end if;
    if found then
      return jsonb_build_object('status','ok','vereinID',v_verein,'vereinsname',v_name,'revision',v_revision,'katalog',v_katalog);
    end if;
    v_status := 'konflikt';
  end if;

  select k.revision, k.katalog into v_revision, v_katalog
    from private.szenencheck_vereinskatalog k where k.einzeln;
  return jsonb_build_object(
    'status',v_status,'vereinID',v_verein,'vereinsname',v_name,'revision',coalesce(v_revision,0),
    'katalog',coalesce(v_katalog,'{"version":1,"vorlagen":[]}'::jsonb)
  );
end $$;
revoke all on function private.szenencheck_vereinskatalog(text,uuid,text,bigint,jsonb) from public, anon, authenticated, service_role;
grant execute on function private.szenencheck_vereinskatalog(text,uuid,text,bigint,jsonb) to anon, authenticated;

-- Gleiche Obmann-Prüfung wie für die vorhandenen App-Werkzeuge; kein
-- direkter Tabellenzugang und keine neue Rolle oder Teilnehmerfreigabe.
create function public.obmann_szenencheck_katalog(
  p_passwort text, p_verein_id uuid, p_aktion text,
  p_revision bigint default null, p_katalog jsonb default null
) returns jsonb language sql security invoker set search_path=''
return private.szenencheck_vereinskatalog(p_passwort,p_verein_id,p_aktion,p_revision,p_katalog);
revoke all on function public.obmann_szenencheck_katalog(text,uuid,text,bigint,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.obmann_szenencheck_katalog(text,uuid,text,bigint,jsonb) to anon, authenticated;
