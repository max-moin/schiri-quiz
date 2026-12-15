-- Ausschließlich in einer leeren, wegwerfbaren Datenbank ausführen.
create role anon;
create role authenticated;
create table public.vereine(id uuid primary key);
create table public.schiedsrichter(id uuid primary key,verein_id uuid references public.vereine(id),name text,pin text);
create table public.fragen(id uuid primary key);
insert into public.vereine values('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into public.schiedsrichter values
 ('00000000-0000-0000-0001-000000000001','00000000-0000-0000-0000-000000000001','Test A','1111'),
 ('00000000-0000-0000-0001-000000000002','00000000-0000-0000-0000-000000000001','Test B','2222'),
 ('00000000-0000-0000-0001-000000000003','00000000-0000-0000-0000-000000000002','Test C','3333');
insert into public.fragen values('00000000-0000-0000-0002-000000000001');
create function public.schiri_pin_pruefen(p_id uuid,p_pin text) returns uuid language plpgsql as $$
declare v uuid;
begin
  select verein_id into v from public.schiedsrichter where id=p_id and pin=p_pin;
  if v is null then raise exception 'Kein Zugang'; end if;
  return v;
end $$;
create function public.obmann_verein(p_passwort text) returns uuid language plpgsql as $$
begin
  if p_passwort='test-obmann-a' then return '00000000-0000-0000-0000-000000000001'; end if;
  if p_passwort='test-obmann-b' then return '00000000-0000-0000-0000-000000000002'; end if;
  raise exception 'Kein Zugang';
end $$;
