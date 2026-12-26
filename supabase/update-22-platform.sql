-- Update 22: platform settings (admin), subscription locks, quests. Safe to run again.

-- One row of site-wide settings that only the owner account edits (through the server, never from the browser).
create table if not exists site_settings (
  id int primary key default 1 check (id = 1),
  max_channels int not null default 3 check (max_channels between 1 and 100),
  hidden_categories text[] not null default '{}',
  hidden_tabs text[] not null default '{}',
  hidden_api_cards text[] not null default '{}',
  credit_prices jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into site_settings (id) values (1) on conflict do nothing;
alter table site_settings enable row level security;

-- Features a plan does NOT include stay visible but locked (chains) for people on that plan.
alter table plans add column if not exists locked_categories text[] not null default '{}';
alter table plans add column if not exists locked_api_cards text[] not null default '{}';

create table if not exists quests (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  reward int not null check (reward between 1 and 100000),
  kind text not null check (kind in ('videos_created','videos_published','stories_created','categories_explored','channels_configured','keys_added','youtube_connected')),
  target int not null default 1 check (target between 1 and 100000),
  repeatable boolean not null default false,
  max_claims int check (max_claims is null or max_claims > 0),
  enabled boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists quest_claims (
  id bigint generated always as identity primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  quest_id uuid not null references quests(id) on delete cascade,
  reward int not null,
  claimed_at timestamptz not null default now()
);
create index if not exists quest_claims_user_quest on quest_claims (user_id, quest_id);
alter table quests enable row level security;
alter table quest_claims enable row level security;

-- What a person has really done, counted from the database (never from the browser).
create or replace function quest_metric(p_user uuid, p_kind text) returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0;
begin
  if p_kind = 'videos_created' then
    select count(*) into n from videos where user_id = p_user and status not in ('failed','blocked');
  elsif p_kind = 'videos_published' then
    select count(*) into n from videos where user_id = p_user and status = 'published';
  elsif p_kind = 'stories_created' then
    select count(*) into n from videos where user_id = p_user and story is not null and status not in ('failed','blocked');
  elsif p_kind = 'categories_explored' then
    select count(distinct category) into n from videos where user_id = p_user and category is not null and category <> '' and status not in ('failed','blocked');
  elsif p_kind = 'channels_configured' then
    select count(*) into n from channels where owner_id = p_user and coalesce(trim(niche), '') <> '';
  elsif p_kind = 'keys_added' then
    select count(distinct provider) into n from api_keys where user_id = p_user and provider not in ('youtube','ytapp');
  elsif p_kind = 'youtube_connected' then
    select count(*) into n from api_keys where user_id = p_user and provider = 'youtube';
  end if;
  return coalesce(n, 0);
end $$;

-- Repeatable quests only count what a person does AFTER they first see the quest, so old activity can never be cashed in.
create table if not exists quest_baselines (
  user_id uuid not null references profiles(id) on delete cascade,
  quest_id uuid not null references quests(id) on delete cascade,
  baseline int not null,
  primary key (user_id, quest_id)
);
alter table quest_baselines enable row level security;

-- The person's quests with real progress and claim counts, in one call.
create or replace function quest_overview(p_user uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  insert into quest_baselines (user_id, quest_id, baseline)
    select p_user, q.id, quest_metric(p_user, q.kind) from quests q where q.enabled and q.repeatable
    on conflict do nothing;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id, 'title', q.title, 'description', q.description, 'reward', q.reward, 'kind', q.kind, 'target', q.target,
    'repeatable', q.repeatable, 'max_claims', q.max_claims,
    'claims', c.n,
    'progress', greatest(0, quest_metric(p_user, q.kind) - case when q.repeatable then coalesce(b.baseline, 0) + c.n * q.target else 0 end)
  ) order by q.sort, q.created_at), '[]'::jsonb) into r
  from quests q
  cross join lateral (select count(*)::int as n from quest_claims where user_id = p_user and quest_id = q.id) c
  left join quest_baselines b on b.user_id = p_user and b.quest_id = q.id
  where q.enabled;
  return r;
end $$;

-- Pays a quest reward. Everything is checked here, inside one locked transaction, so a reward can never be paid twice.
create or replace function claim_quest(p_user uuid, p_quest uuid) returns int
language plpgsql security definer set search_path = public as $$
declare q quests%rowtype; claims int; progress int; base int := 0;
begin
  perform 1 from profiles where id = p_user for update; -- one claim at a time per person
  if not found then raise exception 'NO_PROFILE'; end if;
  select * into q from quests where id = p_quest;
  if not found or not q.enabled then raise exception 'NOT_AVAILABLE'; end if;
  select count(*) into claims from quest_claims where user_id = p_user and quest_id = p_quest;
  if not q.repeatable and claims >= 1 then raise exception 'ALREADY_CLAIMED'; end if;
  if q.max_claims is not null and claims >= q.max_claims then raise exception 'LIMIT_REACHED'; end if;
  if q.repeatable then
    insert into quest_baselines (user_id, quest_id, baseline) values (p_user, p_quest, quest_metric(p_user, q.kind)) on conflict do nothing;
    select baseline into base from quest_baselines where user_id = p_user and quest_id = p_quest;
  end if;
  progress := quest_metric(p_user, q.kind) - case when q.repeatable then base + claims * q.target else 0 end;
  if progress < q.target then raise exception 'NOT_DONE'; end if;
  update profiles set credits = credits + q.reward where id = p_user;
  insert into quest_claims (user_id, quest_id, reward) values (p_user, p_quest, q.reward);
  insert into credit_ledger (user_id, delta, reason, ref) values (p_user, q.reward, 'quest', p_quest::text);
  return q.reward;
end $$;

revoke all on function quest_metric(uuid, text), quest_overview(uuid), claim_quest(uuid, uuid) from public, anon, authenticated;

-- Starter quests (the owner can edit or delete them in the Admin tab).
insert into quests (title, description, reward, kind, target, repeatable, sort)
select * from (values
  ('Make your first video', 'Start any video.', 10, 'videos_created', 1, false, 1),
  ('Set up your first channel', 'Fill in what your channel is about (its niche) on the Channels tab.', 5, 'channels_configured', 1, false, 2),
  ('Explore categories', 'Make videos in 3 different categories.', 15, 'categories_explored', 3, false, 3),
  ('Keep creating', 'Every 5 videos you make earns this reward again.', 20, 'videos_created', 5, true, 4)
) v(title, description, reward, kind, target, repeatable, sort)
where not exists (select 1 from quests);
