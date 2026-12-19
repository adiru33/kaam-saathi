create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('worker', 'hirer')),
  full_name text not null check (char_length(full_name) between 2 and 70),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  service text not null,
  area text not null check (char_length(area) between 2 and 100),
  pin text check (pin is null or pin ~ '^[0-9]{6}$'),
  experience smallint not null default 0 check (experience between 0 and 70),
  bio text not null default '' check (char_length(bio) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  consented_at timestamptz not null default now(),
  verified_at timestamptz,
  moderated_by uuid references auth.users(id),
  moderation_note text check (moderation_note is null or char_length(moderation_note) <= 300),
  created_at timestamptz not null default now()
);

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  hirer_profile_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 100),
  service text not null,
  area text not null check (char_length(area) between 2 and 100),
  pin text check (pin is null or pin ~ '^[0-9]{6}$'),
  pay text not null default 'Discuss with hirer' check (char_length(pay) <= 70),
  details text not null default '' check (char_length(details) <= 600),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'closed')),
  moderated_by uuid references auth.users(id),
  moderation_note text check (moderation_note is null or char_length(moderation_note) <= 300),
  created_at timestamptz not null default now()
);

create table if not exists public.work_stories (
  id uuid primary key default gen_random_uuid(),
  author_name text not null check (char_length(author_name) between 2 and 70),
  service text not null,
  title text not null check (char_length(title) between 3 and 90),
  story text not null check (char_length(story) between 8 and 600),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  moderated_by uuid references auth.users(id),
  moderation_note text check (moderation_note is null or char_length(moderation_note) <= 300),
  created_at timestamptz not null default now()
);

create table if not exists public.coordinators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);

create table if not exists public.public_rate_limits (
  bucket_hash text not null,
  action text not null,
  hits integer not null default 0,
  expires_at timestamptz not null,
  primary key (bucket_hash, action)
);

create table if not exists public.contact_events (
  id bigint generated always as identity primary key,
  listing_type text not null check (listing_type in ('worker', 'job')),
  listing_id uuid not null,
  requester_hash text not null,
  created_at timestamptz not null default now()
);

create unique index if not exists profiles_phone_role_active_uidx on public.profiles(phone, role) where status <> 'rejected';
create index if not exists profiles_public_search_idx on public.profiles(service, area, pin) where role = 'worker' and status = 'approved';
create index if not exists jobs_public_search_idx on public.jobs(service, area, pin) where status = 'approved';
create index if not exists profiles_pending_idx on public.profiles(created_at) where status = 'pending';
create index if not exists jobs_pending_idx on public.jobs(created_at) where status = 'pending';
create index if not exists stories_pending_idx on public.work_stories(created_at) where status = 'pending';

alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.work_stories enable row level security;
alter table public.coordinators enable row level security;
alter table public.public_rate_limits enable row level security;
alter table public.contact_events enable row level security;

revoke all on public.profiles, public.jobs, public.work_stories, public.coordinators, public.public_rate_limits, public.contact_events from anon, authenticated;
grant select (id, role, full_name, service, area, pin, experience, bio, status, verified_at, created_at) on public.profiles to anon, authenticated;
grant select (id, hirer_profile_id, title, service, area, pin, pay, details, status, created_at) on public.jobs to anon, authenticated;
grant select (id, author_name, service, title, story, status, created_at) on public.work_stories to anon, authenticated;

drop policy if exists "verified worker directory" on public.profiles;
create policy "verified worker directory" on public.profiles for select to anon, authenticated
  using (role = 'worker' and status = 'approved' and verified_at is not null);

drop policy if exists "approved local jobs" on public.jobs;
create policy "approved local jobs" on public.jobs for select to anon, authenticated
  using (status = 'approved');

drop policy if exists "approved work stories" on public.work_stories;
create policy "approved work stories" on public.work_stories for select to anon, authenticated
  using (status = 'approved');

create or replace view public.public_workers with (security_invoker = true) as
  select id, full_name, service, area, pin, experience, bio, verified_at, created_at
  from public.profiles where role = 'worker' and status = 'approved' and verified_at is not null;

create or replace view public.public_jobs with (security_invoker = true) as
  select id, title, service, area, pin, pay, details, created_at
  from public.jobs where status = 'approved';

create or replace view public.public_stories with (security_invoker = true) as
  select id, author_name, service, title, story, created_at
  from public.work_stories where status = 'approved';

grant select on public.public_workers, public.public_jobs, public.public_stories to anon, authenticated;

create or replace function public.consume_public_limit(p_bucket text, p_action text, p_limit integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  hit_count integer;
begin
  delete from public.public_rate_limits where expires_at < now();
  insert into public.public_rate_limits(bucket_hash, action, hits, expires_at)
  values (p_bucket, p_action, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (bucket_hash, action) do update
    set hits = case when public.public_rate_limits.expires_at < now() then 1 else public.public_rate_limits.hits + 1 end,
        expires_at = now() + make_interval(secs => p_window_seconds)
  returning hits into hit_count;
  return hit_count <= p_limit;
end;
$$;
revoke all on function public.consume_public_limit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_public_limit(text, text, integer, integer) to service_role;
