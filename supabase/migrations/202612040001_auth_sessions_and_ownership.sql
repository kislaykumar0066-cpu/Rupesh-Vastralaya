-- Non-destructive auth migration: existing customer and order rows remain intact.
-- Legacy rows are linked only after a matching email has been verified by Supabase Auth.

begin;

alter table public.customers
  add column if not exists auth_user_id uuid references auth.users(id) on delete set null;

alter table public.orders
  add column if not exists auth_user_id uuid references auth.users(id) on delete set null;

create unique index if not exists customers_auth_user_id_uidx
  on public.customers (auth_user_id);

create index if not exists orders_auth_user_id_created_at_idx
  on public.orders (auth_user_id, created_at desc);

-- Admin membership is provisioned by a trusted operator using the server-only
-- Supabase secret key. No browser role or user metadata can grant membership.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now(),
  granted_by text
);

-- Opaque cookie IDs are stored as hashes. Supabase access/refresh tokens are
-- AES-GCM encrypted by the API before they are written here.
create table if not exists public.auth_sessions (
  session_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  access_token_encrypted text not null,
  refresh_token_encrypted text not null,
  csrf_token_hash text not null,
  expires_at timestamptz not null,
  absolute_expires_at timestamptz not null,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists auth_sessions_user_id_idx on public.auth_sessions (user_id);
create index if not exists auth_sessions_expiry_idx on public.auth_sessions (absolute_expires_at);

alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.admin_users enable row level security;
alter table public.auth_sessions enable row level security;

-- Remove legacy policies on these two tables so a permissive phone-number or
-- public policy cannot combine with the ownership policies below.
do $$
declare policy_row record;
begin
  for policy_row in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('customers', 'orders')
  loop
    execute format('drop policy if exists %I on %I.%I', policy_row.policyname, policy_row.schemaname, policy_row.tablename);
  end loop;
end $$;

create policy customers_read_self
  on public.customers for select to authenticated
  using ((select auth.uid()) = auth_user_id);

create policy customers_insert_self
  on public.customers for insert to authenticated
  with check ((select auth.uid()) = auth_user_id);

create policy customers_update_self
  on public.customers for update to authenticated
  using ((select auth.uid()) = auth_user_id)
  with check ((select auth.uid()) = auth_user_id);

create policy orders_read_self
  on public.orders for select to authenticated
  using ((select auth.uid()) = auth_user_id);

create policy orders_insert_self
  on public.orders for insert to authenticated
  with check ((select auth.uid()) = auth_user_id);

revoke all on public.admin_users from anon, authenticated;
revoke all on public.auth_sessions from anon, authenticated;
grant all on public.admin_users to service_role;
grant all on public.auth_sessions to service_role;

grant select, insert, update on public.customers to authenticated;
grant select, insert on public.orders to authenticated;

commit;
