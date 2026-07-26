-- ============================================================
-- 004: Settings tables (store_info, tax_settings, receipt_settings)
-- ============================================================

-- 1. STORE INFO
create table if not exists public.store_info (
  id         int primary key default 1 check (id = 1),
  store_name varchar(255) not null default 'Rice Shop',
  address    text,
  contact    varchar(100),
  email      varchar(255),
  tin        varchar(50),
  updated_at timestamptz not null default now()
);

-- 2. TAX SETTINGS
create table if not exists public.tax_settings (
  id               int primary key default 1 check (id = 1),
  rate             numeric(5,2) not null default 12,
  type             varchar(50) not null default 'VAT',
  include_in_price boolean not null default true,
  updated_at       timestamptz not null default now()
);

-- 3. RECEIPT SETTINGS
create table if not exists public.receipt_settings (
  id           int primary key default 1 check (id = 1),
  header       text not null default 'RICE SHOP',
  footer       text not null default 'Thank you for your patronage!',
  show_tax     boolean not null default true,
  show_address boolean not null default false,
  updated_at   timestamptz not null default now()
);

-- UPDATED_AT triggers
drop trigger if exists set_store_info_updated_at on public.store_info;
create trigger set_store_info_updated_at
  before update on public.store_info
  for each row execute function public.set_updated_at();

drop trigger if exists set_tax_settings_updated_at on public.tax_settings;
create trigger set_tax_settings_updated_at
  before update on public.tax_settings
  for each row execute function public.set_updated_at();

drop trigger if exists set_receipt_settings_updated_at on public.receipt_settings;
create trigger set_receipt_settings_updated_at
  before update on public.receipt_settings
  for each row execute function public.set_updated_at();

-- SEED DATA
insert into public.store_info (store_name, address, contact, email, tin)
values ('Rice Shop', '', '', '', '')
on conflict (id) do nothing;

insert into public.tax_settings (rate, type, include_in_price)
values (12, 'VAT', true)
on conflict (id) do nothing;

insert into public.receipt_settings (header, footer, show_tax, show_address)
values ('RICE SHOP', 'Thank you for your patronage!', true, false)
on conflict (id) do nothing;

-- ROW LEVEL SECURITY
alter table public.store_info enable row level security;
alter table public.tax_settings enable row level security;
alter table public.receipt_settings enable row level security;

drop policy if exists "store_info_select" on public.store_info;
create policy "store_info_select" on public.store_info for select using (auth.role() = 'authenticated');
drop policy if exists "store_info_update" on public.store_info;
create policy "store_info_update" on public.store_info for update using (is_admin());

drop policy if exists "tax_settings_select" on public.tax_settings;
create policy "tax_settings_select" on public.tax_settings for select using (auth.role() = 'authenticated');
drop policy if exists "tax_settings_update" on public.tax_settings;
create policy "tax_settings_update" on public.tax_settings for update using (is_admin());

drop policy if exists "receipt_settings_select" on public.receipt_settings;
create policy "receipt_settings_select" on public.receipt_settings for select using (auth.role() = 'authenticated');
drop policy if exists "receipt_settings_update" on public.receipt_settings;
create policy "receipt_settings_update" on public.receipt_settings for update using (is_admin());
