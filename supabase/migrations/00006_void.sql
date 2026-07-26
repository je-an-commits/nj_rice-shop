-- ============================================================
-- 006: Void requests + transaction void support
-- ============================================================

-- 1. Add status and void columns to transactions
alter table public.transactions add column if not exists status varchar(50) not null default 'Completed';
alter table public.transactions add column if not exists voided_at timestamptz;
alter table public.transactions add column if not exists voided_by uuid references public.profiles(id) on delete set null;

-- 2. Void requests table
create table if not exists public.void_requests (
  id             int generated always as identity primary key,
  transaction_id int not null references public.transactions(id) on delete cascade,
  requested_by   uuid not null references public.profiles(id) on delete cascade,
  reason         text not null,
  status         varchar(50) not null default 'Pending',
  reviewed_by    uuid references public.profiles(id) on delete set null,
  reviewed_at    timestamptz,
  created_at     timestamptz not null default now()
);

-- 3. RLS for void_requests
alter table public.void_requests enable row level security;

create policy "void_requests_select" on public.void_requests
  for select using (
    is_admin() or requested_by = auth.uid()
  );

create policy "void_requests_insert" on public.void_requests
  for insert with check (auth.role() = 'authenticated');

create policy "void_requests_update" on public.void_requests
  for update using (is_admin());

create policy "void_requests_delete" on public.void_requests
  for delete using (is_admin());
