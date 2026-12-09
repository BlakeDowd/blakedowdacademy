-- Remember coach notes for scholarship lessons listed on the junior-clinic club email.

create table if not exists public.booking_clinic_scholarships (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.booking_clinic_sessions (id) on delete cascade,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  note text not null default '',
  unique (session_id, booking_id)
);

alter table public.booking_clinic_scholarships enable row level security;
revoke all on public.booking_clinic_scholarships from anon, authenticated;
grant all on public.booking_clinic_scholarships to service_role;

comment on table public.booking_clinic_scholarships is
  'Coach notes for diary scholarship lessons on a Thursday clinic week, included in the club email.';
