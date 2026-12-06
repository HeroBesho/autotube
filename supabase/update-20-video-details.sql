-- Update 31: every video keeps a full record of how it was made (shown on the Library "Details" page).
alter table videos add column if not exists details jsonb;
