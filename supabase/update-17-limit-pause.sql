-- Update 22: videos and autopilot wait when a free AI limit is used up.
alter table public.profiles add column if not exists paused_until timestamptz;
