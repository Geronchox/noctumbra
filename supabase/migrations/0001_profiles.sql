-- Migration: profiles table
-- NOTE: This schema was applied manually via Supabase Dashboard.
-- This file is documentation only — it is NOT applied automatically.
-- Apply manually via Supabase Dashboard > SQL Editor if recreating the project.

create table if not exists profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  push_token   text,
  last_seen_at timestamptz
);

alter table profiles enable row level security;

create policy "usuario ve su perfil"
  on profiles for all
  using (auth.uid() = id);

-- Required for Edge Functions using adminClient (service_role key)
-- to write to this table despite RLS targeting auth.uid()
grant all on profiles to service_role;
