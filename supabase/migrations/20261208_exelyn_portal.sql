-- EXELYN Portal: OpenAI-compatible API keys, device authorization, and usage.
-- Keys are stored as SHA-256 hashes. The plaintext sk-exelyn- token is only
-- returned once, and a device code keeps its plaintext only until the CLI
-- exchanges it. All tables are service-role only; the browser uses the
-- authenticated Vercel API routes instead of touching these rows directly.

create table if not exists public.exelyn_portal_api_keys (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  name          text not null default 'EXELYN Portal',
  key_prefix    text not null,
  key_hash      text not null unique,
  last_used_at  timestamptz,
  created_at    timestamptz not null default now(),
  is_active     boolean not null default true
);

create index if not exists exelyn_portal_api_keys_user_idx
  on public.exelyn_portal_api_keys (user_id, created_at desc);

create index if not exists exelyn_portal_api_keys_hash_idx
  on public.exelyn_portal_api_keys (key_hash);

alter table public.exelyn_portal_api_keys enable row level security;

drop policy if exists exelyn_portal_api_keys_service on public.exelyn_portal_api_keys;
create policy exelyn_portal_api_keys_service on public.exelyn_portal_api_keys
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

create table if not exists public.exelyn_device_auth_codes (
  id                 uuid primary key default gen_random_uuid(),
  device_code        text not null unique,
  user_code          text not null unique,
  client_name        text not null default 'EXELYN AGENT',
  user_id            uuid references auth.users (id) on delete set null,
  generated_api_key  text,
  status             text not null default 'pending'
                     check (status in ('pending', 'approved', 'denied', 'expired')),
  expires_at         timestamptz not null,
  created_at         timestamptz not null default now(),
  approved_at        timestamptz
);

create index if not exists exelyn_device_auth_codes_user_code_idx
  on public.exelyn_device_auth_codes (user_code);

create index if not exists exelyn_device_auth_codes_expires_idx
  on public.exelyn_device_auth_codes (expires_at);

alter table public.exelyn_device_auth_codes enable row level security;

drop policy if exists exelyn_device_auth_codes_service on public.exelyn_device_auth_codes;
create policy exelyn_device_auth_codes_service on public.exelyn_device_auth_codes
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

create table if not exists public.exelyn_portal_usage (
  user_id            uuid not null references auth.users (id) on delete cascade,
  period             text not null,
  request_count      integer not null default 0,
  prompt_tokens      bigint not null default 0,
  completion_tokens  bigint not null default 0,
  updated_at         timestamptz not null default now(),
  primary key (user_id, period)
);

alter table public.exelyn_portal_usage enable row level security;

drop policy if exists exelyn_portal_usage_service on public.exelyn_portal_usage;
create policy exelyn_portal_usage_service on public.exelyn_portal_usage
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

-- Atomically reserve one request in the current UTC month. A limit of 0 means
-- unlimited; the row still records usage.
create or replace function public.exelyn_portal_consume(
  p_user_id uuid,
  p_limit integer
)
returns table(allowed boolean, used integer, period text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_period text := to_char(timezone('utc', now()), 'YYYY-MM');
  v_used integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  select u.request_count
    into v_used
    from public.exelyn_portal_usage u
   where u.user_id = p_user_id
     and u.period = v_period;

  if v_used is null then
    insert into public.exelyn_portal_usage (user_id, period, request_count)
    values (p_user_id, v_period, 1);
    return query select true, 1, v_period;
    return;
  end if;

  if p_limit > 0 and v_used >= p_limit then
    return query select false, v_used, v_period;
    return;
  end if;

  update public.exelyn_portal_usage u
     set request_count = u.request_count + 1,
         updated_at = now()
   where u.user_id = p_user_id
     and u.period = v_period;

  return query select true, v_used + 1, v_period;
end;
$$;

revoke all on function public.exelyn_portal_consume(uuid, integer) from public;
grant execute on function public.exelyn_portal_consume(uuid, integer) to service_role;
