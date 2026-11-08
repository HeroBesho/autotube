-- Your own background photos for Character Story videos.
-- Run once in the Supabase SQL editor. Safe to run again.
create table if not exists backgrounds (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  name        text not null,
  path        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists backgrounds_user_idx on backgrounds(user_id);
alter table backgrounds enable row level security;   -- no policies: only the server (service role) reads or writes
