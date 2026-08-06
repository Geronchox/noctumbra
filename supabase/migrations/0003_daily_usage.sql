-- Global daily message ceiling: protects aggregate Gemini API spend
-- across ALL users, separate from the per-user 50/day limit in `usage`.
-- Atomic by INSERT ... ON CONFLICT ... DO UPDATE to avoid race conditions
-- under concurrent requests.

create table public.daily_usage (
  date  date primary key,
  count integer not null default 0
);

create or replace function public.increment_daily_usage()
returns integer
language plpgsql
security definer
as $$
declare
  new_count integer;
begin
  insert into public.daily_usage (date, count)
  values (current_date, 1)
  on conflict (date)
  do update set count = daily_usage.count + 1
  returning count into new_count;

  return new_count;
end;
$$;

-- Sin RLS habilitado, la tabla queda expuesta por default vía PostgREST.
-- Deny-all: solo se accede a través de increment_daily_usage() (security definer),
-- llamada desde el service role en la Edge Function.
alter table public.daily_usage enable row level security;
