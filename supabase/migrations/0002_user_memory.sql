-- Migration: user_memory table
-- NOTE: This schema was applied manually via Supabase Dashboard.
-- This file is documentation only — it is NOT applied automatically.
-- Apply manually via Supabase Dashboard > SQL Editor if recreating the project.

create table if not exists user_memory (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  type       text not null,
  content    text not null,
  updated_at timestamptz not null default now(),
  unique (user_id, type)
);


-- CHECK constraint added manually via Dashboard after this file was first written.
-- Added 'onboarding_profile' on 13/08/2026 after discovering save-onboarding-profile
-- and the chat Edge Function's memory queries depended on it, but the constraint
-- (also added manually, undocumented) never allowed it — caused silent upsert
-- failures (Postgres error 23514) on every onboarding flush.
alter table user_memory add constraint user_memory_type_check
  check (type = any (array['pattern'::text, 'tension'::text, 'topic'::text, 'onboarding_profile'::text]));
alter table user_memory enable row level security;

create policy "usuario ve su memoria"
  on user_memory for all
  using (auth.uid() = user_id);

-- Required for Edge Functions using adminClient (service_role key)
-- to upsert memory without being blocked by RLS
grant all on user_memory to service_role;

-- Index for fast lookups by user (used in chat Edge Function on every request)
create index if not exists user_memory_user_id_type_idx on user_memory(user_id, type);
