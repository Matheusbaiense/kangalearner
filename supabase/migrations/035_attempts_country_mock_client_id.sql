-- Migration 035: fix progress writes that fail in production.
--
-- question_attempts in prod has no `country` column (different baseline, 004
-- never applied, 025 missed it). The 028 trigger reads new.country, so EVERY
-- insert failed with 42703.
alter table public.question_attempts
  add column if not exists country varchar(2) not null default 'AU';

-- mock_sessions.id is a bigint in prod, but mobile sends a UUID as its
-- idempotency key. Give that key its own column. NULLs (web) never conflict.
alter table public.mock_sessions
  add column if not exists client_id uuid;

create unique index if not exists mock_sessions_user_client_unique
  on public.mock_sessions (user_id, client_id);
