-- Run once in the Supabase SQL editor (safe to run again). Run update-2-ads-payments.sql first.
-- Stores your Google AdSense details and which kind of ads to show.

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
