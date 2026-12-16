-- Bewusste Einzelaktion. Keine Änderung der Empfänger-Einstellungen,
-- kein neuer Zeitplan, keine Proton-Kopie und keine Erstattungsbuchung.
create function schiri_beschaffung_intern.sammelerinnerung_stand(p_verein uuid) returns jsonb
language sql stable set search_path = '' as $$
  with empfaenger as (
    select count(*) anzahl,min(k.empfaenger_schluessel) schluessel,min(l.verantwortlicher_name) name
    from public.benachrichtigungs_einstellungen k join public.freigabe_links l on l.id=k.freigabe_link_id
    where l.verein_id=p_verein and l.zugangsart='dauerhaft' and l.widerrufen_am is null
      and (l.gueltig_bis is null or l.gueltig_bis>now()) and length(btrim(coalesce(l.verantwortlicher_name,'')))>=2
      and k.empfaenger_schluessel<>'max' and k.email_aktiv and nullif(btrim(k.email_ziel),'') is not null
  ), offen as (
    select count(*) anzahl,count(*) filter(where status='offen') pruefung,
      count(*) filter(where status='geprueft') zahlung,coalesce(sum(summe_cent),0) cent,
      md5(coalesce(string_agg(id::text||':'||status||':'||summe_cent,',' order by id),'')) fassung
    from schiri_beschaffung_intern.abrechnung where verein_id=p_verein and status in ('offen','geprueft')
  ), letzte as (
    select max(e.erstellt_am) zuletzt from public.benachrichtigungs_ereignisse e
    where e.verein_id=p_verein and e.typ='ausruestung.erstattung_sammelerinnerung'
      and e.erstellt_am>now()-interval '7 days'
  )
  select jsonb_build_object('anzahl',o.anzahl,'zu_pruefen',o.pruefung,'zur_zahlung',o.zahlung,'summe_cent',o.cent,
    'fassung',md5(o.fassung||':'||coalesce(e.schluessel,'')),'empfaenger',case when e.anzahl=1 then e.name end,
    'empfaenger_schluessel',case when e.anzahl=1 then e.schluessel end,
    'erneut_ab',l.zuletzt+interval '7 days','status',
    case when e.anzahl<>1 then 'empfaenger_fehlt' when o.anzahl=0 then 'nichts_offen'
      when l.zuletzt is not null then 'wartezeit' else 'bereit' end)
  from empfaenger e cross join offen o cross join letzte l;
$$;
revoke all on function schiri_beschaffung_intern.sammelerinnerung_stand(uuid) from public,anon,authenticated;

create function public.obmann_sammelerinnerung_vorschau(p_passwort text) returns jsonb
language sql security definer set search_path = '' as $$
  select schiri_beschaffung_intern.sammelerinnerung_stand(public.obmann_verein(p_passwort))-'empfaenger_schluessel';
$$;

create function public.obmann_sammelerinnerung_senden(p_passwort text,p_auftrag uuid,p_fassung text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid:=public.obmann_verein(p_passwort); daten jsonb; e uuid; v_schluessel text;
begin
  if v is null then raise exception 'Kein Obmann-Zugang.'; end if;
  if p_auftrag is null then raise exception 'Aktion erneut öffnen.'; end if;
  v_schluessel:='erstattung-sammelerinnerung/'||v::text||'/'||p_auftrag::text;
  perform pg_advisory_xact_lock(hashtextextended('erstattung-sammelerinnerung/'||v::text,0));
  if exists(select from public.benachrichtigungs_ereignisse x where x.verein_id=v and x.schluessel=v_schluessel) then
    return;
  end if;
  daten:=schiri_beschaffung_intern.sammelerinnerung_stand(v);
  case daten->>'status'
    when 'nichts_offen' then raise exception 'Keine eingereichten Erstattungen offen.';
    when 'empfaenger_fehlt' then raise exception 'Bitte genau einen aktiven persönlichen Vorstandszugang mit E-Mail hinterlegen.';
    when 'wartezeit' then raise exception 'Eine Sammelerinnerung wurde in den letzten sieben Tagen bereits vorgemerkt.';
    else null;
  end case;
  if daten->>'fassung' is distinct from p_fassung then
    raise exception 'Die offenen Erstattungen haben sich geändert. Bitte die Vorschau neu öffnen.';
  end if;
  insert into public.benachrichtigungs_ereignisse(verein_id,typ,referenz_art,referenz_id,schluessel,metadaten)
  values(v,'ausruestung.erstattung_sammelerinnerung','erstattung',p_auftrag,v_schluessel,
    jsonb_build_object('anzahl',daten->'anzahl','zu_pruefen',daten->'zu_pruefen',
      'zur_zahlung',daten->'zur_zahlung','summe_cent',daten->'summe_cent')) returning id into e;
  insert into public.benachrichtigungs_auftraege(ereignis_id,empfaenger_schluessel,kanal)
    values(e,daten->>'empfaenger_schluessel','email');
end $$;
revoke all on function public.obmann_sammelerinnerung_vorschau(text),public.obmann_sammelerinnerung_senden(text,uuid,text)
  from public,anon,authenticated;
grant execute on function public.obmann_sammelerinnerung_vorschau(text),public.obmann_sammelerinnerung_senden(text,uuid,text)
  to anon,authenticated;
notify pgrst,'reload schema';
