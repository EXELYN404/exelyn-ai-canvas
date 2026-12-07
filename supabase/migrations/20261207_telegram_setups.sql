-- EXELYN AI: per-user Telegram bot setup.
-- Bot tokens are server-only. There are no browser policies; the Vercel API
-- uses the service role key, and the webhook resolves a setup by its public id.

create table if not exists public.exelyn_telegram_setups (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null unique references auth.users (id) on delete cascade,
  setup_id          text not null unique,
  bot_id            bigint,
  bot_username      text,
  bot_token         text not null,
  webhook_secret    text not null,
  allowed_chat_ids  text not null default '',
  working_dir       text not null default '/workspace/project',
  agent_profile     text not null default 'default',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists exelyn_telegram_setups_setup_idx
  on public.exelyn_telegram_setups (setup_id);

alter table public.exelyn_telegram_setups enable row level security;

drop policy if exists exelyn_telegram_setups_service on public.exelyn_telegram_setups;
create policy exelyn_telegram_setups_service on public.exelyn_telegram_setups
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');
