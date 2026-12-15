-- Zeitfenster für Entscheiden. Bestehende Runden ohne Enddatum behalten ihren bisherigen Rückblick.
alter table private.szenencheck_v2_runden add column auswertung_bis timestamptz
  check (auswertung_bis is null or (aufloesung is not null and auswertung_bis > aufloesung)),
  add column namen_anzeigen boolean not null default false
  check (not namen_anzeigen or auswertung_bis is not null);

create function private.szenencheck_rekap_zahlen(runde_id uuid) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_object_agg(q.szene,q.werte),'{}'::jsonb) from (
    select s.szene,jsonb_agg(jsonb_build_object('antwort',s.wert,'anzahl',s.n) order by s.n desc,s.wert) werte
    from (select z.szene,z.antwort-'text' wert,count(*) n from private.szenencheck_v2_stimmen z
      where z.runde=runde_id and not z.test group by 1,2) s group by s.szene) q;
$$;

create function private.szenencheck_rekap_namen(
  r private.szenencheck_v2_runden, mit_freitext boolean
) returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
     'name',s.name,'szene',z.szene,'antwort',case when mit_freitext then z.antwort else z.antwort-'text' end)
     || case when mit_freitext then jsonb_build_object('id',s.id::text || ':' || z.szene::text) else '{}'::jsonb end
     order by s.name,z.szene,s.id),'[]'::jsonb)
  from private.szenencheck_v2_stimmen z join public.schiedsrichter s on s.id=z.person
  where z.runde=r.id and not z.test and s.verein_id=r.verein_id
    and private.szenencheck_teilnahme(r.verein_id,r.zielgruppe,s.verein_id,s.id);
$$;
revoke all on function private.szenencheck_rekap_zahlen(uuid) from public;
revoke all on function private.szenencheck_rekap_namen(private.szenencheck_v2_runden,boolean) from public;

