-- Servergestützte Wochenplanung; bestehende Runden ohne Zielgruppe bleiben vereinsintern.
create table private.szenencheck_wochenplanung (
  verein uuid not null references public.vereine(id) on delete cascade,
  woche date not null check (extract(isodow from woche)=1),
  revision bigint not null check (revision>0),
  entwurf jsonb not null,
  runde uuid unique references private.szenencheck_v2_runden(id) on delete set null,
  primary key (verein,woche)
);
create table private.szenencheck_verbindungen (
  quelle uuid not null references public.vereine(id) on delete cascade,
  ziel uuid not null references public.vereine(id) on delete cascade,
  erstellt timestamptz not null default now(),
  primary key (quelle,ziel),
  check (quelle<>ziel)
);
create index szenencheck_verbindungen_ziel_idx on private.szenencheck_verbindungen(ziel);
create table private.szenencheck_teilnahme_standard (
  verein uuid primary key references public.vereine(id) on delete cascade,
  gruppen jsonb not null
);
alter table private.szenencheck_wochenplanung enable row level security;
alter table private.szenencheck_verbindungen enable row level security;
alter table private.szenencheck_teilnahme_standard enable row level security;
revoke all on private.szenencheck_wochenplanung,private.szenencheck_verbindungen,private.szenencheck_teilnahme_standard
  from public,anon,authenticated,service_role;
alter table private.szenencheck_v2_runden add column zielgruppe jsonb
  check (zielgruppe is null or jsonb_typeof(zielgruppe)='array');

create function private.szenencheck_ziel_erlaubt(quellverein uuid,zielverein uuid)
returns boolean language sql stable set search_path='' as $$
  select quellverein=zielverein or exists (
    select 1 from private.szenencheck_verbindungen x where x.quelle=quellverein and x.ziel=zielverein
  )
$$;

create function private.szenencheck_zielgruppe_gueltig(quellverein uuid,regeln jsonb)
returns boolean language plpgsql stable set search_path='' as $$
declare g jsonb; ziel uuid; personen uuid[]; gesehen uuid[] := '{}';
begin
  if jsonb_typeof(regeln) is distinct from 'array' or jsonb_array_length(regeln)>20 then return false; end if;
  for g in select value from jsonb_array_elements(regeln) loop
    if jsonb_typeof(g) is distinct from 'object' or g-array['verein','alle','freigaben','sperren'] <> '{}'::jsonb
       or jsonb_typeof(g->'alle') is distinct from 'boolean'
       or jsonb_typeof(g->'freigaben') is distinct from 'array'
       or jsonb_typeof(g->'sperren') is distinct from 'array' then return false; end if;
    ziel:=(g->>'verein')::uuid;
    if ziel is null or ziel=any(gesehen) or not private.szenencheck_ziel_erlaubt(quellverein,ziel) then return false; end if;
    gesehen:=array_append(gesehen,ziel);
    if jsonb_array_length(g->'freigaben') + jsonb_array_length(g->'sperren')>300 then return false; end if;
    select coalesce(array_agg(value::uuid),'{}') into personen from jsonb_array_elements_text((g->'freigaben') || (g->'sperren'));
    if exists(select 1 from unnest(personen) e(id) where not exists(
      select 1 from public.schiedsrichter s where s.verein_id=ziel and s.id=e.id
    )) then return false; end if;
  end loop;
  return true;
exception when invalid_text_representation then return false;
end
$$;

create function private.szenencheck_teilnahme(quellverein uuid,regeln jsonb,personverein uuid,person uuid)
returns boolean language sql stable set search_path='' as $$
  select case when regeln is null then quellverein=personverein else
    private.szenencheck_ziel_erlaubt(quellverein,personverein) and exists (
      select 1 from jsonb_array_elements(regeln) g
      where (g->>'verein')::uuid=personverein
        and not exists(select 1 from jsonb_array_elements_text(g->'sperren') s(id) where s.id::uuid=person)
        and ((g->>'alle')::boolean or exists(select 1 from jsonb_array_elements_text(g->'freigaben') f(id) where f.id::uuid=person))
    ) end
$$;

