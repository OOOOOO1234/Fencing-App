-- TouchStat account schema for Neon (Auth + Data API).
-- Apply to a branch after Neon Auth and the Data API are enabled on it.
-- Every row belongs to the signed-in user; auth.user_id() comes from the Data API JWT.

create table if not exists public.bouts (
  user_id text not null default auth.user_id(),
  id text not null,
  title text not null,
  side text not null check (side in ('left', 'right')),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.playlists (
  user_id text not null default auth.user_id(),
  id text not null,
  name text not null,
  bout_ids jsonb not null default '[]',
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.invites (
  user_id text not null default auth.user_id(),
  id text not null,
  bout_id text not null,
  token text not null,
  role text not null default 'coach',
  label text,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.bouts enable row level security;
alter table public.playlists enable row level security;
alter table public.invites enable row level security;

create policy bouts_owner on public.bouts for all to authenticated
  using (user_id = (select auth.user_id())) with check (user_id = (select auth.user_id()));
create policy playlists_owner on public.playlists for all to authenticated
  using (user_id = (select auth.user_id())) with check (user_id = (select auth.user_id()));
create policy invites_owner on public.invites for all to authenticated
  using (user_id = (select auth.user_id())) with check (user_id = (select auth.user_id()));

grant select, insert, update, delete on public.bouts, public.playlists, public.invites to authenticated;
