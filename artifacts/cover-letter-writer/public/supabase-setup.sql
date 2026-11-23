-- Cover Letter Writer: run once in a NEW Supabase project's SQL editor.
-- This script creates only four application tables; no letters are stored.
begin;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create or replace function public.is_admin()
returns boolean language sql stable
set search_path = public, pg_temp as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

create table public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (event_type in ('page_view','job_click','pdf_export')),
  job_id uuid,
  created_at timestamptz not null default now()
);
create table public.active_sessions (
  id uuid primary key,
  last_seen timestamptz not null default now()
);
create table public.pro_licenses (
  id uuid primary key default gen_random_uuid(),
  activation_key text not null unique,
  is_active boolean not null default true,
  device_fingerprint text,
  activated_at timestamptz,
  notes text not null default '',
  verification_token_hash text,
  created_at timestamptz not null default now()
);
create table public.job_listings (
  id uuid primary key default gen_random_uuid(),
  job_title text not null check (length(trim(job_title)) between 1 and 200),
  company_name text not null check (length(trim(company_name)) between 1 and 200),
  location text not null default '',
  summary text not null default '',
  apply_url text check (apply_url is null or apply_url ~ '^https://'),
  contact_email text,
  tier text not null default 'free' check (tier in ('free','pro')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.analytics_events (created_at, event_type);
create index on public.active_sessions (last_seen);
create index on public.job_listings (is_active, created_at desc);

alter table public.analytics_events enable row level security;
alter table public.active_sessions enable row level security;
alter table public.pro_licenses enable row level security;
alter table public.job_listings enable row level security;
revoke all on public.analytics_events from anon, authenticated;
revoke all on public.active_sessions from anon, authenticated;
revoke all on public.pro_licenses from anon, authenticated;
revoke all on public.job_listings from anon, authenticated;
grant select on public.analytics_events, public.active_sessions to authenticated;
grant select, insert, update, delete on public.pro_licenses, public.job_listings to authenticated;

create policy admin_read_events on public.analytics_events for select to authenticated
using (public.is_admin());
create policy admin_read_sessions on public.active_sessions for select to authenticated
using (public.is_admin());
create policy admin_manage_licenses on public.pro_licenses for all to authenticated
using (public.is_admin()) with check (public.is_admin());
create policy admin_manage_jobs on public.job_listings for all to authenticated
using (public.is_admin()) with check (public.is_admin());

create or replace function public.verify_pro(p_token text)
returns boolean language sql stable security definer
set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.pro_licenses
    where is_active and device_fingerprint is not null
      and verification_token_hash = encode(extensions.digest(p_token,'sha256'),'hex')
  );
$$;

create or replace function public.activate_pro(p_key text, p_device_fingerprint text, p_token text)
returns boolean language plpgsql security definer
set search_path = public, pg_temp as $$
declare license public.pro_licenses%rowtype;
begin
  if p_device_fingerprint is null or p_device_fingerprint !~ '^[a-f0-9]{64}$'
     or p_token is null or p_token !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid device verification';
  end if;
  select * into license from public.pro_licenses
  where activation_key = upper(trim(p_key)) for update;
  if not found or not license.is_active then
    raise exception 'Invalid or inactive Pro key';
  end if;
  if license.device_fingerprint is not null then
    if license.device_fingerprint <> p_device_fingerprint then
      raise exception 'Key already in use on another device';
    end if;
    if license.verification_token_hash is distinct from encode(extensions.digest(p_token,'sha256'),'hex') then
      raise exception 'Device verification failed';
    end if;
    return true;
  end if;
  update public.pro_licenses
  set device_fingerprint = p_device_fingerprint,
      verification_token_hash = encode(extensions.digest(p_token,'sha256'),'hex'),
      activated_at = now()
  where id = license.id;
  return true;
end;
$$;

create or replace function public.list_jobs(p_token text default null)
returns table (
  id uuid, job_title text, company_name text, location text, summary text,
  apply_url text, contact_email text, tier text, created_at timestamptz, locked boolean
)
language sql stable security definer set search_path = public, pg_temp as $$
  with access as (select public.verify_pro(p_token) as pro)
  select j.id,
    case when j.tier = 'free' or a.pro then j.job_title else 'Exclusive opportunity' end,
    case when j.tier = 'free' or a.pro then j.company_name else null end,
    case when j.tier = 'free' or a.pro then j.location else null end,
    case when j.tier = 'free' or a.pro then j.summary else null end,
    case when j.tier = 'free' or a.pro then j.apply_url else null end,
    case when j.tier = 'free' or a.pro then j.contact_email else null end,
    j.tier, j.created_at, j.tier = 'pro' and not a.pro
  from public.job_listings j cross join access a
  where j.is_active order by j.created_at desc;
$$;

create or replace function public.record_event(p_event_type text, p_job_id uuid default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_event_type is null or p_event_type not in ('page_view','job_click','pdf_export') then
    raise exception 'Unsupported event type';
  end if;
  if p_event_type = 'job_click' then
    if not exists(select 1 from public.job_listings where id = p_job_id and is_active) then
      raise exception 'Vacancy not found';
    end if;
  elsif p_job_id is not null then
    raise exception 'Vacancy ID not allowed for this event';
  end if;
  insert into public.analytics_events(event_type,job_id) values(p_event_type,p_job_id);
end;
$$;

create or replace function public.heartbeat(p_session_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.active_sessions(id,last_seen) values(p_session_id,now())
  on conflict(id) do update set last_seen = now();
  delete from public.active_sessions where last_seen < now() - interval '5 minutes';
end;
$$;

create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  return jsonb_build_object(
    'active_users',(select count(*) from public.active_sessions where last_seen > now() - interval '90 seconds'),
    'views_today',(select count(*) from public.analytics_events where event_type='page_view'
      and created_at >= date_trunc('day',now() at time zone 'UTC') at time zone 'UTC'),
    'views_7_days',(select count(*) from public.analytics_events where event_type='page_view'
      and created_at >= now() - interval '7 days'),
    'views_all_time',(select count(*) from public.analytics_events where event_type='page_view'),
    'pdf_exports',(select count(*) from public.analytics_events where event_type='pdf_export'),
    'job_clicks',(select count(*) from public.analytics_events where event_type='job_click')
  );
end;
$$;

revoke execute on function public.verify_pro(text) from public;
revoke execute on function public.activate_pro(text,text,text) from public;
revoke execute on function public.list_jobs(text) from public;
revoke execute on function public.record_event(text,uuid) from public;
revoke execute on function public.heartbeat(uuid) from public;
revoke execute on function public.admin_stats() from public;
grant execute on function public.verify_pro(text) to anon, authenticated;
grant execute on function public.activate_pro(text,text,text) to anon, authenticated;
grant execute on function public.list_jobs(text) to anon, authenticated;
grant execute on function public.record_event(text,uuid) to anon, authenticated;
grant execute on function public.heartbeat(uuid) to anon, authenticated;
grant execute on function public.admin_stats() to authenticated;
commit;

-- ADMIN SETUP (run separately after creating a Supabase Auth user):
-- update auth.users
-- set raw_app_meta_data = coalesce(raw_app_meta_data,'{}'::jsonb) || '{"role":"admin"}'::jsonb
-- where id = 'YOUR_ADMIN_USER_UUID';
-- Then sign out and back in. Never use user_metadata for admin privileges.
