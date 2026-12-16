-- EXCLUSIVELY for in-memory PostgreSQL tests. These are not live auth functions.
create role anon;
create role authenticated;
create schema schiri_saison_intern;
create table public.vereine(id uuid primary key, oeffentliche_kennung text);
create table public.schiedsrichter(id uuid primary key, verein_id uuid not null,
  name text not null, aktiv boolean not null default true, ist_test boolean not null default false);
create table public.freigabe_links(id uuid primary key default gen_random_uuid(), verein_id uuid not null,
  token_abdruck text not null unique, zugangsart text not null default 'befristet', gueltig_bis timestamptz,
  widerrufen_am timestamptz, verantwortlicher_name text, erstellt_am timestamptz not null default now());
create table public.ausruestungs_anfragen(id uuid primary key default gen_random_uuid(), schiedsrichter_id uuid not null,
  typ text not null default 'ausruestung', kategorie text, prozess_status text default 'eingereicht',
  freigabe_status text default 'nicht_vorgelegt', vorlage_am timestamptz,
  vorlage_link_id uuid, erstellt_am timestamptz default now(), abgeschlossen_am timestamptz, zahlung_angewiesen_am timestamptz,
  geld_erhalten_am timestamptz, erstattet boolean default false, keine_zahlung_faellig boolean default false, vorlage_preis_cent integer,
  preis_final_cent integer, preis_schiri_cent integer, preis_richtwert_cent integer,
  farbe text, groesse text, aermellaenge text, anmerkung text, beschaffungsweg text, gekauft_am timestamptz, status text,
  freigabe_name text, freigabe_am timestamptz, entschieden_am timestamptz, geprueft_am timestamptz, freigabe_notiz text,
  selbstkauf_bestaetigt boolean, selbstkauf_bestaetigt_am timestamptz, bestellt_am timestamptz, wareneingang_am timestamptz,
  abgeholt_am timestamptz, abholung_bestaetigt boolean, beleg_art text, beleg_version integer default 0,
  rechnung_hochgeladen_am timestamptz, beleg_geprueft_am timestamptz, zahlung_beauftragt_am timestamptz,
  buendel_id uuid, prozess_runde integer default 1);
create table public.ausruestungsbestand(schiedsrichter_id uuid, kategorie text, bezeichnung text, farbe text, groesse text,
  aermellaenge text, anzahl integer, zustand text, anmerkung text, finanzierung text, quell_anfrage_id uuid unique,
  aktualisiert_am timestamptz);
create table public.ausruestung_ereignisse(anfrage_id uuid, verein_id uuid, runde integer, schritt text,
  akteur_rolle text, notiz text, betrag_cent integer, eingang boolean, schluessel text unique);
create table public.benachrichtigung_buendel_pruefungen(buendel_id uuid, phase text);
create table schiri_saison_intern.startbudget(verein_id uuid primary key);
create table schiri_saison_intern.buchung(anfrage_id uuid);
create table public.test_mail(typ text);
create table public.benachrichtigungs_auftraege(id uuid primary key default gen_random_uuid());
create function public.benachrichtigung_vorstand_vorlage_trigger() returns trigger language plpgsql as $$
begin if new.prozess_status='vorgelegt' then insert into public.test_mail values('vorlage'); end if; return new; end $$;
create function public.ausruestung_schritt_katalog(p_weg text) returns table(nr int,schluessel text) language sql as $$
 select * from (values (1,'eingereicht'),(2,'geprueft'),(3,'vorgelegt'),(4,'entscheidung'),
   (5,'gekauft'),(6,'beleg_hochgeladen'),(7,'beleg_geprueft'),(8,'zahlung_beauftragt'),
   (9,'zahlung_angewiesen'),(10,'geld_erhalten'),(11,'abgeschlossen')) k;
$$;
create function public.ausruestung_uebergaenge() returns table(nach text,weg text) language sql as $$
 select schluessel,'beide' from public.ausruestung_schritt_katalog('weg2_schiri_besorgt') where schluessel<>'entscheidung'
 union all select 'freigegeben','beide' union all select 'abgelehnt','beide';
$$;
create function public.ausruestung_schritt_titel(p_schritt text) returns text language sql as $$select p_schritt$$;
create function public.ausruestung_prozess_jsonb(p_id uuid,p_sicht text) returns jsonb language sql as $$select '{}'::jsonb$$;
create table schiri_saison_intern.personenbeginn(person_id uuid,jahr int);
alter table schiri_saison_intern.startbudget add column jahr int, add column aktiviert_am timestamptz;

create function public.obmann_verein(p_passwort text) returns uuid language plpgsql as $$
begin
  case p_passwort when 'verein-a' then return '00000000-0000-4000-8000-000000000001';
  when 'verein-b' then return '00000000-0000-4000-8000-000000000002'; else raise exception 'Kein Zugang'; end case;
end $$;
create function public.freigabe_link_id(t text) returns uuid language sql as $$
  select id from public.freigabe_links where token_abdruck=t and widerrufen_am is null and (gueltig_bis is null or gueltig_bis>now());
$$;
create function public.freigabe_verein(t text) returns uuid language sql as $$
  select verein_id from public.freigabe_links where id=public.freigabe_link_id(t);
$$;
create function public.freigabe_akteur(t text,n text) returns text language sql as $$
  select coalesce(verantwortlicher_name,n) from public.freigabe_links where id=public.freigabe_link_id(t);
$$;
create function schiri_saison_intern.saison(p_verein uuid,p_tag date) returns integer language sql as $$
  select extract(year from p_tag)::integer - case when extract(month from p_tag)<7 then 1 else 0 end;
$$;
