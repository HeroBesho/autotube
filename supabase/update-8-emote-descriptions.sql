-- Lets each emote have a short note on when to use it, so the AI picks the right one.
-- Run once in the Supabase SQL editor. Safe to run again.
alter table emotes add column if not exists description text;
