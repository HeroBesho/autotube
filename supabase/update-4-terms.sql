-- Run once in the Supabase SQL editor (safe to run again).
-- Records when each person accepted the Terms and Privacy Policy, and which version.

alter table profiles add column if not exists terms_accepted_at timestamptz;
alter table profiles add column if not exists terms_version text;

-- New accounts that ticked the box on the sign-up card are recorded as accepted straight away.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  start_credits int;
  accepted boolean := coalesce(new.raw_user_meta_data->>'accepted_terms', '') = 'true';
begin
  select monthly_credits into start_credits from plans where id = 'free';
  insert into profiles (id, email, signup_source, preferences, credits, terms_accepted_at, terms_version)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_app_meta_data->>'provider', 'email'),
    jsonb_strip_nulls(jsonb_build_object('niche', new.raw_user_meta_data->>'niche')),
    coalesce(start_credits, 30),
    case when accepted then now() end,
    case when accepted then new.raw_user_meta_data->>'terms_version' end
  );
  return new;
end $$;
