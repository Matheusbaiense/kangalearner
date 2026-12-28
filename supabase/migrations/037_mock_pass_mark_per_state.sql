-- Migration 037: judge mock_sessions.passed by the state's official pass mark.
--
-- 022 used 80% for every state. The marks below mirror getMockFormat() in
-- packages/core/src/mockFormat.ts (a test compares both). They scale with the
-- number of questions, so older clients sending 30 questions are still accepted.
--
-- DEPLOY ORDER: apply before the web deploy that sends licence_type.
-- Rows saved before this migration keep the `passed` they were stored with.

-- Motorcycle mocks use a generic 24/30. Clients that do not send it are car.
alter table public.mock_sessions
  add column if not exists licence_type varchar(10) not null default 'car';

alter table public.mock_sessions
  drop constraint if exists mock_sessions_licence_type_check;
alter table public.mock_sessions
  add constraint mock_sessions_licence_type_check
  check (licence_type in ('car', 'motorcycle'));

create or replace function public.enforce_mock_session_integrity()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  -- Default: WA car, motorcycle in every state, and unknown states.
  v_min_correct bigint := 24;
  v_questions   bigint := 30;
begin
  if new.total is null or new.total <= 0 then
    raise exception 'invalid_total' using errcode = '22023';
  end if;

  if new.score is null or new.score < 0 or new.score > new.total then
    raise exception 'invalid_score' using errcode = '22023';
  end if;

  if new.licence_type is distinct from 'motorcycle' then
    case new.state
      when 'NSW' then v_min_correct := 41; v_questions := 45;
      when 'VIC' then v_min_correct := 25; v_questions := 32;
      when 'QLD' then v_min_correct := 27; v_questions := 30;
      when 'SA'  then v_min_correct := 40; v_questions := 50;
      when 'TAS' then v_min_correct := 27; v_questions := 30;
      when 'ACT' then v_min_correct := 31; v_questions := 35;
      when 'NT'  then v_min_correct := 26; v_questions := 30;
      else null;
    end case;
  end if;

  -- Same as score >= ceil(min_correct * total / questions), without rounding.
  new.passed := new.score * v_questions >= v_min_correct * new.total;
  return new;
end;
$$;

drop trigger if exists mock_sessions_enforce_integrity on public.mock_sessions;
create trigger mock_sessions_enforce_integrity
  before insert or update of score, total, passed, state, licence_type on public.mock_sessions
  for each row
  execute function public.enforce_mock_session_integrity();
