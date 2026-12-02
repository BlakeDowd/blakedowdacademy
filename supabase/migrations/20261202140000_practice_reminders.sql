-- Scheduled “time to practice” alerts for weekly planner days.

create table if not exists public.practice_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_date date not null,
  alert_at timestamptz not null,
  href text,
  title text not null default 'Time to practice',
  body text not null default 'Open the app and start today’s session.',
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, plan_date)
);

create index if not exists practice_reminders_due_idx
  on public.practice_reminders (alert_at)
  where sent_at is null;

alter table public.practice_reminders enable row level security;

drop policy if exists "practice_reminders_select_own" on public.practice_reminders;
create policy "practice_reminders_select_own" on public.practice_reminders
  for select to authenticated using (user_id = auth.uid());

grant select on public.practice_reminders to authenticated;
grant all on public.practice_reminders to service_role;

comment on table public.practice_reminders is
  'One reminder per user per plan day; cron sends Web Push around alert_at.';
