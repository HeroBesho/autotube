-- AutoTube database schema. Run this once in the Supabase SQL editor.
-- Security model:
--   * Users can read only their own rows.
--   * Anything involving money, credits, API keys or admin data is written by the
--     server with the service-role key, never directly by the browser.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- enums
do $$ begin
  create type app_role as enum ('user', 'admin');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- plans
create table if not exists plans (
  id                text primary key,
  name              text not null,
  price_usd         numeric(8,2) not null default 0,
  monthly_credits   int not null default 0,
  daily_video_limit int,                      -- null = unlimited
  active            boolean not null default true,
  sort              int not null default 0
);

insert into plans (id, name, price_usd, monthly_credits, daily_video_limit, sort) values
  ('free', 'Free', 0, 30, 3, 0)
on conflict (id) do nothing;

-- ---------------------------------------------------------------- profiles
create table if not exists profiles (
  id                   uuid primary key references auth.users(id) on delete cascade,
  email                text not null,
  role                 app_role not null default 'user',
  plan_id              text not null default 'free' references plans(id),
  credits              int not null default 30 check (credits >= 0),
  autopilot_enabled    boolean not null default false,
  autopilot_every_hours int not null default 8 check (autopilot_every_hours between 1 and 168),
  next_run_at          timestamptz,
  preferences          jsonb not null default '{}'::jsonb,
  signup_source        text,
  created_at           timestamptz not null default now()
);

alter table profiles enable row level security;

drop policy if exists "own profile" on profiles;
create policy "own profile" on profiles for select using (auth.uid() = id);

drop policy if exists "own autopilot settings" on profiles;
create policy "own autopilot settings" on profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- Users may change only these columns themselves. Role, plan and credits are server-only.
revoke update on profiles from anon, authenticated;
grant update (autopilot_enabled, autopilot_every_hours, preferences) on profiles to authenticated;

-- Create a profile whenever someone signs up.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  start_credits int;
begin
  select monthly_credits into start_credits from plans where id = 'free';
  insert into profiles (id, email, signup_source, preferences, credits)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_app_meta_data->>'provider', 'email'),
    jsonb_strip_nulls(jsonb_build_object('niche', new.raw_user_meta_data->>'niche')),
    coalesce(start_credits, 30)
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ---------------------------------------------------------------- api keys (encrypted by the server)
create table if not exists api_keys (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  provider    text not null check (provider in ('openai','fal','replicate','elevenlabs','youtube','script','voice','video','ytapp','art')),
  ciphertext  text not null,
  last4       text,
  label       text,                         -- e.g. YouTube channel name
  created_at  timestamptz not null default now(),
  unique (user_id, provider)
);

-- RLS on with NO policies: the browser can never read this table.
alter table api_keys enable row level security;

