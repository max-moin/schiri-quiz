-- WARUM: Mit nur "10 Fehlversuche in 15 Minuten" waeren 40 Versuche je
-- Stunde moeglich gewesen, alle 10.000 PINs also in wenigen Tagen
-- (Rueckfrage Max, 16.12.2026). Zusaetzlich gilt jetzt ein Tagesdeckel:
-- ab 25 Fehlversuchen in 24 Stunden bleibt die Person gesperrt, bis die
-- aeltesten Versuche aus dem 24-Stunden-Fenster fallen. Damit braeuchte ein
-- Angreifer im Mittel rund 200 Tage fuer eine PIN.
-- Die Meldung nennt deshalb keine feste Wartezeit mehr.
-- Live per execute_sql eingespielt, Version 20261216211500 nachgetragen.

create or replace function private.pin_gesperrt(p_schiedsrichter_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) filter (where f.zeitpunkt > now() - interval '15 minutes') >= 10
      or count(*) >= 25
    from private.pin_fehlversuche f
   where f.schiedsrichter_id = p_schiedsrichter_id
     and f.zeitpunkt > now() - interval '24 hours';
$$;
revoke all on function private.pin_gesperrt(uuid) from public, anon, authenticated;

-- Meldungstext in schiri_pin_pruefen und schiri_anmelden ersetzt:
--   alt: 'Zu viele falsche PINs. Bitte in 15 Minuten erneut versuchen.'
--   neu: 'Zu viele falsche PINs. Bitte später erneut versuchen oder den Obmann fragen.'
do $$
declare a text; b text;
begin
  a := pg_get_functiondef('public.schiri_pin_pruefen'::regproc);
  b := pg_get_functiondef('public.schiri_anmelden'::regproc);
  execute replace(a, 'Bitte in 15 Minuten erneut versuchen.', 'Bitte später erneut versuchen oder den Obmann fragen.');
  execute replace(b, 'Bitte in 15 Minuten erneut versuchen.', 'Bitte später erneut versuchen oder den Obmann fragen.');
end $$;