create function private.szenencheck_test_sperre(regeln jsonb,personverein uuid,person uuid)
returns boolean language sql immutable set search_path='' as $$
  select exists (select 1 from jsonb_array_elements(regeln) g
    where (g->>'verein')::uuid=personverein
      and exists(select 1 from jsonb_array_elements_text(g->'sperren') s(id) where s.id::uuid=person))
$$;

create function private.szenencheck_ziel_vereine(quellverein uuid,regeln jsonb)
returns setof uuid language sql stable set search_path='' as $$
  select quellverein where regeln is null
  union
  select (g->>'verein')::uuid from jsonb_array_elements(regeln) g
  where ((g->>'alle')::boolean or jsonb_array_length(g->'freigaben')>0)
    and private.szenencheck_ziel_erlaubt(quellverein,(g->>'verein')::uuid)
$$;

create function private.szenencheck_teilnahmekollision(quellverein uuid,regeln jsonb,von timestamptz,bis timestamptz,ohne uuid)
returns boolean language plpgsql set search_path='' as $$
declare verein uuid;
begin
  for verein in select * from private.szenencheck_ziel_vereine(quellverein,regeln) v order by v loop
    perform pg_advisory_xact_lock(hashtextextended(verein::text,21404));
    if exists(select 1 from private.szenencheck_v2_runden q
       cross join lateral private.szenencheck_ziel_vereine(q.verein_id,q.zielgruppe) z(id)
       where z.id=verein and q.freigegeben and not q.zurueckgezogen and q.id is distinct from ohne
       and q.beginn<bis and q.schluss>von)
       or exists(select 1 from private.szenencheck_runden q where q.verein_id=verein
       and not q.zurueckgezogen and q.beginn<bis and q.schluss>von) then return true; end if;
  end loop;
  return false;
end
$$;

