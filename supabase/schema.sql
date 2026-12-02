-- À exécuter une fois dans Supabase → SQL Editor.
-- Les fonctions Netlify utilisent la clé service_role : RLS activé sans aucune
-- policy = personne d'autre (clé anon, navigateur) ne peut lire la table.

create extension if not exists pgcrypto;

create table if not exists public.twins (
  id                uuid primary key default gen_random_uuid(),
  share_id          text not null unique,          -- id du lien wrapped-share
  manage_token      uuid not null unique default gen_random_uuid(), -- lien confirmer/supprimer
  email             text not null,
  contact           text not null,                 -- ce que le jumeau verra en cas de match
  confirmed         boolean not null default false,

  -- ce que la personne dit d'elle-même
  self_age          smallint not null check (self_age between 18 and 120),
  self_sign         text not null,
  self_city         text not null,
  self_country      char(2) not null,
  self_joined_month smallint check (self_joined_month between 1 and 12),
  self_joined_year  smallint check (self_joined_year between 2006 and 2100),
  self_listens      text,

  -- ce que sa carte Spotify dit de son jumeau
  twin_age          smallint not null,
  twin_sign         text not null,
  twin_city         text not null,
  twin_country      char(2) not null,
  twin_joined_month smallint check (twin_joined_month between 1 and 12),
  twin_joined_year  smallint,
  twin_listens      text,

  overlap           smallint,                      -- "you overlap with N top artists"
  created_at        timestamptz not null default now()
);

create index if not exists twins_self_country_idx on public.twins (self_country) where confirmed;
create index if not exists twins_twin_country_idx on public.twins (twin_country) where confirmed;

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
