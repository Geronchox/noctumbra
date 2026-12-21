-- Esquema de las tres tablas que se crearon desde el panel en el MVP.
-- Para instalaciones nuevas. En una base existente, comparar el esquema primero.
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Nueva conversación',
  created_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create table public.usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  count integer not null default 0,
  unique (user_id, date)
);

create index conversations_user_id_idx on public.conversations (user_id);
create index messages_conversation_time_idx on public.messages (conversation_id, created_at);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.usage enable row level security;

create policy "Cada persona gestiona sus conversaciones"
  on public.conversations for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Cada persona accede a los mensajes de sus conversaciones"
  on public.messages for all to authenticated
  using (exists (
    select 1 from public.conversations
    where conversations.id = messages.conversation_id
      and conversations.user_id = auth.uid()
  ));

grant select, insert, update, delete on public.conversations to authenticated;
grant select, insert on public.messages to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.conversations, public.messages to service_role;

-- Las Edge Functions administran las cuotas, incluido el contador global de 0003.
revoke all on public.usage, public.daily_usage from public, anon, authenticated;
grant select, insert, update on public.usage to service_role;
revoke execute on function public.increment_daily_usage() from public, anon, authenticated;
grant execute on function public.increment_daily_usage() to service_role;
