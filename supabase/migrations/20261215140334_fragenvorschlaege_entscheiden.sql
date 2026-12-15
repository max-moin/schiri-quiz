-- Gleicher Eingang und Statusverlauf; Szenen sind keine Wochenquiz-Entwürfe.
alter table public.fragenvorschlaege
  drop constraint fragenvorschlag_begruendung_ausfuehrlich,
  drop constraint fragenvorschlag_beleg_ausfuehrlich,
  add constraint fragenvorschlag_begruendung_ausfuehrlich check (
    char_length(btrim(begruendung)) between
      case when inhalt->>'ziel'='entscheiden' then 0 else 40 end and 4000),
  add constraint fragenvorschlag_beleg_ausfuehrlich check (
    char_length(btrim(beleg)) between
      case when inhalt->>'ziel'='entscheiden' then 0 else 20 end and 2000),
  add constraint fragenvorschlag_modus_konsistent check (
    coalesce(inhalt->>'ziel','wochenquiz') in ('entscheiden','wochenquiz') and (
      coalesce(inhalt->>'ziel','wochenquiz') <> 'entscheiden' or (
        uebernommene_frage_id is null and inhalt->>'medium'='video' and inhalt->>'antworttyp'='entscheidung'
        and char_length(coalesce(inhalt->>'partie','')) between 3 and 62
        and char_length(coalesce(inhalt->>'stichwort','')) between 3 and 56
        and coalesce(inhalt->>'kurztitel','') = (inhalt->>'partie') || ': ' || (inhalt->>'stichwort')
        and coalesce(inhalt->>'frage_text','') = inhalt->>'kurztitel'
        and coalesce(inhalt->>'medium_url','') ~* '^https://[a-z0-9][a-z0-9.-]*(:[0-9]+)?([/?#][^[:space:]]*)?$'
        and char_length(inhalt->>'medium_url') <= 2000
      )));

create function public.fragenvorschlag_ziel_schuetzen() returns trigger
language plpgsql set search_path='' as $$
begin
  if coalesce(old.inhalt->>'ziel','wochenquiz') <> coalesce(new.inhalt->>'ziel','wochenquiz') then
    raise exception 'Die Art eines bestehenden Vorschlags kann nicht gewechselt werden.';
  end if;
  return new;
end $$;
revoke all on function public.fragenvorschlag_ziel_schuetzen() from public,anon,authenticated;
create trigger fragenvorschlag_ziel_fest before update of inhalt on public.fragenvorschlaege
for each row execute function public.fragenvorschlag_ziel_schuetzen();

