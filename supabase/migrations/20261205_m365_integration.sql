-- EXELYN AI: Microsoft 365 integration tokens per user.
create table if not exists public.user_integrations (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null unique references auth.users (id) on delete cascade,
  provider      text not null default 'azure',
  access_token  text not null,
  refresh_token text not null,
  expires_at    timestamptz not null,
  scopes        text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table public.user_integrations enable row level security;

drop policy if exists user_integrations_owner_read on public.user_integrations;
create policy user_integrations_owner_read on public.user_integrations
  for select
  using (auth.uid() = user_id);

-- Writes are performed server-side with the service role key; no client writes.
drop policy if exists user_integrations_service_write on public.user_integrations;
create policy user_integrations_service_write on public.user_integrations
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');
