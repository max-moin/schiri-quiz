-- Anmeldezeiten werden nicht mehr gespeichert (20.12.2026, Datenschutz).
create or replace function public.schiri_anmelden(p_kennung text, p_name text, p_pin text)
returns table(schiedsrichter_id uuid, name text)
language plpgsql security definer set search_path to 'public'
as $$
declare v_verein uuid; v_id uuid; v_name text; v_pin text; v_aktiv boolean;
begin
  select v.id into v_verein from vereine v where v.kennung = p_kennung;
  if v_verein is not null then
    select s.id, s.name, s.pin, s.aktiv into v_id, v_name, v_pin, v_aktiv
    from schiedsrichter s
    where s.verein_id = v_verein and lower(btrim(s.name)) = lower(btrim(p_name));
  end if;
  -- Sperre nach 10 falschen PINs in 15 Minuten (siehe schiri_pin_pruefen).
  if v_id is not null and private.pin_gesperrt(v_id) then
    raise exception 'Zu viele falsche PINs. Bitte später erneut versuchen oder den Obmann fragen.';
  end if;
  -- Bewusst EINE Fehlermeldung für alle Fälle.
  if p_pin is null or btrim(p_pin) = '' or v_id is null or v_pin is null
     or v_pin is distinct from p_pin or not coalesce(v_aktiv, false) then
    if v_id is not null and v_pin is distinct from p_pin then
      perform private.pin_fehlversuch_merken(v_id);
    end if;
    raise exception 'Name oder PIN stimmt nicht';
  end if;
  return query select v_id, v_name;
end;
$$;

-- Alte App-Versionen rufen das noch auf: liefert jetzt immer eine leere Liste.
create or replace function public.obmann_anmeldungen_fuer_schiri(p_passwort text, p_schiedsrichter text)
returns table(zeitpunkt timestamptz, ist_neueste boolean)
language plpgsql security definer set search_path to 'public'
as $$
begin
  perform obmann_verein(p_passwort);
  return;
end;
$$;

alter table public.schiedsrichter drop column zuletzt_angemeldet_am;
alter table public.schiedsrichter drop column letzte_anmeldungen;
