-- Regelfrage (24.12.2026): eine spontane Frage ohne Lösung, Begründung und
-- Beleg. Gleicher Eingang und Statusverlauf wie Fragenvorschläge; erkennbar an
-- inhalt.nur_frage. Überarbeitet der Obmann sie als vollständigen Vorschlag,
-- entfällt das Kennzeichen und die üblichen Mindestangaben gelten wieder.
alter table public.fragenvorschlaege
  drop constraint fragenvorschlag_begruendung_ausfuehrlich,
  drop constraint fragenvorschlag_beleg_ausfuehrlich,
  add constraint fragenvorschlag_begruendung_ausfuehrlich check (
    char_length(btrim(begruendung)) between
      case when inhalt->>'ziel'='entscheiden' or coalesce(inhalt->>'nur_frage','')='true' then 0 else 40 end and 4000),
  add constraint fragenvorschlag_beleg_ausfuehrlich check (
    char_length(btrim(beleg)) between
      case when inhalt->>'ziel'='entscheiden' or coalesce(inhalt->>'nur_frage','')='true' then 0 else 20 end and 2000);

create function public.schiri_regelfrage_stellen(
  p_schiedsrichter_id uuid, p_pin text, p_text text, p_vorschlag_id uuid default null
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_verein uuid; v_id uuid; v_status text; v_kurz text; v_version integer:=1;
  v_text text:=btrim(coalesce(p_text,''), E' \t\r\n'); v_inhalt jsonb;
begin
  v_verein:=public.schiri_pin_pruefen(p_schiedsrichter_id,p_pin);
  if char_length(v_text) not between 10 and 2000 then
    raise exception 'Bitte 10 bis 2000 Zeichen eingeben.';
  end if;
  v_inhalt:=jsonb_build_object('nur_frage',true,'frage_text',v_text,'medium','text',
    'antworttyp','freitext','loesung','{}'::jsonb);
  if p_vorschlag_id is null then
    insert into public.fragenvorschlaege(verein_id,schiedsrichter_id,inhalt,begruendung,beleg,status,eingereicht_am)
      values(v_verein,p_schiedsrichter_id,v_inhalt,'','','eingereicht',now()) returning id into v_id;
  else
    -- Nur nach einer Rückfrage des Obmanns änderbar.
    select f.status,f.inhalt->>'nur_frage' into v_status,v_kurz from public.fragenvorschlaege f
      where f.id=p_vorschlag_id and f.verein_id=v_verein and f.schiedsrichter_id=p_schiedsrichter_id for update;
    if not found or v_kurz is distinct from 'true' then raise exception 'Frage nicht gefunden.'; end if;
    if v_status<>'aenderung_erbeten' then raise exception 'Diese Frage kann aktuell nicht bearbeitet werden.'; end if;
    v_id:=p_vorschlag_id;
    update public.fragenvorschlaege set inhalt=v_inhalt,status='eingereicht',eingereicht_am=now(),aktualisiert_am=now()
      where id=v_id;
    select coalesce(max(version),0)+1 into v_version from public.fragenvorschlag_versionen where vorschlag_id=v_id;
  end if;
  insert into public.fragenvorschlag_versionen(vorschlag_id,version,bearbeiter,inhalt,begruendung,beleg)
    values(v_id,v_version,'schiedsrichter',v_inhalt,'','');
  return v_id;
end $$;
revoke all on function public.schiri_regelfrage_stellen(uuid,text,text,uuid) from public;
grant execute on function public.schiri_regelfrage_stellen(uuid,text,text,uuid) to anon,authenticated,service_role;
