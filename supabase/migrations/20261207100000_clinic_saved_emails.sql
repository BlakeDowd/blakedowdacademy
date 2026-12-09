-- Remember club emails so the coach can pick one later.

alter table public.booking_settings
  add column if not exists clinic_emails jsonb not null default '[]'::jsonb;

comment on column public.booking_settings.clinic_emails is
  'Saved junior-clinic club emails the coach can select later.';
