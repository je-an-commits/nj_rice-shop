-- ============================================================
-- 002: Products, Inventory & Branches
-- ============================================================

-- 1. CATEGORIES
create table if not exists public.category (
  id int generated always as identity primary key,
  category_name varchar(255) not null unique,
  created_at timestamptz not null default now()
);

-- 2. PRODUCTS (no stock — that's per-branch in inventory)
create table if not exists public.products (
  id int generated always as identity primary key,
  product_name varchar(255) not null,
  product_slug varchar(255) not null unique,
  price numeric(10,2) not null,
  unit varchar(50) not null default 'kg',
  product_img text,
  status varchar(50) not null default 'Active',
  category_id int not null references public.category(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. BRANCHES
create table if not exists public.branch (
  id int generated always as identity primary key,
  branch_name varchar(255) not null,
  branch_slug varchar(255) not null unique,
  address text not null default '',
  status varchar(50) not null default 'Active',
  created_at timestamptz not null default now()
);

-- 4. INVENTORY (stock per product per branch)
create table if not exists public.inventory (
  product_id int not null references public.products(id) on delete cascade,
  branch_id int not null references public.branch(id) on delete cascade,
  stock numeric(10,3) not null default 0,
  primary key (product_id, branch_id)
);

-- 5. INVENTORY ADJUSTMENTS (audit log)
create table if not exists public.inventory_adjustments (
  id int generated always as identity primary key,
  product_id int not null references public.products(id) on delete cascade,
  branch_id int not null references public.branch(id) on delete cascade,
  previous_stock numeric(10,3) not null,
  new_stock numeric(10,3) not null,
  quantity numeric(10,3) not null,
  type varchar(50) not null check (type in ('add', 'remove', 'set')),
  reason text,
  adjusted_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- UPDATED_AT trigger function (shared)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_products_updated_at
  before update on products
  for each row execute function public.set_updated_at();

-- ROW LEVEL SECURITY
alter table public.category enable row level security;
alter table public.products enable row level security;
alter table public.branch enable row level security;
alter table public.inventory enable row level security;
alter table public.inventory_adjustments enable row level security;

create policy "Authenticated users can manage categories"
  on public.category for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

create policy "Authenticated users can manage products"
  on public.products for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

create policy "Authenticated users can manage branches"
  on public.branch for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

create policy "Authenticated users can manage inventory"
  on public.inventory for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

create policy "Authenticated users can manage inventory adjustments"
  on public.inventory_adjustments for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

-- INDEXES
create index if not exists products_category_idx on public.products (category_id);
create index if not exists products_slug_idx on public.products (product_slug);
create index if not exists inventory_branch_idx on public.inventory (branch_id);
create index if not exists inventory_adj_product_idx on public.inventory_adjustments (product_id, branch_id);
