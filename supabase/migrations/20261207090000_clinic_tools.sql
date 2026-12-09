-- Junior clinic: tools used this week + session notes for the club email.

alter table public.booking_settings
  add column if not exists clinic_tools jsonb not null default '["HackMotion","Capto","TrackMan","Sportsbox","Force plates","Video"]'::jsonb;

alter table public.booking_clinic_sessions
  add column if not exists tools text[] not null default '{}';

alter table public.booking_clinic_sessions
  add column if not exists notes text not null default '';

comment on column public.booking_settings.clinic_tools is
  'Coach catalog of clinic tools that can be ticked for a Thursday session.';
comment on column public.booking_clinic_sessions.tools is
  'Tools used in that Thursday clinic.';
comment on column public.booking_clinic_sessions.notes is
  'Coach notes for that Thursday clinic, included in the club email.';
