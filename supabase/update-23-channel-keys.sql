-- Update 70: every channel can have its own API setup. Already applied.
-- A setup copied without its secret key is marked incomplete until the key is added.
alter table public.api_keys add column if not exists incomplete boolean not null default false;
