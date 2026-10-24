-- Lets api_keys hold the provider slots and each person's own Google app. Safe to run again.
alter table api_keys drop constraint if exists api_keys_provider_check;
alter table api_keys add constraint api_keys_provider_check
  check (provider in ('openai','fal','replicate','elevenlabs','youtube','script','voice','video','ytapp'));