create function private.szenencheck_wochen_rpc(p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v uuid; anderes uuid; w date; akt text:=p->>'aktion'; r private.szenencheck_wochenplanung;
  e jsonb:=p->'entwurf'; regeln jsonb; rev bigint; vereine jsonb; standard jsonb;
  fremdpass text:=p->>'zielpasswort';
begin
  if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>330000
     or length(coalesce(p->>'passwort','')) not between 1 and 256
     or akt is null or akt not in ('lesen','speichern','verbinden','trennen','standard','teilnahme_runde') then
    raise exception 'Ungültige Anfrage' using errcode='22023';
  end if;
  v:=public.obmann_verein(p->>'passwort');
  if v is null then raise exception 'Ungültiger Zugang' using errcode='42501'; end if;
  w:=(p->>'woche')::date;
  if w is null or extract(isodow from w)<>1 or w<current_date-45 or w>current_date+105 then
    raise exception 'Ungültige Woche' using errcode='22023';
  end if;
  if akt='verbinden' then
    if length(coalesce(fremdpass,'')) not between 1 and 256 then raise exception 'Ungültiger Zugang' using errcode='42501'; end if;
    anderes:=public.obmann_verein(fremdpass);
    if anderes is null or anderes=v then raise exception 'Separater Zugang erforderlich' using errcode='42501'; end if;
    perform pg_advisory_xact_lock(21404,1);
    insert into private.szenencheck_verbindungen(quelle,ziel) values(v,anderes) on conflict do nothing;
  elsif akt='trennen' then
    anderes:=(p->>'zielverein')::uuid;
    perform pg_advisory_xact_lock(21404,1);
    delete from private.szenencheck_verbindungen where quelle=v and ziel=anderes;
  elsif akt='standard' then
    regeln:=p->'vorgabe';
    if not private.szenencheck_zielgruppe_gueltig(v,regeln) then raise exception 'Ungültige Teilnahme' using errcode='42501'; end if;
    insert into private.szenencheck_teilnahme_standard(verein,gruppen) values(v,regeln)
      on conflict (verein) do update set gruppen=excluded.gruppen;
  elsif akt='teilnahme_runde' then
    regeln:=p->'vorgabe';
    if not private.szenencheck_zielgruppe_gueltig(v,regeln) then raise exception 'Ungültige Teilnahme' using errcode='42501'; end if;
    perform pg_advisory_xact_lock(21404,1);
    perform pg_advisory_xact_lock(hashtextextended(v::text,21404));
    declare
      q private.szenencheck_v2_runden;
    begin
      select * into q from private.szenencheck_v2_runden t
        where t.verein_id=v and t.id=(p->>'runde')::uuid and not t.zurueckgezogen for update;
      if not found or q.schluss<=clock_timestamp() then raise exception 'Runde nicht verfügbar' using errcode='55000'; end if;
      if q.freigegeben and private.szenencheck_teilnahmekollision(v,regeln,q.beginn,q.schluss,q.id) then
        raise exception 'Teilnahme überschneidet sich' using errcode='23P01';
      end if;
      update private.szenencheck_v2_runden set zielgruppe=regeln where id=q.id;
    end;
  elsif akt='speichern' then
    rev:=(p->>'revision')::bigint;
    if rev is null or rev<0 or jsonb_typeof(e) is distinct from 'object'
       or e->'version' is distinct from '1'::jsonb
       or jsonb_typeof(e->'szenen') is distinct from 'array'
       or jsonb_array_length(e->'szenen')>30 or jsonb_typeof(e->'titel') is distinct from 'string'
       or length(e->>'titel')>140 or e ? 'serverRundenID' then
      raise exception 'Ungültige Wochenplanung' using errcode='22023';
    end if;
    if e ? 'zielgruppe' and not private.szenencheck_zielgruppe_gueltig(v,e->'zielgruppe') then
      raise exception 'Ungültige Teilnahme' using errcode='42501';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(v::text,21404));
    select * into r from private.szenencheck_wochenplanung q where q.verein=v and q.woche=w for update;
    if r.runde is not null then raise exception 'Feste Fassung' using errcode='55000'; end if;
    if coalesce(r.revision,0)<>rev then raise exception 'Konflikt' using errcode='40001'; end if;
    insert into private.szenencheck_wochenplanung(verein,woche,revision,entwurf) values(v,w,rev+1,e)
      on conflict (verein,woche) do update set revision=excluded.revision,entwurf=excluded.entwurf;
  end if;
  select * into r from private.szenencheck_wochenplanung q where q.verein=v and q.woche=w;
  select coalesce(jsonb_agg(g),'[]') into standard from private.szenencheck_teilnahme_standard q
    cross join lateral jsonb_array_elements(q.gruppen) g
    where q.verein=v and private.szenencheck_ziel_erlaubt(v,(g->>'verein')::uuid);
  if not exists(select 1 from private.szenencheck_teilnahme_standard q where q.verein=v) then standard:=null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',z.id,'name',z.name,'mitglieder',
    (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'extern',s.verein_id<>v) order by s.name),'[]')
     from public.schiedsrichter s where s.verein_id=z.id and s.aktiv)) order by z.id<>v,z.name),'[]')
    into vereine from public.vereine z where private.szenencheck_ziel_erlaubt(v,z.id);
  return jsonb_build_object('revision',coalesce(r.revision,0),'entwurf',r.entwurf,'runde',r.runde,'vereine',vereine,'vorgabe',standard);
end
$$;

revoke all on function private.szenencheck_ziel_erlaubt(uuid,uuid),
  private.szenencheck_zielgruppe_gueltig(uuid,jsonb),private.szenencheck_teilnahme(uuid,jsonb,uuid,uuid),
  private.szenencheck_test_sperre(jsonb,uuid,uuid),private.szenencheck_ziel_vereine(uuid,jsonb),
  private.szenencheck_teilnahmekollision(uuid,jsonb,timestamptz,timestamptz,uuid),
  private.szenencheck_wochen_rpc(jsonb) from public,anon,authenticated,service_role;
