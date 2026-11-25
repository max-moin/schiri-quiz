-- Benötigt termin_absage und verwendet den bestehenden Obmann-Vereinszugang.
-- Der unabhängige Zugriff auf Umfragen hat eine eigene Migration.
create function private.obmann_termin_absagen(p_passwort text,p_termin_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare v_verein uuid:=public.obmann_verein(p_passwort); v_zeit timestamptz;
begin
  update public.termine t set abgesagt_am=clock_timestamp()
    where t.id=p_termin_id and t.verein_id=v_verein and t.abgesagt_am is null
      and t.art<>'hausregeltest' and public.termin_ende_zeitpunkt(t.datum,t.beginn_zeit,t.ende_zeit)>clock_timestamp()
    returning t.abgesagt_am into v_zeit;
  if v_zeit is null then
    select t.abgesagt_am into v_zeit from public.termine t where t.id=p_termin_id and t.verein_id=v_verein;
  end if;
  if v_zeit is null then
    raise exception 'Kein absagbarer fester Termin für diesen Verein.' using errcode='22023';
  end if;
  return v_zeit::text;
end $$;
revoke all on function private.obmann_termin_absagen(text,uuid) from public,anon,authenticated;
grant execute on function private.obmann_termin_absagen(text,uuid) to anon,authenticated;
create function public.obmann_termin_absagen(p_passwort text,p_termin_id uuid) returns text
language sql security invoker set search_path='' return private.obmann_termin_absagen(p_passwort,p_termin_id);
revoke all on function public.obmann_termin_absagen(text,uuid) from public,anon,authenticated;
grant execute on function public.obmann_termin_absagen(text,uuid) to anon,authenticated;

-- Additives JSON-Feld: bisherige App-DTOs und Berechtigungen bleiben gültig.
create or replace function public.obmann_termine_mit_fortbildung(p_passwort text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_verein uuid:=public.obmann_verein(p_passwort);
begin
 return coalesce((select jsonb_agg(to_jsonb(x)||jsonb_build_object(
 'punkte_saison',t.punkte_saison,'punkte_art',t.punkte_art,'zeitraum_von',t.zeitraum_von,'abgesagt_am',t.abgesagt_am,
 'unsicher',case when t.rueckmeldung_erforderlich then u.anzahl else 0 end) order by x.datum,x.beginn_zeit)
 from public.obmann_termine_mit_stand(p_passwort) x join public.termine t on t.id=x.id and t.verein_id=v_verein
 left join lateral(select count(*) as anzahl from public.termin_rueckmeldungen r
 join public.schiedsrichter s on s.id=r.schiedsrichter_id
 where r.termin_id=t.id and r.status='unsicher' and s.verein_id=v_verein and s.aktiv and not s.ist_test) u on true),'[]'::jsonb);
end $$;