create or replace function private.szenencheck_v2(p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  a text:=p->>'aktion'; v uuid; testv uuid; m uuid; r private.szenencheck_v2_runden;
  f private.szenencheck_versuche; t timestamptz; von timestamptz; bis timestamptz; loesung timestamptz;
  testmodus boolean:=false; automatisch boolean; ids uuid[];
  sz jsonb; antwort jsonb:=p->'antwort'; daten jsonb; stimmen jsonb; recap jsonb; archiv jsonb; vorschauen jsonb;
  aus_bis timestamptz; namen_sichtbar boolean; phase text; explizit boolean:=p ? 'runde'; angefragt uuid:=(p->>'runde')::uuid;
  w date; plan private.szenencheck_wochenplanung; wahlen jsonb;
  neuPlan boolean:=a='v2-wochenplanen';
  deny constant jsonb:='{"fehler":"zugang"}';
begin
  if neuPlan then a:='v2-planen'; end if;
  if a in ('v2-planen','v2-verwaltung','v2-upload','v2-freigeben','v2-pause','v2-einordnen','v2-zurueckziehen','v2-zeitfenster','v2-einzelantworten') then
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
        select id,titel,beginn,schluss,aufloesung,auswertung_bis,namen_anzeigen,freigegeben,pausiert,typ,erstellt,zielgruppe,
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
    if a in ('v2-planen','v2-freigeben','v2-zeitfenster') then perform pg_advisory_xact_lock(21404,1); end if;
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
      aus_bis:=(p->>'auswertung_bis')::timestamptz;
      namen_sichtbar:=coalesce((p->>'namen_anzeigen')::boolean,false);
      automatisch:=coalesce((p->>'freigabe')::boolean,false);
      if automatisch then von:=greatest(von,t); end if;
      if bis<=greatest(von,t) or (loesung is not null and loesung<bis)
        or (aus_bis is not null and (loesung is null or aus_bis<=loesung))
        or (namen_sichtbar and aus_bis is null)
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
      insert into private.szenencheck_v2_runden(verein_id,titel,typ,szenen,tester,testverein,vorschau,beginn,schluss,aufloesung,auswertung_bis,namen_anzeigen,freigegeben,zielgruppe)
        values(v,p->>'titel',p->>'typ',p->'szenen',ids,testv,(p->>'vorschau')::timestamptz,von,bis,loesung,aus_bis,namen_sichtbar,automatisch,wahlen)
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
    if a='v2-einzelantworten' then
      if not r.freigegeben or r.auswertung_bis is null or not coalesce(r.aufloesung<=t and t<r.auswertung_bis,false)
      then return '{"fehler":"auswertung_zu"}'; end if;
      return jsonb_build_object('auswertung_bis',r.auswertung_bis,
        'einzelantworten',private.szenencheck_rekap_namen(r,true),'recap',private.szenencheck_rekap_zahlen(r.id));
    elsif a='v2-zeitfenster' then
      von:=(p->>'beginn')::timestamptz; bis:=(p->>'schluss')::timestamptz;
      loesung:=(p->>'aufloesung')::timestamptz; aus_bis:=(p->>'auswertung_bis')::timestamptz;
      namen_sichtbar:=coalesce((p->>'namen_anzeigen')::boolean,r.namen_anzeigen);
      if r.freigegeben and r.beginn<=t and namen_sichtbar and not r.namen_anzeigen
      then return '{"fehler":"namen_fest"}'; end if;
      -- App-Zeitfelder übertragen sekundengenau; alte Live-Starts können Sekundenbruchteile enthalten.
      if von=date_trunc('second',r.beginn) then von:=r.beginn; end if;
      if bis=date_trunc('second',r.schluss) then bis:=r.schluss; end if;
      if loesung=date_trunc('second',r.aufloesung) then loesung:=r.aufloesung; end if;
      if von is null or bis is null or loesung is null or aus_bis is null
         or bis<=von or loesung<bis or aus_bis<=greatest(loesung,t) or r.vorschau>von
         or (r.auswertung_bis is not null and r.auswertung_bis<=t)
         or (von<t and (not r.freigegeben or r.beginn is distinct from von))
         or (r.freigegeben and r.beginn<=t and von is distinct from r.beginn)
         or (r.freigegeben and (r.schluss<=t or bis<=t) and bis is distinct from r.schluss)
         or (r.freigegeben and r.aufloesung<=t and loesung is distinct from r.aufloesung)
         or (loesung<t and loesung is distinct from r.aufloesung)
      then return '{"fehler":"zeit"}'; end if;
      if r.freigegeben and (r.beginn,r.schluss) is distinct from (von,bis)
         and private.szenencheck_teilnahmekollision(v,r.zielgruppe,von,bis,r.id)
      then return '{"fehler":"ueberschneidung"}'; end if;
      update private.szenencheck_v2_runden set beginn=von,schluss=bis,aufloesung=loesung,auswertung_bis=aus_bis,namen_anzeigen=namen_sichtbar where id=r.id;
    elsif a='v2-freigeben' then
      if r.freigegeben then return '{"fehler":"fest"}'; end if;
      von:=case when (p->>'sofort')::boolean then t else greatest(t,coalesce((p->>'beginn')::timestamptz,r.beginn)) end;
      bis:=coalesce((p->>'schluss')::timestamptz,r.schluss);
      loesung:=case when p ? 'schluss' then (p->>'aufloesung')::timestamptz else r.aufloesung end;
      aus_bis:=case when p ? 'auswertung_bis' then (p->>'auswertung_bis')::timestamptz else r.auswertung_bis end;
      namen_sichtbar:=coalesce((p->>'namen_anzeigen')::boolean,r.namen_anzeigen);
      if bis<=von or loesung<bis or r.vorschau>von or (aus_bis is not null and (loesung is null or aus_bis<=loesung))
        or (namen_sichtbar and aus_bis is null) then return '{"fehler":"zeit"}'; end if;
      if r.zielgruppe is not null and (not private.szenencheck_zielgruppe_gueltig(v,r.zielgruppe)
        or not exists(select 1 from private.szenencheck_ziel_vereine(v,r.zielgruppe))) then return '{"fehler":"teilnahme"}'; end if;
      if private.szenencheck_teilnahmekollision(v,r.zielgruppe,von,bis,r.id) then return '{"fehler":"ueberschneidung"}'; end if;
      update private.szenencheck_v2_runden set freigegeben=true,beginn=von,schluss=bis,aufloesung=loesung,auswertung_bis=aus_bis,namen_anzeigen=namen_sichtbar where id=r.id;
    elsif a='v2-pause' then
      if t>=r.schluss then return '{"fehler":"geschlossen"}'; end if;
      update private.szenencheck_v2_runden set pausiert=(p->>'pausiert')::boolean where id=r.id;
    elsif a='v2-zurueckziehen' then
      update private.szenencheck_v2_runden set zurueckgezogen=true where id=r.id;
      update private.szenencheck_wochenplanung d set runde=null,revision=d.revision+1
        where d.verein=v and d.runde=r.id;
    elsif a='v2-einordnen' then
      if coalesce((p->>'sofort')::boolean,false) and (not r.freigegeben or t<r.schluss) then return '{"fehler":"noch_offen"}'; end if;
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
        and not zurueckgezogen and aufloesung<=t and (auswertung_bis is null or t<auswertung_bis)
        order by beginn desc limit 12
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
    when t<r.schluss then 'offen' when r.auswertung_bis<=t then 'beendet'
    when r.aufloesung<=t then 'recap' else 'geschlossen' end;
  if phase in ('pausiert','geschlossen','beendet') then
    if a='v2-laden' then
      return jsonb_build_object('phase',phase,'id',r.id,'schluss',r.schluss,'aufloesung',r.aufloesung,'auswertung_bis',r.auswertung_bis,'archiv',archiv,'vorschauen',vorschauen);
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
    if phase='recap' then recap:=private.szenencheck_rekap_zahlen(r.id); end if;
    namen_sichtbar:=r.namen_anzeigen and v=r.verein_id and phase in ('offen','recap');
    return jsonb_build_object('phase',phase,'id',r.id,'titel',r.titel,'typ',r.typ,'schluss',r.schluss,
      'aufloesung',r.aufloesung,'auswertung_bis',r.auswertung_bis,'namen_anzeigen',namen_sichtbar,
      'szenen',daten,'stimmen',coalesce(stimmen,'{}'::jsonb),'recap',coalesce(recap,'{}'::jsonb),'archiv',archiv,'vorschauen',vorschauen)
      || case when phase='recap' and namen_sichtbar then jsonb_build_object(
        'einzelantworten',private.szenencheck_rekap_namen(r,false)) else '{}'::jsonb end;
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
