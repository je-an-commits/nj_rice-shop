-- ============================================================
-- 005: POS — transactions and transaction_items
-- ============================================================

-- 1. TRANSACTIONS
create table if not exists public.transactions (
  id               int generated always as identity primary key,
  transaction_code varchar(50) not null unique,
  user_id          uuid not null references public.profiles(id) on delete restrict,
  branch_id        int references public.branch(id) on delete set null,
  subtotal         numeric(10,2) not null,
  tax              numeric(10,2) not null default 0,
  total            numeric(10,2) not null,
  tendered         numeric(10,2) not null,
  change           numeric(10,2) not null,
  payment_method   varchar(50) not null default 'Cash',
  customer_name    text,
  created_at       timestamptz not null default now()
);

-- 2. TRANSACTION ITEMS
create table if not exists public.transaction_items (
  id             int generated always as identity primary key,
  transaction_id int not null references public.transactions(id) on delete cascade,
  product_id     int not null references public.products(id) on delete restrict,
  product_name   varchar(255) not null,
  quantity       numeric(10,3) not null,
  unit           varchar(50) not null,
  unit_price     numeric(10,2) not null,
  total_price    numeric(10,2) not null,
  created_at     timestamptz not null default now()
);

-- ROW LEVEL SECURITY
alter table public.transactions enable row level security;
alter table public.transaction_items enable row level security;

-- Transactions: admins see all, cashiers see own branch
drop policy if exists "transactions_select" on public.transactions;
create policy "transactions_select" on public.transactions
  for select using (
    is_admin() or branch_id = current_branch_id()
  );

drop policy if exists "transactions_insert" on public.transactions;
create policy "transactions_insert" on public.transactions
  for insert with check (auth.role() = 'authenticated');

drop policy if exists "transactions_update" on public.transactions;
create policy "transactions_update" on public.transactions
  for update using (is_admin());

drop policy if exists "transactions_delete" on public.transactions;
create policy "transactions_delete" on public.transactions
  for delete using (is_admin());

-- Transaction items: admins see all, cashiers see their branch's items
drop policy if exists "transaction_items_select" on public.transaction_items;
create policy "transaction_items_select" on public.transaction_items
  for select using (
    exists (
      select 1 from public.transactions t
      where t.id = transaction_id
      and (is_admin() or t.branch_id = current_branch_id())
    )
  );

drop policy if exists "transaction_items_insert" on public.transaction_items;
create policy "transaction_items_insert" on public.transaction_items
  for insert with check (auth.role() = 'authenticated');

drop policy if exists "transaction_items_delete" on public.transaction_items;
create policy "transaction_items_delete" on public.transaction_items
  for delete using (is_admin());
