-- À exécuter une fois dans Supabase → SQL Editor.
-- Les fonctions Netlify utilisent la clé service_role : RLS activé sans aucune
-- policy = personne d'autre (clé anon, navigateur) ne peut lire la table.
--
-- Mise à jour depuis l'ancienne version (profil ville/signe/contact) : les
-- colonnes ont changé, supprime d'abord les anciennes tables :
--   drop table if exists public.matches, public.twins;

create extension if not exists pgcrypto;

create table if not exists public.twins (
  id           uuid primary key default gen_random_uuid(),
  share_id     text not null unique,               -- id du lien de la carte Audio Twin
  connect_id   text not null unique,               -- id du lien "How We're Connected"
  manage_token uuid not null unique default gen_random_uuid(), -- lien confirmer/supprimer
  email        text not null,
  spotify_url  text not null,                      -- profil Spotify, envoyé au jumeau en cas de match
  confirmed    boolean not null default false,

  -- écran "How We're Connected" : identique chez les deux jumeaux
  artist_1     text not null,
  artist_2     text not null,
  pair_key     text not null,                      -- sha256 de la paire normalisée et triée

  -- ce que la personne dit d'elle-même
  self_age     smallint not null check (self_age between 18 and 120),
  self_country char(2) not null,

  -- ce que sa carte Audio Twin dit de son jumeau
  twin_age     smallint not null,
  twin_country char(2) not null,

  created_at   timestamptz not null default now()
);

create index if not exists twins_pair_key_idx on public.twins (pair_key) where confirmed;

create table if not exists public.matches (
  id         bigint generated always as identity primary key,
  pair_key   text not null unique,                 -- "<uuid plus petit>:<uuid plus grand>"
  a_id       uuid not null references public.twins(id) on delete cascade,
  b_id       uuid not null references public.twins(id) on delete cascade,
  mutual     boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.twins   enable row level security;
alter table public.matches enable row level security;