create function public.schiri_szenenvorschlag_speichern(
  p_schiedsrichter_id uuid, p_pin text, p_partie text, p_stichwort text, p_video_url text,
  p_ausschnitt text default '', p_notiz text default '', p_vorschlag_id uuid default null,
  p_einreichen boolean default false
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_verein uuid; v_id uuid; v_status text; v_version integer; v_ziel text;
  v_partie text:=btrim(regexp_replace(coalesce(p_partie,''),'[[:space:]]+',' ','g'));
  v_stichwort text:=btrim(regexp_replace(coalesce(p_stichwort,''),'[[:space:]]+',' ','g'));
  v_url text:=btrim(coalesce(p_video_url,''));
  v_ausschnitt text:=btrim(coalesce(p_ausschnitt,'')); v_notiz text:=btrim(coalesce(p_notiz,''));
  v_titel text; v_inhalt jsonb;
begin
  v_verein:=public.schiri_pin_pruefen(p_schiedsrichter_id,p_pin);
  if char_length(v_partie) not between 3 and 62 or char_length(v_stichwort) not between 3 and 56 then
    raise exception 'Bitte Partie und eine kurze Entscheidungsfrage eingeben.';
  end if;
  if char_length(v_url)>2000 or v_url !~* '^https://[a-z0-9][a-z0-9.-]*(:[0-9]+)?([/?#][^[:space:]]*)?$' then
    raise exception 'Bitte einen gültigen HTTPS-Videolink angeben.';
  end if;
  if char_length(v_ausschnitt)>120 or char_length(v_notiz)>2000 then
    raise exception 'Ausschnitt oder Hinweis ist zu lang.';
  end if;
  v_titel:=v_partie||': '||v_stichwort;
  if char_length(v_titel)<10 then raise exception 'Bitte Partie und Entscheidungsfrage etwas genauer angeben.'; end if;
  v_inhalt:=jsonb_build_object('ziel','entscheiden','partie',v_partie,'stichwort',v_stichwort,
    'kurztitel',v_titel,'frage_text',v_titel,'medium','video','medium_url',v_url,'medium_hinweis',nullif(v_ausschnitt,''),
    'antworttyp','entscheidung','loesung','{}'::jsonb);
  if p_vorschlag_id is null then
    insert into public.fragenvorschlaege(verein_id,schiedsrichter_id,inhalt,begruendung,beleg,status,eingereicht_am)
    values(v_verein,p_schiedsrichter_id,v_inhalt,v_notiz,v_url,
      case when p_einreichen then 'eingereicht' else 'entwurf' end,
      case when p_einreichen then now() else null end) returning id into v_id;
    v_version:=1;
  else
    select f.status,f.inhalt->>'ziel' into v_status,v_ziel from public.fragenvorschlaege f
    where f.id=p_vorschlag_id and f.verein_id=v_verein and f.schiedsrichter_id=p_schiedsrichter_id for update;
    if not found or v_ziel is distinct from 'entscheiden' then raise exception 'Szenenvorschlag nicht gefunden.'; end if;
    if v_status not in ('entwurf','aenderung_erbeten') then raise exception 'Dieser Vorschlag kann aktuell nicht bearbeitet werden.'; end if;
    v_id:=p_vorschlag_id;
    update public.fragenvorschlaege set inhalt=v_inhalt,begruendung=v_notiz,beleg=v_url,aktualisiert_am=now(),
      status=case when p_einreichen then 'eingereicht' else status end,
      eingereicht_am=case when p_einreichen then now() else eingereicht_am end where id=v_id;
    select coalesce(max(version),0)+1 into v_version from public.fragenvorschlag_versionen where vorschlag_id=v_id;
  end if;
  insert into public.fragenvorschlag_versionen(vorschlag_id,version,bearbeiter,inhalt,begruendung,beleg)
    values(v_id,v_version,'schiedsrichter',v_inhalt,v_notiz,v_url);
  return v_id;
end $$;

-- Additiver Listenkontrakt für die App. Private Entwürfe erscheinen hier nicht.
create function public.obmann_fragenvorschlaege_liste_v2(p_passwort text,p_nur_offen boolean default true)
returns table(id uuid,status text,frage_text text,medium text,antworttyp text,person text,
  begruendung text,beleg text,rueckmeldung_obmann text,aktualisiert_am timestamptz,erstellt_am timestamptz,
  eingereicht_am timestamptz,ziel text,kurztitel text)
language plpgsql security definer set search_path='' as $$
declare v_verein uuid:=public.obmann_verein(p_passwort);
begin
  return query select f.id,f.status,f.inhalt->>'frage_text',f.inhalt->>'medium',f.inhalt->>'antworttyp',
    s.name,f.begruendung,f.beleg,f.rueckmeldung_obmann,f.aktualisiert_am,f.erstellt_am,f.eingereicht_am,
    coalesce(f.inhalt->>'ziel','wochenquiz'),f.inhalt->>'kurztitel'
  from public.fragenvorschlaege f join public.schiedsrichter s on s.id=f.schiedsrichter_id
  where f.verein_id=v_verein and f.status<>'entwurf'
    and (not coalesce(p_nur_offen,true) or f.status in ('eingereicht','in_pruefung','aenderung_erbeten'))
  order by coalesce(f.eingereicht_am,f.erstellt_am) desc,f.id;
end $$;

-- Ältere App-Builds führen nur das Wochenquiz und dürfen die Szenen nicht als solche anbieten.
create or replace function public.obmann_fragenvorschlaege_liste(p_passwort text,p_nur_offen boolean default true)
returns table(id uuid,status text,frage_text text,medium text,antworttyp text,person text,
  begruendung text,beleg text,rueckmeldung_obmann text,uebernommene_frage_id uuid,
  erstellt_am timestamptz,aktualisiert_am timestamptz)
language plpgsql security definer set search_path='' as $$
declare v_verein uuid:=public.obmann_verein(p_passwort);
begin
  return query select f.id,f.status,f.inhalt->>'frage_text',f.inhalt->>'medium',f.inhalt->>'antworttyp',
    s.name,f.begruendung,f.beleg,f.rueckmeldung_obmann,f.uebernommene_frage_id,f.erstellt_am,f.aktualisiert_am
  from public.fragenvorschlaege f join public.schiedsrichter s on s.id=f.schiedsrichter_id
  where f.verein_id=v_verein and coalesce(f.inhalt->>'ziel','wochenquiz')='wochenquiz'
    and (not coalesce(p_nur_offen,true) or f.status in ('eingereicht','in_pruefung','aenderung_erbeten'))
  order by f.aktualisiert_am desc;
end $$;

revoke all on function public.schiri_szenenvorschlag_speichern(uuid,text,text,text,text,text,text,uuid,boolean),
  public.obmann_fragenvorschlaege_liste_v2(text,boolean) from public,anon,authenticated;
grant execute on function public.schiri_szenenvorschlag_speichern(uuid,text,text,text,text,text,text,uuid,boolean),
  public.obmann_fragenvorschlaege_liste_v2(text,boolean) to anon,authenticated;
