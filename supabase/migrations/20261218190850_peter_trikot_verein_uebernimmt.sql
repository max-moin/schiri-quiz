-- Einmalige Klärung (18.12.2026, Entscheidung Max): Peter G.s zweites Trikot
-- (36,00 €) passte bei der Nachbuchung nur noch mit 32,50 € ins Budget.
-- Es wurde vor der Budgetregel angefragt, damals übernahm der Verein alles.
-- Daher: 32,50 € aus dem Budget, 3,50 € übernimmt der Verein. Nichts geht
-- ins Folgejahr.
do $$
declare b uuid := '746be8e9-5e87-4f16-932c-d44d605211d7';
begin
  if not exists(select from schiri_saison_intern.buchung where id=b and status='pruefen' and betrag=3600) then return; end if;
  if (select coalesce(sum(cent),0) from schiri_saison_intern.rest(
        (select person_id from schiri_saison_intern.buchung where id=b),2026)) <> 3250 then
    raise exception 'Restbudget hat sich geändert, bitte neu prüfen.';
  end if;
  update schiri_saison_intern.buchung set betrag=3250, status='gebucht',
    notiz='Ausrüstung · trikot (Nachtrag Saisonstart) · 3,50 € übernimmt der Verein (vor der Budgetregel angefragt)'
    where id=b;
  insert into schiri_saison_intern.anteil(buchung_id,jahr,cent) values(b,2026,3250);
end $$;
