-- Update 18: channels. ALREADY APPLIED to the live database (migrations "channels_foundation" and "api_keys_unique_with_channel").
-- This file is a summary for reference, not the exact text that was run.
--
-- * new table public.channels (owner_id, name, niche, description, audience, language, logo_url,
--   autopilot_enabled, autopilot_every_hours, next_run_at, approval, preferences, created_at), RLS on
-- * channel_id column on: videos, emotes, music_tracks, backgrounds, lessons, api_keys
-- * every existing user got "Channel 1"; existing rows and autopilot settings moved into it
-- * trigger default_channel_trg: a new row without channel_id gets the owner's first channel
-- * plans.max_channels (free 1, pro 3; the site never allows more than 3)
-- * create_story_job and create_video_job take p_channel uuid default null
-- * api_keys: unique nulls not distinct (user_id, provider, channel_id)
--   (account-level keys have channel_id null; the YouTube connection belongs to one channel)
--
-- Fix (migration "fix_default_channel_trigger", already applied): the safety-net trigger default_channel() read new.provider
-- on every table, which broke inserting videos, so no video could be started. It now only looks at provider on api_keys.
create or replace function public.default_channel() returns trigger language plpgsql as $$
declare want boolean := true;
begin
  if new.channel_id is null then
    if tg_table_name = 'api_keys' then
      want := (to_jsonb(new)->>'provider') = 'youtube';
    end if;
    if want then
      select id into new.channel_id from public.channels where owner_id = new.user_id order by created_at limit 1;
    end if;
  end if;
  return new;
end $$;
