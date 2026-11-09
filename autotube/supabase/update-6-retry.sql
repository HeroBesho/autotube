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
