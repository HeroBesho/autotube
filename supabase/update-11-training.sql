-- Update 11: Training tab (saved drawings) and Right/Wrong feedback (the admin Fix list). Run once in the Supabase SQL editor.
create table if not exists public.drawings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  prompt text,
  shapes jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);
alter table public.drawings enable row level security;
drop policy if exists "drawings own" on public.drawings;
create policy "drawings own" on public.drawings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  user_email text,
  area text not null,                 -- 'training', 'video', ...
  verdict text not null check (verdict in ('right','wrong')),
  item_ref text,                      -- video id or drawing name
  prompt text,
  payload jsonb,
  note text,
  status text not null default 'open' check (status in ('open','fixed')),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
drop policy if exists "feedback insert own" on public.feedback;
create policy "feedback insert own" on public.feedback for insert with check (auth.uid() = user_id);
create index if not exists feedback_status_idx on public.feedback (status, created_at desc);
