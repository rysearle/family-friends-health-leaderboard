create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_hash text not null unique,
  session_version int not null default 1,
  timezone text not null default 'UTC',
  share_steps boolean not null default true,
  share_sleep boolean not null default true,
  share_hrv boolean not null default true,
  share_rhr boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists connections (
  member_id uuid primary key references members(id) on delete cascade,
  provider text not null check (provider in ('whoop','oura','garmin','apple')),
  secret text not null,               -- encrypted, see lib/crypto.ts
  last_synced_at timestamptz,
  last_attempt_at timestamptz,
  error text,
  lock_id uuid,
  lock_until timestamptz
);
create table if not exists daily (
  member_id uuid not null references members(id) on delete cascade,
  day date not null,
  steps int,
  sleep_minutes int,
  hrv real,
  rhr real,
  primary key (member_id, day)
);

-- Email login. Safe to run on a database that already has the tables above.
alter table members add column if not exists email text;
create unique index if not exists members_email_key on members (lower(email));
create table if not exists login_codes (
  member_id uuid primary key references members(id) on delete cascade,
  code_hash text,                     -- null once used
  expires_at timestamptz not null,
  attempts int not null default 0,
  sent_at timestamptz not null default now(),
  hour_started_at timestamptz not null default now(),
  sent_this_hour int not null default 1
);

-- Profiles. Safe to run again. Null until someone picks, see lib/looks.ts.
alter table members add column if not exists shape smallint;
alter table members add column if not exists colour smallint;

-- Workouts. Safe to run again.
alter table daily add column if not exists workout_minutes int;
alter table daily add column if not exists long_workouts int;

-- Past weeks. Safe to run again. Who won each day of a settled week, by member id, and no health numbers.
create table if not exists weeks (
  monday date primary key,
  winners jsonb not null,             -- {"steps": {"2026-12-21": ["<member id>"]}, ...}
  saved_at timestamptz not null default now()
);

-- Reactions to a day's win. Safe to run again.
create table if not exists cheers (
  member_id uuid not null references members(id) on delete cascade, -- who sent it
  day date not null,
  metric text not null check (metric in ('steps','workouts','sleep')),
  emoji text not null,
  winners text not null,              -- member ids of who had won when it was sent
  sent_at timestamptz not null default now(),
  primary key (member_id, day, metric, emoji)
);

-- The Monday email. Safe to run again.
alter table members add column if not exists weekly_email boolean not null default true;
alter table members add column if not exists weekly_sent date; -- the Monday of the last week they were sent

-- Apple Health. Safe to run on a database that already has the tables above.
alter table connections drop constraint if exists connections_provider_check;
alter table connections add constraint connections_provider_check check (provider in ('whoop','oura','garmin','apple'));
