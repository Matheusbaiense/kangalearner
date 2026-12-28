-- Migration 038: anonymous product events + admin usage reports.
--
-- Guests leave no server trace, so the admin panel could not tell whether people
-- use the product. One row per funnel step, keyed by a random browser id: no IP,
-- no email, no user id, no free text. `signed_in` only says whether a session
-- existed, so guest rows are never added on top of question_attempts/mock_sessions.
--
-- Written only by /api/usage and read only by the admin panel (service_role).

create table if not exists public.product_events (
  id         bigint generated always as identity primary key,
  anon_id    uuid        not null,
  event      text        not null check (event in (
               'visit', 'practice_started', 'practice_answered',
               'mock_started', 'mock_finished', 'signup')),
  state      text        check (state in ('WA','NSW','VIC','QLD','SA','TAS','ACT','NT')),
  passed     boolean,
  signed_in  boolean     not null default false,
  created_at timestamptz not null default now(),
  constraint product_events_passed_only_on_finish
    check ((event = 'mock_finished') = (passed is not null))
);

create index if not exists product_events_created_idx on public.product_events (created_at);
create index if not exists product_events_anon_idx on public.product_events (anon_id, created_at);

alter table public.product_events enable row level security;
revoke all on table public.product_events from public, anon, authenticated;
grant select, insert on table public.product_events to service_role;

-- Usage numbers for the last p_days calendar days, today included (Sydney time,
-- the same day boundary the client uses to send daily events once).
create or replace function public.get_admin_usage(p_days int)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with bounds as (
    select (date_trunc('day', now() at time zone 'Australia/Sydney')
            - make_interval(days => greatest(p_days, 1) - 1)) at time zone 'Australia/Sydney' as since
  ),
  ev as materialized (
    select e.* from public.product_events e where e.created_at >= (select since from bounds)
  ),
  qa as materialized (
    select a.user_id, a.state from public.question_attempts a
    where a.answered_at >= (select since from bounds)
  ),
  ms as materialized (
    select m.user_id, m.state, m.passed from public.mock_sessions m
    where m.completed_at >= (select since from bounds)
  ),
  browsers as (
    select anon_id,
      bool_or(event in ('practice_answered', 'mock_started', 'mock_finished')) as tried,
      bool_or(event in ('mock_started', 'mock_finished')) as started,
      bool_or(event = 'mock_finished') as finished,
      bool_or(event = 'signup') as signed_up
    from ev group by anon_id
  ),
  active_users as (select user_id from qa union select user_id from ms),
  -- Guests come from events, signed-in people from their own history.
  facts as (
    select state::text as state, anon_id as browser,
      case when event = 'practice_answered' and not signed_in then anon_id end as guest_learner,
      null::uuid as user_learner,
      (event = 'mock_finished' and not signed_in)::int as guest_mock,
      0 as user_mock,
      coalesce(passed, false)::int as passed
    from ev
    union all
    select state::text, null, null, user_id, 0, 0, 0 from qa
    union all
    select state::text, null, null, null, 0, 1, passed::int from ms
  ),
  takers as (
    select count(*) as mocks from ms group by user_id
    union all
    select count(*) from ev where event = 'mock_finished' and not signed_in group by anon_id
  ),
  by_state as (
    select state,
      count(distinct browser) as visitors,
      count(distinct guest_learner) + count(distinct user_learner) as practised,
      sum(guest_mock + user_mock) as finished,
      sum(passed * (guest_mock + user_mock)) as passed
    from facts group by state
  )
  select jsonb_build_object(
    'trackingSince', (select min(created_at) from public.product_events),
    'signups', (select count(*) from public.profiles
                where created_at >= (select since from bounds) and deleted_at is null),
    'visitors', (select count(*) from browsers),
    'returningVisitors', (
      select count(*) from browsers b where (
        select count(distinct (e.created_at at time zone 'Australia/Sydney')::date)
        from public.product_events e where e.anon_id = b.anon_id) > 1),
    'activeUsers', (select count(*) from active_users),
    'returningUsers', (
      select count(*) from active_users u where (
        select count(distinct (t.at at time zone 'Australia/Sydney')::date) from (
          select a.answered_at as at from public.question_attempts a where a.user_id = u.user_id
          union all
          select m.completed_at from public.mock_sessions m where m.user_id = u.user_id
        ) t) > 1),
    'practised', (select jsonb_build_object(
      'guest', count(distinct guest_learner), 'user', count(distinct user_learner)) from facts),
    'mocksStarted', (select jsonb_build_object(
      'guest', count(*) filter (where not signed_in), 'user', count(*) filter (where signed_in))
      from ev where event = 'mock_started'),
    'mocksFinished', (select jsonb_build_object(
      'guest', coalesce(sum(guest_mock), 0), 'user', coalesce(sum(user_mock), 0)) from facts),
    'mocksPassed', (select jsonb_build_object(
      'guest', coalesce(sum(passed * guest_mock), 0),
      'user', coalesce(sum(passed * user_mock), 0)) from facts),
    'mockTakers', (select count(*) from takers),
    'mocksPerPerson', (select jsonb_build_object(
      '1', count(*) filter (where mocks = 1),
      '2', count(*) filter (where mocks = 2),
      '3-5', count(*) filter (where mocks between 3 and 5),
      '6+', count(*) filter (where mocks >= 6)) from takers),
    'funnel', (select jsonb_build_object(
      'visited', count(*),
      'tried', count(*) filter (where tried),
      'started', count(*) filter (where started),
      'finished', count(*) filter (where finished),
      'signedUp', count(*) filter (where signed_up)) from browsers),
    'byState', (select coalesce(jsonb_agg(to_jsonb(s) order by s.visitors desc, s.practised desc), '[]')
      from by_state s)
  );
$$;

-- All-time activity for one page of the admin users table.
create or replace function public.get_admin_user_activity(p_user_ids uuid[])
returns table (user_id uuid, mocks bigint, answers bigint, last_activity timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select u.id, m.n, a.n, greatest(m.last_at, a.last_at)
  from unnest(p_user_ids) as u(id)
  cross join lateral (
    select count(*) as n, max(s.completed_at) as last_at
    from public.mock_sessions s where s.user_id = u.id
  ) m
  cross join lateral (
    select count(*) as n, max(q.answered_at) as last_at
    from public.question_attempts q where q.user_id = u.id
  ) a;
$$;

revoke all on function public.get_admin_usage(int) from public, anon, authenticated;
revoke all on function public.get_admin_user_activity(uuid[]) from public, anon, authenticated;
grant execute on function public.get_admin_usage(int) to service_role;
grant execute on function public.get_admin_user_activity(uuid[]) to service_role;
