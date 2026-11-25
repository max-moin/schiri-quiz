-- Teilnahme bleibt einmalig. Die Korrektur benutzt dieselbe Vereins-PIN-
-- Prüfung samt Fehlversuchslimit, aber liest und ersetzt nur Terminangaben.
create function private.kickers_umfrage_zeiten(p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  a text:=p->>'aktion'; m uuid:=(p->>'person')::uuid;
  u private.kickers_umfrage%rowtype; b jsonb; alt jsonb; neu jsonb:=p->'zeiten';
begin
  if a is null or a not in ('zeitstand','zeiten_aendern') then return '{"fehler":"eingabe"}'; end if;
  select * into u from private.kickers_umfrage where einmalig for share;
  if not found then return '{"stand":"zu"}'; end if;
  b:=private.kickers_stimmungsbild(jsonb_build_object('aktion','status','person',m,'pin',p->>'pin'));
  if b->>'stand' is distinct from 'fertig' then return b; end if;
  if u.stand<>'offen' or u.schliesst_am<=clock_timestamp() then
    return '{"stand":"fertig","gespeichert":false}';
  end if;
  select k.antwort into alt from private.kickers_umfrage_teilnahme k
  join public.schiedsrichter s on s.id=k.person
  where k.person=m and k.antwort is not null and s.aktiv and s.verein_id=u.verein;
  if alt is null then return '{"stand":"zu"}'; end if;
  if a='zeitstand' then
    return jsonb_build_object('stand','fertig','zeiten',jsonb_build_object(
      'konflikte',alt->'konflikte','tier',alt->'tier','start',alt->'start',
      'sperrzeiten',coalesce(alt->'sperrzeiten','{}'::jsonb)));
  end if;
  -- Der serverseitige Handler prüft Raster, Zeitgrenzen und Wochentage.
  -- Die Datenbank übernimmt nie andere Schlüssel aus dem Request.
  if jsonb_typeof(neu) is distinct from 'object'
      or jsonb_typeof(neu->'konflikte') is distinct from 'array'
      or jsonb_typeof(neu->'tier') is distinct from 'object'
      or jsonb_typeof(neu->'sperrzeiten') is distinct from 'object'
      or jsonb_typeof(neu->'start') is distinct from 'array'
      or octet_length(neu::text)>4096 then return '{"fehler":"eingabe"}'; end if;
  update private.kickers_umfrage_teilnahme k set antwort=k.antwort||jsonb_build_object(
    'konflikte',neu->'konflikte','tier',neu->'tier','start',neu->'start','sperrzeiten',neu->'sperrzeiten')
  where k.person=m and k.antwort is not null and (u.schliesst_am is null or u.schliesst_am>clock_timestamp())
  and exists (select 1 from public.schiedsrichter s where s.id=m and s.aktiv and s.verein_id=u.verein);
  return jsonb_build_object('stand','fertig','gespeichert',found);
end $$;
revoke all on function private.kickers_umfrage_zeiten(jsonb) from public,anon,authenticated,service_role;
grant execute on function private.kickers_umfrage_zeiten(jsonb) to service_role;
create function public.kickers_umfrage_zeiten_gateway(p jsonb) returns jsonb
language sql security invoker set search_path='' return private.kickers_umfrage_zeiten(p);
revoke all on function public.kickers_umfrage_zeiten_gateway(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.kickers_umfrage_zeiten_gateway(jsonb) to service_role;