-- ---------------------------------------------------------------- videos
create table if not exists videos (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references profiles(id) on delete cascade,
  status           text not null default 'queued'
                   check (status in ('queued','writing','safety','rendering','voicing','uploading','published','failed','blocked')),
  source           text not null default 'manual' check (source in ('manual','auto')),
  prompt           text,
  category         text,
  duration_sec     int not null default 30,
  is_series        boolean not null default false,
  series_id        uuid,
  title            text,
  description      text,
  thumbnail_url    text,
  video_url        text,
  youtube_video_id text,
  error            text,
  credits_spent    int not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists videos_user_created on videos (user_id, created_at desc);
create index if not exists videos_status on videos (status) where status in ('queued');

alter table videos enable row level security;
drop policy if exists "own videos" on videos;
create policy "own videos" on videos for select using (auth.uid() = user_id);

-- ---------------------------------------------------------------- credits
create table if not exists credit_ledger (
  id         bigserial primary key,
  user_id    uuid not null references profiles(id) on delete cascade,
  delta      int not null,
  reason     text not null,
  ref        text,
  created_at timestamptz not null default now()
);

alter table credit_ledger enable row level security;
drop policy if exists "own ledger" on credit_ledger;
create policy "own ledger" on credit_ledger for select using (auth.uid() = user_id);

-- ---------------------------------------------------------------- redeem codes (admin-made)
create table if not exists redeem_codes (
  code        text primary key,
  credits     int not null default 0,
  plan_id     text references plans(id),
  max_uses    int not null default 1,
  used_count  int not null default 0,
  expires_at  timestamptz,
  created_by  uuid references profiles(id),
  created_at  timestamptz not null default now()
);

create table if not exists redemptions (
  code      text not null references redeem_codes(code) on delete cascade,
  user_id   uuid not null references profiles(id) on delete cascade,
  at        timestamptz not null default now(),
  primary key (code, user_id)
);

alter table redeem_codes enable row level security;
alter table redemptions  enable row level security;

-- ---------------------------------------------------------------- payout settings (admin only, singleton)
create table if not exists payout_settings (
  id             int primary key default 1 check (id = 1),
  account_holder text,
  bank_name      text,
  account_details text,
  notes          text,
  updated_at     timestamptz not null default now()
);
insert into payout_settings (id) values (1) on conflict do nothing;
alter table payout_settings enable row level security;

-- ---------------------------------------------------------------- atomic job creation
-- Checks credits and the plan's daily limit, deducts credits and queues the video in one step.
create or replace function create_video_job(
  p_user uuid, p_source text, p_prompt text, p_category text, p_duration int,
  p_is_series boolean, p_series_id uuid, p_thumbnail text, p_cost int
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

  insert into videos (user_id, source, prompt, category, duration_sec, is_series, series_id, thumbnail_url, credits_spent)
  values (p_user, p_source, nullif(p_prompt, ''), p_category, p_duration, p_is_series, p_series_id, p_thumbnail, p_cost)
  returning id into new_id;

  insert into credit_ledger (user_id, delta, reason, ref) values (p_user, -p_cost, 'video', new_id::text);
  return new_id;
end $$;

-- Marks a video as failed/blocked and gives the credits back.
create or replace function fail_video(p_video uuid, p_status text, p_error text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v videos%rowtype;
begin
  select * into v from videos where id = p_video for update;
  if not found or v.status in ('failed','blocked','published') then return; end if;

  update videos set status = p_status, error = p_error, updated_at = now(), credits_spent = 0 where id = p_video;
  if v.credits_spent > 0 then
    update profiles set credits = credits + v.credits_spent where id = v.user_id;
    insert into credit_ledger (user_id, delta, reason, ref) values (v.user_id, v.credits_spent, 'refund', p_video::text);
  end if;
end $$;

-- Redeem a code once per user.
create or replace function redeem_code(p_user uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c redeem_codes%rowtype;
begin
  select * into c from redeem_codes where code = upper(trim(p_code)) for update;
  if not found then raise exception 'INVALID_CODE'; end if;
  if c.expires_at is not null and c.expires_at < now() then raise exception 'EXPIRED_CODE'; end if;
  if c.used_count >= c.max_uses then raise exception 'CODE_USED_UP'; end if;
  if exists (select 1 from redemptions where code = c.code and user_id = p_user) then raise exception 'ALREADY_REDEEMED'; end if;

  insert into redemptions (code, user_id) values (c.code, p_user);
  update redeem_codes set used_count = used_count + 1 where code = c.code;

  if c.credits > 0 then
    update profiles set credits = credits + c.credits where id = p_user;
    insert into credit_ledger (user_id, delta, reason, ref) values (p_user, c.credits, 'code', c.code);
  end if;
  if c.plan_id is not null then
    update profiles set plan_id = c.plan_id where id = p_user;
  end if;
  return jsonb_build_object('credits', c.credits, 'plan_id', c.plan_id);
end $$;

-- These run only from the server (service role).
revoke all on function create_video_job(uuid,text,text,text,int,boolean,uuid,text,int) from public, anon, authenticated;
revoke all on function fail_video(uuid,text,text) from public, anon, authenticated;
revoke all on function redeem_code(uuid,text) from public, anon, authenticated;

-- ---------------------------------------------------------------- storage for thumbnails
insert into storage.buckets (id, name, public)
values ('thumbnails', 'thumbnails', true)
on conflict (id) do nothing;

drop policy if exists "users upload own thumbnails" on storage.objects;
create policy "users upload own thumbnails" on storage.objects for insert to authenticated
  with check (bucket_id = 'thumbnails' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------- admin access
-- Admin access is decided by the app from the ADMIN_EMAIL setting (verified email only).
-- The `role` column is not used for access control, so there is nothing to run here.

-- ---------------------------------------------------------------- ads and payments (see update-2-ads-payments.sql)

alter table plans add column if not exists show_ads boolean not null default false;
update plans set show_ads = true where id = 'free' and show_ads = false
  and not exists (select 1 from plans where show_ads = true);

alter table payout_settings add column if not exists payment_link text;

create table if not exists ads (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  image_url   text not null,
  link_url    text not null,
  active      boolean not null default true,
  clicks      int not null default 0,
  created_at  timestamptz not null default now()
);
alter table ads enable row level security;   -- no policies: only the server (service role) reads or writes ads

create or replace function bump_ad_click(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare dest text;
begin
  update ads set clicks = clicks + 1 where id = p_id and active returning link_url into dest;
  return dest;
end $$;
revoke all on function bump_ad_click(uuid) from public, anon, authenticated;

insert into storage.buckets (id, name, public)
values ('ads', 'ads', true)
on conflict (id) do nothing;

-- ---------------------------------------------------------------- adsense (see update-3-adsense.sql)

create table if not exists ad_settings (
  id             int primary key default 1 check (id = 1),
  mode           text not null default 'own' check (mode in ('own', 'adsense', 'both')),
  adsense_client text,
  slot_top       text,
  slot_bottom    text,
  updated_at     timestamptz not null default now()
);
insert into ad_settings (id) values (1) on conflict do nothing;
alter table ad_settings enable row level security;   -- server only

-- ---------------------------------------------------------------- terms acceptance (see update-4-terms.sql)
alter table profiles add column if not exists terms_accepted_at timestamptz;
alter table profiles add column if not exists terms_version text;

-- New accounts that ticked the box on the sign-up card are recorded as accepted straight away.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  start_credits int;
  accepted boolean := coalesce(new.raw_user_meta_data->>'accepted_terms', '') = 'true';
begin
  select monthly_credits into start_credits from plans where id = 'free';
  insert into profiles (id, email, signup_source, preferences, credits, terms_accepted_at, terms_version)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_app_meta_data->>'provider', 'email'),
    jsonb_strip_nulls(jsonb_build_object('niche', new.raw_user_meta_data->>'niche')),
    coalesce(start_credits, 30),
    case when accepted then now() end,
    case when accepted then new.raw_user_meta_data->>'terms_version' end
  );
  return new;
end $$;
-- Retry button support: saved script, saved finished render, and a function that re-queues a failed video.
-- Run once in the Supabase SQL editor. Safe to run again.

alter table videos add column if not exists plan jsonb;
alter table videos add column if not exists render_path text;
alter table videos add column if not exists retries int not null default 0;

-- Private bucket that holds a finished render until it is published, so a failed upload can resume.
insert into storage.buckets (id, name, public)
values ('renders', 'renders', false)
on conflict (id) do nothing;

create or replace function retry_video(p_video uuid, p_user uuid, p_cost int) returns void
language plpgsql security definer set search_path = public as $$
declare
  v           videos%rowtype;
  prof        profiles%rowtype;
  day_limit   int;
  today_count int;
begin
  select * into v from videos where id = p_video and user_id = p_user for update;
  if not found or v.status <> 'failed' then raise exception 'NOT_RETRYABLE'; end if;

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
  update videos
     set status = 'queued', error = null, credits_spent = p_cost, retries = retries + 1, updated_at = now()
   where id = p_video;
  insert into credit_ledger (user_id, delta, reason, ref) values (p_user, -p_cost, 'video', p_video::text);
end $$;

revoke all on function retry_video(uuid,uuid,int) from public, anon, authenticated;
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
-- Lets each emote have a short note on when to use it, so the AI picks the right one.
-- Run once in the Supabase SQL editor. Safe to run again.
alter table emotes add column if not exists description text;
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

-- Daily credit refresh, unlimited-credit plans, and per-plan hidden tabs.
-- Run once in the Supabase SQL editor. Safe to run again.

alter table plans add column if not exists unlimited_credits boolean not null default false;
alter table plans add column if not exists hidden_tabs text[] not null default '{}';
alter table profiles add column if not exists credits_refreshed_at timestamptz not null default now();

-- How a plan's credits come back: 'daily' (top up every day), 'monthly', or 'never'. Existing paid plans stay monthly.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'plans' and column_name = 'credit_refresh') then
    alter table plans add column credit_refresh text not null default 'daily' check (credit_refresh in ('daily','monthly','never'));
    update plans set credit_refresh = 'monthly' where id <> 'free';
  end if;
end $$;

-- Tops the person's credits up to their plan's amount when a new day (or month) has started.
-- Credits above the plan amount (from codes or admin gifts) are never taken away.
create or replace function refresh_credits(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  prof profiles%rowtype;
  pl   plans%rowtype;
  due  boolean;
begin
  select * into prof from profiles where id = p_user for update;
  if not found then return; end if;
  select * into pl from plans where id = prof.plan_id;
  if not found or pl.unlimited_credits or pl.credit_refresh = 'never' then return; end if;

  if pl.credit_refresh = 'daily' then
    due := prof.credits_refreshed_at < (date_trunc('day', now() at time zone 'utc') at time zone 'utc');
  else
    due := prof.credits_refreshed_at < (date_trunc('month', now() at time zone 'utc') at time zone 'utc');
  end if;
  if not due then return; end if;

  if prof.credits < pl.monthly_credits then
    update profiles set credits = pl.monthly_credits, credits_refreshed_at = now() where id = p_user;
    insert into credit_ledger (user_id, delta, reason, ref) values (p_user, pl.monthly_credits - prof.credits, 'refresh', null);
  else
    update profiles set credits_refreshed_at = now() where id = p_user;
  end if;
end $$;
revoke all on function refresh_credits(uuid) from public, anon, authenticated;

-- Videos now refresh the credits first, and charge nothing on a plan with unlimited credits.
create or replace function create_video_job(
  p_user uuid, p_source text, p_prompt text, p_category text, p_duration int,
  p_is_series boolean, p_series_id uuid, p_thumbnail text, p_cost int
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  prof        profiles%rowtype;
  pl          plans%rowtype;
  cost        int;
  today_count int;
  new_id      uuid;
begin
  perform refresh_credits(p_user);
  select * into prof from profiles where id = p_user for update;
  if not found then raise exception 'NO_PROFILE'; end if;
  select * into pl from plans where id = prof.plan_id;
  cost := case when coalesce(pl.unlimited_credits, false) then 0 else p_cost end;
  if prof.credits < cost then raise exception 'NO_CREDITS'; end if;

  if pl.daily_video_limit is not null then
    select count(*) into today_count from videos
      where user_id = p_user and status <> 'failed' and status <> 'blocked'
        and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
    if today_count >= pl.daily_video_limit then raise exception 'DAILY_LIMIT'; end if;
  end if;

  if cost > 0 then update profiles set credits = credits - cost where id = p_user; end if;

  insert into videos (user_id, source, prompt, category, duration_sec, is_series, series_id, thumbnail_url, credits_spent)
  values (p_user, p_source, nullif(p_prompt, ''), p_category, p_duration, p_is_series, p_series_id, p_thumbnail, cost)
  returning id into new_id;

  if cost > 0 then insert into credit_ledger (user_id, delta, reason, ref) values (p_user, -cost, 'video', new_id::text); end if;
  return new_id;
end $$;

create or replace function create_story_job(
  p_user uuid, p_prompt text, p_category text, p_duration int, p_cost int, p_story jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  prof        profiles%rowtype;
  pl          plans%rowtype;
  cost        int;
  today_count int;
  new_id      uuid;
begin
  perform refresh_credits(p_user);
  select * into prof from profiles where id = p_user for update;
  if not found then raise exception 'NO_PROFILE'; end if;
  select * into pl from plans where id = prof.plan_id;
  cost := case when coalesce(pl.unlimited_credits, false) then 0 else p_cost end;
  if prof.credits < cost then raise exception 'NO_CREDITS'; end if;

  if pl.daily_video_limit is not null then
    select count(*) into today_count from videos
      where user_id = p_user and status <> 'failed' and status <> 'blocked'
        and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
    if today_count >= pl.daily_video_limit then raise exception 'DAILY_LIMIT'; end if;
  end if;

  if cost > 0 then update profiles set credits = credits - cost where id = p_user; end if;

  insert into videos (user_id, source, prompt, category, duration_sec, is_series, credits_spent, mode, story)
  values (p_user, 'manual', nullif(p_prompt, ''), p_category, p_duration, false, cost, 'story', p_story)
  returning id into new_id;

  if cost > 0 then insert into credit_ledger (user_id, delta, reason, ref) values (p_user, -cost, 'video', new_id::text); end if;
  return new_id;
end $$;

create or replace function retry_video(p_video uuid, p_user uuid, p_cost int) returns void
language plpgsql security definer set search_path = public as $$
declare
  v           videos%rowtype;
  prof        profiles%rowtype;
  pl          plans%rowtype;
  cost        int;
  today_count int;
begin
  perform refresh_credits(p_user);
  select * into v from videos where id = p_video and user_id = p_user for update;
  if not found or v.status <> 'failed' then raise exception 'NOT_RETRYABLE'; end if;

  select * into prof from profiles where id = p_user for update;
  if not found then raise exception 'NO_PROFILE'; end if;
  select * into pl from plans where id = prof.plan_id;
  cost := case when coalesce(pl.unlimited_credits, false) then 0 else p_cost end;
  if prof.credits < cost then raise exception 'NO_CREDITS'; end if;

  if pl.daily_video_limit is not null then
    select count(*) into today_count from videos
      where user_id = p_user and status <> 'failed' and status <> 'blocked'
        and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
    if today_count >= pl.daily_video_limit then raise exception 'DAILY_LIMIT'; end if;
  end if;

  if cost > 0 then update profiles set credits = credits - cost where id = p_user; end if;
  update videos
     set status = 'queued', error = null, credits_spent = cost, retries = retries + 1, updated_at = now()
   where id = p_video;
  if cost > 0 then insert into credit_ledger (user_id, delta, reason, ref) values (p_user, -cost, 'video', p_video::text); end if;
end $$;

revoke all on function create_video_job(uuid,text,text,text,int,boolean,uuid,text,int) from public, anon, authenticated;
revoke all on function create_story_job(uuid,text,text,int,int,jsonb) from public, anon, authenticated;
revoke all on function retry_video(uuid,uuid,int) from public, anon, authenticated;
-- Update 11: Training tab (saved drawings) and Right/Wrong feedback (the admin Fix list). Run once in the Supabase SQL editor.
create table if not exists public.drawings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  prompt text,
  shapes jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);
alter table public.drawings enable row level security;
drop policy if exists "drawings own" on public.drawings;
create policy "drawings own" on public.drawings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  user_email text,
  area text not null,                 -- 'training', 'video', ...
  verdict text not null check (verdict in ('right','wrong')),
  item_ref text,                      -- video id or drawing name
  prompt text,
  payload jsonb,
  note text,
  status text not null default 'open' check (status in ('open','fixed')),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
drop policy if exists "feedback insert own" on public.feedback;
create policy "feedback insert own" on public.feedback for insert with check (auth.uid() = user_id);
create index if not exists feedback_status_idx on public.feedback (status, created_at desc);
-- Update 15: the "Drawing AI" key slot used by the Training tab to paint real pictures. Safe to run again.
alter table api_keys drop constraint if exists api_keys_provider_check;
alter table api_keys add constraint api_keys_provider_check
  check (provider in ('openai','fal','replicate','elevenlabs','youtube','script','voice','video','ytapp','art'));
