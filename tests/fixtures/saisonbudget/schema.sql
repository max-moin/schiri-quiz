-- Nur in eine frische, wegwerfbare PostgreSQL-Testdatenbank laden; keine Produktionsmigration.
create role anon;
create role authenticated;
create table public.vereine(id uuid primary key default gen_random_uuid(), oeffentliche_kennung text);
create table public.schiedsrichter(id uuid primary key default gen_random_uuid(), vereinsnotiz text,
  verein_id uuid references public.vereine(id), name text, pin text, aktiv boolean default true, ist_test boolean default false);
create table public.ausruestungs_anfragen(id uuid primary key default gen_random_uuid(),
  schiedsrichter_id uuid references public.schiedsrichter(id), typ text default 'ausruestung', kategorie text default 'Trikot',
  prozess_status text, keine_zahlung_faellig boolean default false, vorlage_preis_cent integer, freigabe_am timestamptz, freigabe_status text);
insert into public.vereine values('00000000-0000-0000-0000-000000000001','loebtauer-kickers'),('00000000-0000-0000-0000-000000000002','anderer-verein');
insert into public.schiedsrichter(id,verein_id,name,pin) values
 ('00000000-0000-0000-0001-000000000001','00000000-0000-0000-0000-000000000001','Test Aktiv','1111'),
 ('00000000-0000-0000-0001-000000000002','00000000-0000-0000-0000-000000000001','Test Anwärter','2222'),
 ('00000000-0000-0000-0001-000000000003','00000000-0000-0000-0000-000000000002','Test Fremd','3333');
create function public.obmann_verein(p_passwort text) returns uuid language plpgsql as $$
begin
  if p_passwort='test-obmann' then return '00000000-0000-0000-0000-000000000001'; end if;
  if p_passwort='test-anderer' then return '00000000-0000-0000-0000-000000000002'; end if;
  raise exception 'Kein Zugang';
end $$;
create function public.schiri_pin_pruefen(p_id uuid,p_pin text) returns void language plpgsql as $$
begin
  if not exists(select from public.schiedsrichter where id=p_id and pin=p_pin) then raise exception 'Kein Zugang'; end if;
end $$;
