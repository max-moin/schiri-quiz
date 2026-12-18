-- Vorstandsseite: Vorgänge, die der Obmann nach Vereinsregel ohne Vorstand
-- freigegeben hat (Anwärter-Erstausstattung, Assistentenfahnen).
-- Nur lesend, nur im namentlichen Dauerzugang, nur die laufende Saison.
create or replace function public.freigabe_vereinsregel(p_token text)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_verein uuid; v_art text; v_start date;
begin
  v_verein := public.freigabe_verein(p_token);
  select l.zugangsart into v_art from public.freigabe_links l where l.id = public.freigabe_link_id(p_token);
  if v_art is distinct from 'dauerhaft' then return '[]'::jsonb; end if;
  v_start := make_date(case when extract(month from current_date) >= 7
    then extract(year from current_date)::int else extract(year from current_date)::int - 1 end, 7, 1);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', a.id, 'person', s.name, 'kategorie', a.kategorie,
      'bezeichnung', coalesce(pr.bezeichnung, a.kategorie),
      'farbe', a.farbe, 'groesse', a.groesse,
      'preis_cent', coalesce(a.vorlage_preis_cent, a.preis_final_cent, a.preis_schiri_cent, a.preis_richtwert_cent),
      'grund', a.freigabe_notiz, 'freigabe_am', a.freigabe_am, 'prozess_status', a.prozess_status,
      'topf', coalesce(a.kostenstelle_beschluss, a.kostenstelle_vorschlag))
      order by a.freigabe_am desc)
    from public.ausruestungs_anfragen a
    join public.schiedsrichter s on s.id = a.schiedsrichter_id
    left join public.ausruestung_preise pr on pr.verein_id = s.verein_id and pr.kategorie = a.kategorie
    where s.verein_id = v_verein and a.typ = 'ausruestung'
      and a.freigabe_status = 'freigegeben' and a.freigabe_name = 'Vereinsbeschluss (vorab)'
      and a.prozess_status not in ('abgelehnt','zurueckgezogen')
      and a.freigabe_am >= v_start), '[]'::jsonb);
end $$;
revoke all on function public.freigabe_vereinsregel(text) from public;
grant execute on function public.freigabe_vereinsregel(text) to anon, authenticated;
