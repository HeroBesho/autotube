-- Sound and music library (Studio > Sounds).
-- Every row carries its licence. Only licences that allow monetized videos are stored: CC0, public domain, CC BY (with attribution).
create table if not exists sound_library (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('music', 'sfx', 'ambience')),
  title text not null,
  category text not null,
  mood text,
  tags text[] not null default '{}',
  duration_sec numeric,
  format text not null default 'mp3',
  size_bytes bigint,
  bpm int,
  source text not null,              -- 'generated' (made by our own code) or 'openverse'
  source_id text not null,
  source_url text,                   -- page of the original
  creator text,
  licence text not null,             -- readable name, e.g. 'CC0 1.0'
  licence_code text not null check (licence_code in ('cc0', 'pdm', 'by', 'original')),
  licence_url text,
  attribution text,                  -- text to copy into the video description (needed for CC BY)
  monetizable boolean not null default true,
  storage_path text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (source, source_id)
);
create index if not exists sound_library_kind_idx on sound_library (kind, category);
create index if not exists sound_library_tags_idx on sound_library using gin (tags);
alter table sound_library enable row level security;
drop policy if exists "signed-in users read sounds" on sound_library;
create policy "signed-in users read sounds" on sound_library for select to authenticated using (active);

create table if not exists sound_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  sound_id uuid not null references sound_library(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, sound_id)
);
alter table sound_favorites enable row level security;
drop policy if exists "own favorites" on sound_favorites;
create policy "own favorites" on sound_favorites for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- the owner presses "Build / refresh" on the Sounds tab; the worker picks the request up
alter table site_settings add column if not exists sound_build_requested_at timestamptz;
alter table site_settings add column if not exists sound_build_status jsonb;

-- private bucket: files are handed out through short-lived signed links
insert into storage.buckets (id, name, public) values ('sound-library', 'sound-library', false) on conflict (id) do nothing;
