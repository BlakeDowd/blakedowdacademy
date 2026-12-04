-- Junior clinic roll + club email (participants / attendance notes).
-- Safe to run even if booking_settings already exists.

alter table public.booking_settings
  add column if not exists clinic_email text not null default '';

create table if not exists public.booking_clinic_players (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.booking_clinic_sessions (
  id uuid primary key default gen_random_uuid(),
  session_date date not null unique,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.booking_clinic_attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.booking_clinic_sessions (id) on delete cascade,
  player_id uuid not null references public.booking_clinic_players (id),
  note text not null default '',
  report text not null default '',
  unique (session_id, player_id)
);

alter table public.booking_clinic_players enable row level security;
alter table public.booking_clinic_sessions enable row level security;
alter table public.booking_clinic_attendance enable row level security;

revoke all on public.booking_clinic_players from anon, authenticated;
revoke all on public.booking_clinic_sessions from anon, authenticated;
revoke all on public.booking_clinic_attendance from anon, authenticated;

grant all on public.booking_clinic_players to service_role;
grant all on public.booking_clinic_sessions to service_role;
grant all on public.booking_clinic_attendance to service_role;

comment on table public.booking_clinic_players is
  'Standing junior clinic roster; coach ticks who attended and emails the club.';
