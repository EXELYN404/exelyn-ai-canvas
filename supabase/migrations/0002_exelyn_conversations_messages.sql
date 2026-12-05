-- EXELYN AI: permanent, user-scoped conversation + message storage.
-- Single Source of Truth in Supabase Postgres. Rows are owned by auth.uid();
-- RLS makes the anon key safe in the browser. Data survives logout, cache
-- clears and device switches, and is removed ONLY by an explicit Delete.

create table if not exists public.conversations (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  title      text not null default 'New Chat',
  model      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists conversations_user_updated_idx
  on public.conversations (user_id, updated_at desc);

create table if not exists public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references auth.users (id) on delete cascade,
  role            text not null check (role in ('user', 'assistant', 'system', 'tool')),
  content         text not null,
  attachments     jsonb not null default '[]'::jsonb,
  created_at      timestamptz not null default now()
);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

drop policy if exists conversations_owner on public.conversations;
create policy conversations_owner on public.conversations
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists messages_owner on public.messages;
create policy messages_owner on public.messages
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
