-- Prüfliste für Fragen (Max, 26.12.2026): Fragen aus der Referee Academy und
-- der OSS-App erst ansehen, ändern und dann freigeben oder ablehnen.
-- Freigegeben ist, was aktiv ist. Hier steht nur, was darüber hinausgeht.
create table public.frage_pruefung (
  frage_id uuid primary key references public.fragen(id) on delete cascade,
  abgelehnt boolean not null default false,
  hinweis text check (hinweis is null or length(hinweis) <= 4000),
  geprueft_am timestamptz,
  erstellt_am timestamptz not null default now()
);
alter table public.frage_pruefung enable row level security;
revoke all on public.frage_pruefung from public, anon, authenticated;

create function public.obmann_fragen_pruefliste(p_passwort text)
returns table(frage_id uuid, status text, frage_text text, kurztitel text, medium text, antworttyp text,
  regel_nummer smallint, regel_bezeichnung text, schwierigkeit smallint, quelle_typ text, quelle_detail text,
  optionen jsonb, loesung text, erklaerung text, hinweis text, war_eingeplant boolean)
language plpgsql stable security definer set search_path to ''
as $function$
#variable_conflict use_column
declare v_verein uuid;
begin
  v_verein := public.obmann_verein(p_passwort);
  return query
  select f.id,
    case when f.aktiv then 'freigegeben' when p.abgelehnt then 'abgelehnt' else 'offen' end,
    f.frage_text, r.kurztitel, f.medium::text, f.antworttyp::text,
    f.regel_nummer, reg.bezeichnung, f.schwierigkeit, f.quelle_typ, f.quelle_detail,
    case when f.antworttyp in ('multiple_choice', 'mehrfachauswahl') then coalesce(
      (select jsonb_agg(jsonb_build_object('text', o.text, 'richtig', o.ist_richtig) order by o.position)
         from public.frage_antwortoptionen o where o.frage_id = f.id),
      (select jsonb_agg(jsonb_build_object('text', x.t, 'richtig', x.k = f.richtige_option) order by x.k)
         from (values ('a', f.option_a), ('b', f.option_b), ('c', f.option_c)) x(k, t) where x.t is not null),
      '[]'::jsonb) else '[]'::jsonb end,
    case f.antworttyp
      when 'freitext' then f.musterantwort
      when 'zahl' then public.zahl_loesung_text(f.id)
      when 'entscheidung' then (
        select concat_ws(E'\n',
          (select string_agg(case s.w
              when 'weiterspielen' then 'Weiterspielen' when 'direkter_freistoss' then 'Direkter Freistoß'
              when 'indirekter_freistoss' then 'Indirekter Freistoß' when 'strafstoss' then 'Strafstoß'
              when 'sr_ball' then 'Schiedsrichterball' when 'eckstoss' then 'Eckstoß'
              when 'abstoss' then 'Abstoß' when 'einwurf' then 'Einwurf' when 'anstoss' then 'Anstoß'
              else s.w end, ' oder ' order by s.nr)
             from unnest(coalesce(nullif(l.spielfortsetzungen_gueltig, '{}'), array[l.spielfortsetzung])::text[])
               with ordinality s(w, nr))
            || case l.fortsetzung_fuer when 'heim' then ' für Heim' when 'gast' then ' für Gast' else '' end,
          'Ort: ' || nullif(btrim(l.fortsetzung_ort), ''),
          'Strafe: ' || coalesce(
            (select string_agg(case t.strafe when 'gelb' then 'Gelb' when 'gelb_rot' then 'Gelb-Rot'
                when 'rot' then 'Rot' when 'keine' then 'Keine' else t.strafe end
              || case t.fuer_mannschaft when 'heim' then ' für Heim' when 'gast' then ' für Gast' else '' end,
              ' + ' order by t.position)
             from public.frage_entscheidung_strafen t where t.frage_id = f.id),
            case l.persoenliche_strafe when 'gelb' then 'Gelb' when 'gelb_rot' then 'Gelb-Rot'
              when 'rot' then 'Rot' when 'keine' then 'Keine' else l.persoenliche_strafe end),
          'Begründung: ' || nullif(btrim(l.begruendung_muster), ''))
        from public.frage_entscheidungsloesungen l where l.frage_id = f.id)
    end,
    f.erklaerung_zusatzhinweis, p.hinweis,
    exists(select 1 from public.runden_fragen z where z.frage_id = f.id and z.verein_id = v_verein)
  from public.frage_pruefung p
  join public.fragen f on f.id = p.frage_id
  left join public.frage_redaktion r on r.frage_id = f.id
  left join public.regeln reg on reg.nummer = f.regel_nummer
  order by p.erstellt_am desc, f.regel_nummer nulls last, f.erstellt_am, f.id;
end;
$function$;

create function public.obmann_frage_pruefen(p_passwort text, p_frage_id uuid, p_status text)
returns void language plpgsql security definer set search_path to ''
as $function$
begin
  perform public.obmann_verein(p_passwort);
  if p_status is null or p_status not in ('offen', 'freigegeben', 'abgelehnt') then
    raise exception 'Unbekannter Prüfstatus.';
  end if;
  update public.frage_pruefung
     set abgelehnt = (p_status = 'abgelehnt'),
         geprueft_am = case when p_status = 'offen' then null else now() end
   where frage_id = p_frage_id;
  if not found then raise exception 'Diese Frage steht nicht auf der Prüfliste.'; end if;
  update public.fragen set aktiv = (p_status = 'freigegeben') where id = p_frage_id;
end;
$function$;

revoke all on function public.obmann_fragen_pruefliste(text) from public;
revoke all on function public.obmann_frage_pruefen(text, uuid, text) from public;
grant execute on function public.obmann_fragen_pruefliste(text) to anon, authenticated, service_role;
grant execute on function public.obmann_frage_pruefen(text, uuid, text) to anon, authenticated, service_role;

insert into public.frage_pruefung(frage_id)
select id from public.fragen where quelle_typ = 'oss_app';
