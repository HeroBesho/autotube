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
