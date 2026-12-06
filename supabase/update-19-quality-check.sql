-- Update 19: quality check result per video. ALREADY APPLIED to the live database (migration "videos_qc").
alter table public.videos add column if not exists qc jsonb;
