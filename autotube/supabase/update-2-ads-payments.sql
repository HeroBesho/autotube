-- Run this once in the Supabase SQL editor (safe to run again).
-- Adds image ads, a per-plan "show ads" switch and a payment link for the Plan page.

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