grant execute on function private.szenencheck_wochen_rpc(jsonb) to anon,authenticated;
create function public.obmann_szenencheck_planung(p jsonb) returns jsonb
language sql security invoker set search_path='' return private.szenencheck_wochen_rpc(p);
revoke all on function public.obmann_szenencheck_planung(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.obmann_szenencheck_planung(jsonb) to anon,authenticated;

create or replace function private.szenencheck_v2(p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  a text:=p->>'aktion'; v uuid; testv uuid; m uuid; r private.szenencheck_v2_runden;
  f private.szenencheck_versuche; t timestamptz; von timestamptz; bis timestamptz; loesung timestamptz;
  testmodus boolean:=false; automatisch boolean; ids uuid[];
  sz jsonb; antwort jsonb:=p->'antwort'; daten jsonb; stimmen jsonb; recap jsonb; archiv jsonb; vorschauen jsonb;
  phase text; explizit boolean:=p ? 'runde'; angefragt uuid:=(p->>'runde')::uuid;
  w date; plan private.szenencheck_wochenplanung; wahlen jsonb;
  neuPlan boolean:=a='v2-wochenplanen';
  deny constant jsonb:='{"fehler":"zugang"}';
begin
  if neuPlan then a:='v2-planen'; end if;
  if a in ('v2-planen','v2-verwaltung','v2-upload','v2-freigeben','v2-pause','v2-einordnen','v2-zurueckziehen') then
    begin v:=public.obmann_verein(p->>'passwort'); exception when raise_exception then return deny; end;
    if v is null then return deny; end if;
    if a in ('v2-verwaltung','v2-planen') and p ? 'testpasswort' then
      begin testv:=public.obmann_verein(p->>'testpasswort'); exception when raise_exception then return deny; end;
      if testv is null then return deny; end if;
      if testv=v then testv:=null; end if;
    end if;
    if a='v2-upload' then return jsonb_build_object('verein',v); end if;
    if a='v2-verwaltung' then
      select jsonb_agg(to_jsonb(x) order by x.erstellt desc) into daten from (
        select id,titel,beginn,schluss,aufloesung,freigegeben,pausiert,typ,erstellt,zielgruppe,
          (select jsonb_agg(jsonb_build_object('id',e->>'id','titel',e->>'titel',
             'text',coalesce(q.einordnungen->(e->>'id')->>'text',e->>'feld',''),
             'quelle',q.einordnungen->(e->>'id')->>'quelle') order by ord)
           from jsonb_array_elements(q.szenen) with ordinality as s(e,ord)) as einordnungen
        from private.szenencheck_v2_runden q where q.verein_id=v and not q.zurueckgezogen
        order by q.erstellt desc limit 60
      ) x;
      return jsonb_build_object('runden',coalesce(daten,'[]'::jsonb),'tester',
        coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'extern',s.verein_id<>v) order by s.verein_id<>v,s.name)
          from public.schiedsrichter s where s.aktiv and s.verein_id in (v,testv)),'[]'::jsonb));
    end if;
    if a in ('v2-planen','v2-freigeben') then perform pg_advisory_xact_lock(21404,1); end if;
    perform pg_advisory_xact_lock(hashtextextended(v::text,21404));
    t:=clock_timestamp();
    if a='v2-planen' then
      if neuPlan then
        w:=(p->>'woche')::date;
        select * into plan from private.szenencheck_wochenplanung d where d.verein=v and d.woche=w for update;
        if not found or plan.revision is distinct from (p->>'revision')::bigint then return '{"fehler":"planung_konflikt"}'; end if;
        if plan.runde is not null then return '{"fehler":"fest"}'; end if;
        wahlen:=plan.entwurf->'zielgruppe';
        if wahlen is null then select d.gruppen into wahlen from private.szenencheck_teilnahme_standard d where d.verein=v; end if;
        if wahlen is not null and (not private.szenencheck_zielgruppe_gueltig(v,wahlen)
           or not exists(select 1 from private.szenencheck_ziel_vereine(v,wahlen))) then return '{"fehler":"teilnahme"}'; end if;
      end if;
      von:=(p->>'beginn')::timestamptz; bis:=(p->>'schluss')::timestamptz;
      loesung:=(p->>'aufloesung')::timestamptz;
      automatisch:=coalesce((p->>'freigabe')::boolean,false);
      if automatisch then von:=greatest(von,t); end if;
      if bis<=greatest(von,t) or (loesung is not null and loesung<bis)
        or ((p->>'vorschau')::timestamptz>von) then return '{"fehler":"zeit"}'; end if;
      select coalesce(array_agg(distinct id),'{}') into ids from
        (select value::uuid id from jsonb_array_elements_text(coalesce(p->'tester','[]'))) x;
      -- Foreign testers need a second, separately authenticated organizer context.
      if exists(select 1 from unnest(ids) i(id) where not exists(select 1 from public.schiedsrichter s
        where s.id=i.id and s.aktiv and s.verein_id in (v,testv))) then return '{"fehler":"tester"}'; end if;
      if automatisch and private.szenencheck_teilnahmekollision(v,wahlen,von,bis,null) then return '{"fehler":"ueberschneidung"}'; end if;
      for sz in select value from jsonb_array_elements(p->'szenen') loop
        if sz ? 'datei' and (sz->>'datei' not like v::text || '/%' or not exists(
          select 1 from storage.objects o where o.bucket_id='szenencheck-clips' and o.name=sz->>'datei'))
          then return '{"fehler":"clip"}'; end if;
      end loop;
      insert into private.szenencheck_v2_runden(verein_id,titel,typ,szenen,tester,testverein,vorschau,beginn,schluss,aufloesung,freigegeben,zielgruppe)
        values(v,p->>'titel',p->>'typ',p->'szenen',ids,testv,(p->>'vorschau')::timestamptz,von,bis,loesung,automatisch,wahlen)
        returning * into r;
      if neuPlan then
        update private.szenencheck_wochenplanung d set runde=r.id,revision=d.revision+1
          where d.verein=v and d.woche=w;
      end if;
      return jsonb_build_object('id',r.id);
    end if;
    select * into r from private.szenencheck_v2_runden q where q.id=angefragt and q.verein_id=v
      and not q.zurueckgezogen for update;
    if not found then return '{"fehler":"runde"}'; end if;
    if a='v2-freigeben' then
      if r.freigegeben then return '{"fehler":"fest"}'; end if;
      von:=case when (p->>'sofort')::boolean then t else greatest(t,coalesce((p->>'beginn')::timestamptz,r.beginn)) end;
      bis:=coalesce((p->>'schluss')::timestamptz,r.schluss);
      loesung:=case when p ? 'schluss' then (p->>'aufloesung')::timestamptz else r.aufloesung end;
      if bis<=von or loesung<bis or r.vorschau>von then return '{"fehler":"zeit"}'; end if;
      if r.zielgruppe is not null and (not private.szenencheck_zielgruppe_gueltig(v,r.zielgruppe)
        or not exists(select 1 from private.szenencheck_ziel_vereine(v,r.zielgruppe))) then return '{"fehler":"teilnahme"}'; end if;
      if private.szenencheck_teilnahmekollision(v,r.zielgruppe,von,bis,r.id) then return '{"fehler":"ueberschneidung"}'; end if;
      update private.szenencheck_v2_runden set freigegeben=true,beginn=von,schluss=bis,aufloesung=loesung where id=r.id;
    elsif a='v2-pause' then
      if t>=r.schluss then return '{"fehler":"geschlossen"}'; end if;
      update private.szenencheck_v2_runden set pausiert=(p->>'pausiert')::boolean where id=r.id;
    elsif a='v2-zurueckziehen' then
      update private.szenencheck_v2_runden set zurueckgezogen=true where id=r.id;
      update private.szenencheck_wochenplanung d set runde=null,revision=d.revision+1
        where d.verein=v and d.runde=r.id;
    elsif a='v2-einordnen' then
      if not r.freigegeben or t<r.schluss then return '{"fehler":"noch_offen"}'; end if;
      if r.aufloesung is not null and r.aufloesung<=t then return '{"fehler":"fest"}'; end if;
      if exists(select 1 from jsonb_object_keys(p->'einordnungen') k
        where not exists(select 1 from jsonb_array_elements(r.szenen) e where e->>'id'=k))
        then return '{"fehler":"runde"}'; end if;
      update private.szenencheck_v2_runden set einordnungen=p->'einordnungen',
        aufloesung=case when (p->>'sofort')::boolean then t else aufloesung end where id=r.id;
    end if;
    return '{"ok":true}';
  end if;

  if a not in ('v2-laden','v2-stimme','v2-video') then return '{"fehler":"anfrage"}'; end if;
  m:=(p->>'person')::uuid;
  if not exists(select 1 from public.schiedsrichter s where s.id=m and s.aktiv) then return deny; end if;
  insert into private.szenencheck_versuche(person) values(m) on conflict do nothing;
  select * into f from private.szenencheck_versuche where person=m for update;
  t:=clock_timestamp();
  if f.seit<=t-interval '15 minutes' then f.seit:=t; f.anzahl:=0; end if;
  if f.anzahl>=5 then return '{"fehler":"warte"}'; end if;
  begin v:=public.schiri_pin_pruefen(m,p->>'pin'); exception when raise_exception then v:=null; end;
  if v is null or not exists(select 1 from public.schiedsrichter s where s.id=m and s.aktiv and s.verein_id=v)
    then update private.szenencheck_versuche set seit=f.seit,anzahl=f.anzahl+1 where person=m; return deny; end if;
  update private.szenencheck_versuche set seit=t,anzahl=0 where person=m and anzahl<>0;

  if a='v2-laden' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.beginn),'[]'::jsonb) into vorschauen from (
      select id,titel,beginn from private.szenencheck_v2_runden q where v in (q.verein_id,q.testverein) and not q.zurueckgezogen
        and q.tester @> array[m] and not private.szenencheck_test_sperre(q.zielgruppe,v,m) and q.vorschau<=t and q.schluss>t and (not q.freigegeben or q.beginn>t)
        order by q.beginn limit 12
    ) x;
    select coalesce(jsonb_agg(to_jsonb(x) order by x.beginn desc),'[]'::jsonb) into archiv from (
      select id,titel,beginn from private.szenencheck_v2_runden q where private.szenencheck_teilnahme(q.verein_id,q.zielgruppe,v,m) and freigegeben
        and not zurueckgezogen and aufloesung<=t order by beginn desc limit 12
    ) x;
  end if;
  if a='v2-laden' and not explizit then
    select * into r from private.szenencheck_v2_runden q where private.szenencheck_teilnahme(q.verein_id,q.zielgruppe,v,m) and q.freigegeben and not q.zurueckgezogen
      and q.beginn<=t and q.schluss>t order by q.beginn desc limit 1;
    if not found and jsonb_array_length(vorschauen)=0 and exists(select 1 from private.szenencheck_runden q where q.verein_id=v
      and not q.zurueckgezogen and q.beginn<=t and q.schluss>t) then return '{"phase":"pilot"}'; end if;
    if r.id is null then
      select * into r from private.szenencheck_v2_runden q where v in (q.verein_id,q.testverein) and not q.zurueckgezogen
        and q.tester @> array[m] and not private.szenencheck_test_sperre(q.zielgruppe,v,m) and q.vorschau<=t and q.schluss>t and (not q.freigegeben or q.beginn>t)
        order by q.vorschau desc limit 1;
    end if;
    if r.id is null then
      select * into r from private.szenencheck_v2_runden q where private.szenencheck_teilnahme(q.verein_id,q.zielgruppe,v,m) and q.freigegeben and not q.zurueckgezogen
        order by (q.beginn<=t) desc,
          case when q.beginn>t then q.beginn end asc, q.beginn desc limit 1;
    end if;
    if r.id is null then
      if exists(select 1 from private.szenencheck_runden q where q.verein_id=v and not q.zurueckgezogen)
        then return '{"phase":"pilot"}'; end if;
      return '{"phase":"leer"}';
    end if;
  else
    select * into r from private.szenencheck_v2_runden q where q.id=angefragt and not q.zurueckgezogen
      and ((q.freigegeben and q.beginn<=t and private.szenencheck_teilnahme(q.verein_id,q.zielgruppe,v,m))
        or (v in (q.verein_id,q.testverein) and q.tester @> array[m] and (not q.freigegeben or q.beginn>t)))
      for share;
    if not found then return '{"fehler":"runde"}'; end if;
    t:=clock_timestamp();
  end if;
  testmodus:=not (r.freigegeben and r.beginn<=t);
  if not testmodus and not private.szenencheck_teilnahme(r.verein_id,r.zielgruppe,v,m) then return '{"fehler":"runde"}'; end if;
  if testmodus and not coalesce(r.tester @> array[m] and not private.szenencheck_test_sperre(r.zielgruppe,v,m)
    and r.vorschau<=t and r.schluss>t,false) then
    if a='v2-laden' and not explizit and r.freigegeben
      then return jsonb_build_object('phase','geplant','beginn',r.beginn,'archiv',archiv,'vorschauen',vorschauen); end if;
    return '{"fehler":"runde"}';
  end if;
  phase:=case when r.pausiert and t<r.schluss then 'pausiert' when testmodus then 'test'
    when t<r.schluss then 'offen' when r.aufloesung<=t then 'recap' else 'geschlossen' end;
  if phase='pausiert' or phase='geschlossen' then
    if a='v2-laden' then
      return jsonb_build_object('phase',phase,'id',r.id,'schluss',r.schluss,'aufloesung',r.aufloesung,'archiv',archiv,'vorschauen',vorschauen);
    end if;
    return '{"fehler":"geschlossen"}';
  end if;
  if a='v2-laden' then
    select jsonb_agg((e-'datei'-'feld') || jsonb_build_object('privat',e ? 'datei') ||
      case when phase='recap' then jsonb_build_object('feld',coalesce(r.einordnungen->(e->>'id')->>'text',e->>'feld'),
        'quelle',r.einordnungen->(e->>'id')->>'quelle') else '{}'::jsonb end order by ord)
      into daten from jsonb_array_elements(r.szenen) with ordinality as s(e,ord);
    select jsonb_object_agg(s.szene,s.antwort) into stimmen from private.szenencheck_v2_stimmen s
      where s.runde=r.id and s.person=m and s.test=testmodus;
    if phase='recap' then
      select jsonb_object_agg(q.szene,q.werte) into recap from (
        select s.szene,jsonb_agg(jsonb_build_object('antwort',s.wert,'anzahl',s.n) order by s.n desc,s.wert) werte
        from (select z.szene,z.antwort-'text' wert,count(*) n from private.szenencheck_v2_stimmen z
          where z.runde=r.id and not z.test group by 1,2) s group by s.szene) q;
    end if;
    return jsonb_build_object('phase',phase,'id',r.id,'titel',r.titel,'typ',r.typ,'schluss',r.schluss,
      'szenen',daten,'stimmen',coalesce(stimmen,'{}'::jsonb),'recap',coalesce(recap,'{}'::jsonb),'archiv',archiv,'vorschauen',vorschauen);
  end if;
  select e into sz from jsonb_array_elements(r.szenen) s(e) where e->>'id'=p->>'szene';
  if not found then return '{"fehler":"runde"}'; end if;
  if a='v2-video' then
    if not (sz ? 'datei') then return '{"fehler":"clip"}'; end if;
    return jsonb_build_object('pfad',sz->>'datei');
  end if;
  if phase not in ('test','offen') then return '{"fehler":"geschlossen"}'; end if;
  -- A stale preview form must never become an official ballot, or vice versa.
  if (p->>'test')::boolean is distinct from testmodus then return '{"fehler":"phase"}'; end if;
  if not coalesce(antwort='{"enthaltung":true}'::jsonb or (case sz->>'art'
    when 'pfiff' then antwort->>'pfiff' in ('foul','weiterspielen') and antwort=jsonb_build_object('pfiff',antwort->>'pfiff')
    when 'karte' then antwort->>'karte' in ('keine','gelb','gelb_rot','rot') and antwort=jsonb_build_object('karte',antwort->>'karte')
    when 'detail' then antwort->>'pfiff' in ('foul','weiterspielen') and antwort->>'karte' in ('keine','gelb','gelb_rot','rot')
      and antwort=jsonb_build_object('pfiff',antwort->>'pfiff','karte',antwort->>'karte')
    when 'multipleChoice' then (sz->'optionen') ? (antwort->>'wahl') and antwort=jsonb_build_object('wahl',antwort->>'wahl')
    when 'freitext' then length(btrim(antwort->>'text')) between 1 and 1200 and antwort=jsonb_build_object('text',antwort->>'text')
    else false end),false) then return '{"fehler":"antwort"}'; end if;
  insert into private.szenencheck_v2_stimmen(runde,test,szene,person,antwort) values(r.id,testmodus,(p->>'szene')::uuid,m,antwort)
    on conflict(runde,test,szene,person) do update set antwort=excluded.antwort;
  return '{"ok":true}';
end;
$$;

-- Auch ein alter Pilot darf nicht parallel zu einer für diesen Verein
-- freigegebenen neuen Runde gestartet werden.
create or replace function private.szenencheck_pilot_kollision()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.verein_id::text,21404));
  if exists(select 1 from private.szenencheck_v2_runden q
    cross join lateral private.szenencheck_ziel_vereine(q.verein_id,q.zielgruppe) z(id)
    where z.id=new.verein_id and q.freigegeben and not q.zurueckgezogen
      and q.beginn<new.schluss and q.schluss>new.beginn)
    then raise exception using message='szenencheck overlap',errcode='23P01'; end if;
  return new;
end;
$$;
