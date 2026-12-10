-- Update 35: videos can wait for the person to review the script.
alter table public.videos drop constraint if exists videos_status_check;
alter table public.videos add constraint videos_status_check
  check (status = any (array['queued','writing','safety','rendering','voicing','uploading','published','failed','blocked','review']));
