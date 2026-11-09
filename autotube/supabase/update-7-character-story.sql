-- Character Story mode: your own character emotes, your music tracks, and story videos.
-- Run once in the Supabase SQL editor. Safe to run again.

alter table videos add column if not exists mode text not null default 'classic';
alter table videos add column if not exists story jsonb;

create table if not exists emotes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  name        text not null,
  path        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists emotes_user_idx on emotes(user_id);
alter table emotes enable row level security;   -- no policies: only the server (service role) reads or writes

create table if not exists music_tracks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  name        text not null,
  path        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists music_user_idx on music_tracks(user_id);
alter table music_tracks enable row level security;

-- Emotes are shown on the site, so their bucket is public (file names are random). Music stays private.
insert into storage.buckets (id, name, public) values ('characters', 'characters', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('music', 'music', false) on conflict (id) do nothing;

-- Queues one Character Story video: same credit and daily-limit rules as any other video.
create or replace function create_story_job(
  p_user uuid, p_prompt text, p_category text, p_duration int, p_cost int, p_story jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  prof        profiles%rowtype;
  day_limit   int;
  today_count int;
  new_id      uuid;
begin
  select * into prof from profiles where id = p_user for update;
  if not found then raise exception 'NO_PROFILE'; end if;
  if prof.credits < p_cost then raise exception 'NO_CREDITS'; end if;

  select daily_video_limit into day_limit from plans where id = prof.plan_id;
  if day_limit is not null then
    select count(*) into today_count from videos
      where user_id = p_user
        and status <> 'failed' and status <> 'blocked'
        and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
    if today_count >= day_limit then raise exception 'DAILY_LIMIT'; end if;
  end if;

  update profiles set credits = credits - p_cost where id = p_user;

  insert into videos (user_id, source, prompt, category, duration_sec, is_series, credits_spent, mode, story)
  values (p_user, 'manual', nullif(p_prompt, ''), p_category, p_duration, false, p_cost, 'story', p_story)
  returning id into new_id;

  insert into credit_ledger (user_id, delta, reason, ref) values (p_user, -p_cost, 'video', new_id::text);
  return new_id;
end $$;

revoke all on function create_story_job(uuid,text,text,int,int,jsonb) from public, anon, authenticated;
