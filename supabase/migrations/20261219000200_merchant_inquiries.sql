alter table public.profiles
  add column if not exists auth_user_id uuid references auth.users(id) on delete set null,
  add column if not exists inbox_enabled boolean not null default false;

create unique index if not exists profiles_auth_user_id_uidx
  on public.profiles(auth_user_id) where auth_user_id is not null;

create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  worker_profile_id uuid not null references public.profiles(id) on delete cascade,
  sender_name text not null check (char_length(sender_name) between 2 and 70),
  sender_phone text not null check (sender_phone ~ '^[6-9][0-9]{9}$'),
  message text not null check (char_length(message) between 3 and 500),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists inquiries_worker_inbox_idx
  on public.inquiries(worker_profile_id, created_at desc);

alter table public.inquiries enable row level security;
revoke all on public.inquiries from anon, authenticated;
grant all on public.inquiries to service_role;
grant select (inbox_enabled) on public.profiles to anon, authenticated;

create or replace view public.public_workers with (security_invoker = true) as
  select id, full_name, service, area, pin, experience, bio, verified_at, created_at, inbox_enabled
  from public.profiles where role = 'worker' and status = 'approved' and verified_at is not null;

grant select on public.public_workers to anon, authenticated;
