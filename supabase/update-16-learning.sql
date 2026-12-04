-- Update 20: the AI reviews each video (5 good, 5 bad), keeps the lessons, reads view counts and copies hits.
create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('good','bad')),
  text text not null,
  source_video uuid,
  created_at timestamptz not null default now()
);
create index if not exists lessons_user_kind on public.lessons (user_id, kind, created_at desc);
alter table public.lessons enable row level security;

alter table public.videos
  add column if not exists review jsonb,
  add column if not exists views integer,
  add column if not exists likes integer,
  add column if not exists stats_at timestamptz,
  add column if not exists cloned_at timestamptz,
  add column if not exists parent_id uuid;
