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
  share_weight boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists connections (
  member_id uuid primary key references members(id) on delete cascade,
  provider text not null check (provider in ('whoop','oura','garmin')),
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
  weight_kg real,
  primary key (member_id, day)
);
