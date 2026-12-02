-- Daily / weekly habit tracker with optional reminder alerts.

create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  notes text,
  -- 0=Sun … 6=Sat; empty / null means every day
  days_of_week smallint[] not null default '{}',
  remind_time time,
  timezone text not null default 'Australia/Sydney',
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists habits_user_active_idx
  on public.habits (user_id)
  where active = true;

create table if not exists public.habit_completions (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  completed_on date not null,
  completed_at timestamptz not null default now(),
  unique (habit_id, completed_on)
);

create index if not exists habit_completions_user_day_idx
  on public.habit_completions (user_id, completed_on desc);

create table if not exists public.habit_reminder_sends (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  remind_on date not null,
  sent_at timestamptz not null default now(),
  unique (habit_id, remind_on)
);

alter table public.habits enable row level security;
alter table public.habit_completions enable row level security;
alter table public.habit_reminder_sends enable row level security;

drop policy if exists "habits_select_own" on public.habits;
create policy "habits_select_own" on public.habits
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "habits_insert_own" on public.habits;
create policy "habits_insert_own" on public.habits
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "habits_update_own" on public.habits;
create policy "habits_update_own" on public.habits
  for update to authenticated using (user_id = auth.uid());

drop policy if exists "habits_delete_own" on public.habits;
create policy "habits_delete_own" on public.habits
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists "habit_completions_select_own" on public.habit_completions;
create policy "habit_completions_select_own" on public.habit_completions
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "habit_completions_insert_own" on public.habit_completions;
create policy "habit_completions_insert_own" on public.habit_completions
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "habit_completions_delete_own" on public.habit_completions;
create policy "habit_completions_delete_own" on public.habit_completions
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.habits to authenticated;
grant select, insert, delete on public.habit_completions to authenticated;
grant all on public.habits to service_role;
grant all on public.habit_completions to service_role;
grant all on public.habit_reminder_sends to service_role;

comment on table public.habits is
  'Personal habit tracker; remind_time + timezone drive “have you completed this?” push alerts.';
