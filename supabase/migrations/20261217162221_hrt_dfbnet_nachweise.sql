-- Eine HRT-Ausgabe = höchstens ein Fortbildungstermin. Punkte selbst bleiben
-- im bestehenden DFBnet-Nachweis mit Korrekturverlauf und Versionsschutz.
create table private.hausregeltest_fortbildung (
  test_id uuid primary key references private.hausregeltests(id) on delete restrict,
  termin_id uuid not null unique references public.termine(id) on delete restrict
);
alter table private.hausregeltest_fortbildung enable row level security;
revoke all on private.hausregeltest_fortbildung from public,anon,authenticated;

create function private.hrt_fortbildung_datum(p_bis timestamptz) returns date
language sql immutable set search_path = '' as $$
  select ((p_bis-interval '1 microsecond') at time zone 'Europe/Berlin')::date;
$$;
create function private.hrt_fortbildung_saison(p_tag date) returns text
language sql immutable set search_path = '' as $$
  select y::text||'/'||right((y+1)::text,2)
    from (select extract(year from p_tag)::integer - case when extract(month from p_tag)<7 then 1 else 0 end y) q;
$$;
revoke all on function private.hrt_fortbildung_datum(timestamptz),private.hrt_fortbildung_saison(date) from public,anon,authenticated;

create function public.obmann_hrt_punkte_liste(p_passwort text,p_saison text default null) returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'titel',t.titel,'datum',d.tag,
    'saison',s.saison,'termin_id',m.termin_id) order by d.tag desc,t.id),'[]'::jsonb)
  from private.hausregeltests t cross join lateral (select private.hrt_fortbildung_datum(t.abgabe_bis) tag) d
    cross join lateral (select private.hrt_fortbildung_saison(d.tag) saison) s
    left join private.hausregeltest_fortbildung m on m.test_id=t.id
  where t.verein_id=public.obmann_verein(p_passwort) and (p_saison is null or s.saison=p_saison);
$$;

create function public.obmann_hrt_punkte_oeffnen(p_passwort text,p_test_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort); t private.hausregeltests%rowtype;
  f uuid; kandidat uuid[]; tag date; anfang date; saison text;
begin
  select * into t from private.hausregeltests where id=p_test_id and verein_id=v for update;
  if not found then raise exception 'Hausregeltest nicht im eigenen Verein gefunden.'; end if;
  select termin_id into f from private.hausregeltest_fortbildung where test_id=t.id;
  if found then return f; end if;
  tag:=private.hrt_fortbildung_datum(t.abgabe_bis);
  saison:=private.hrt_fortbildung_saison(tag);
  perform pg_advisory_xact_lock(hashtextextended('hrt-fortbildung/'||v::text||'/'||saison,0));
  anfang:=greatest(make_date(left(saison,4)::integer,7,1),least(tag,(t.vorbereitung_bis at time zone 'Europe/Berlin')::date));
  select array_agg(x.id) into kandidat from public.termine x
    where x.verein_id=v and x.punkte_art='hrt' and x.punkte_saison=saison and x.datum=tag
      and not exists(select from private.hausregeltest_fortbildung m where m.termin_id=x.id);
  if coalesce(cardinality(kandidat),0)>0 then
    if cardinality(kandidat)<>1 or not exists(select from public.termine x
       where x.id=kandidat[1] and lower(btrim(x.titel))=lower(btrim(t.titel))) then
      raise exception 'Für diesen Abgabetag gibt es bereits einen Hausregeltest-Termin mit anderer Bezeichnung. Bitte den vorhandenen Nachweis in der Saisonübersicht prüfen.';
    end if;
    f:=kandidat[1];
  else
    insert into public.fortbildung_saisons(verein_id,saison) values(v,saison) on conflict do nothing;
    insert into public.termine(verein_id,titel,datum,art,sichtbarkeit,oeffentlich,pflicht,rueckmeldung_erforderlich,
      erinnerung_modus,veranstalter,punkte_saison,punkte_art,zeitraum_von)
    values(v,t.titel,tag,'hausregeltest','nur_app',false,false,false,'aus','verein',saison,'hrt',anfang)
    returning id into f;
  end if;
  insert into private.hausregeltest_fortbildung(test_id,termin_id) values(t.id,f);
  return f;
end $$;

-- Nur IDs ausgeben: der Entwurfs-/Antwortinhalt gehört nicht zum Nachweis.
create function public.obmann_hrt_punkte_hinweise(p_passwort text,p_test_id uuid) returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(s.id order by s.id),'[]'::jsonb)
  from private.hausregeltests t join private.hausregeltest_antworten a on a.test_id=t.id
    join public.schiedsrichter s on s.id=a.schiedsrichter_id and s.verein_id=t.verein_id
  where t.id=p_test_id and t.verein_id=public.obmann_verein(p_passwort)
    and not coalesce(s.ist_test,false) and jsonb_typeof(a.bestaetigt)='object';
$$;

revoke all on function public.obmann_hrt_punkte_liste(text,text),public.obmann_hrt_punkte_oeffnen(text,uuid),
  public.obmann_hrt_punkte_hinweise(text,uuid) from public,anon,authenticated;
grant execute on function public.obmann_hrt_punkte_liste(text,text),public.obmann_hrt_punkte_oeffnen(text,uuid),
  public.obmann_hrt_punkte_hinweise(text,uuid) to anon,authenticated;
notify pgrst,'reload schema';
