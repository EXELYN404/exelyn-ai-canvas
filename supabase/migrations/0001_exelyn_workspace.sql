-- EXELYN-1P workspace: per-user conversation history and settings.
-- Every row is owned by auth.uid(); RLS makes the anon key safe in the browser.

create table if not exists public.exelyn_conversations (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null default 'Untitled',
  backend_id  text,
  messages    jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists exelyn_conversations_user_updated_idx
  on public.exelyn_conversations (user_id, updated_at desc);

create table if not exists public.exelyn_settings (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  settings    jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

alter table public.exelyn_conversations enable row level security;
alter table public.exelyn_settings enable row level security;

drop policy if exists exelyn_conversations_owner on public.exelyn_conversations;
create policy exelyn_conversations_owner on public.exelyn_conversations
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists exelyn_settings_owner on public.exelyn_settings;
create policy exelyn_settings_owner on public.exelyn_settings
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
