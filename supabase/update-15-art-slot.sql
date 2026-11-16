-- Update 15: the "Drawing AI" key slot used by the Training tab to paint real pictures. Safe to run again.
alter table api_keys drop constraint if exists api_keys_provider_check;
alter table api_keys add constraint api_keys_provider_check
  check (provider in ('openai','fal','replicate','elevenlabs','youtube','script','voice','video','ytapp','art'));
