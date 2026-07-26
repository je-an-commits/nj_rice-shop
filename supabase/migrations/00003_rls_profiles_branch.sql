-- ============================================================
-- 003: Add branch_id to profiles + admin RLS
-- ============================================================

-- 1. Ensure profiles has all required columns
alter table public.profiles
  add column if not exists "role" text not null default 'Cashier',
  add column if not exists status text not null default 'Active',
  add column if not exists branch_id int
  references public.branch(id) on delete set null;

-- 2. Helper: check if the current user is Admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and "role" = 'Admin'
  );
$$;

-- 3. Helper: get current user's branch_id
create or replace function public.current_branch_id()
returns int
language sql
stable
as $$
  select branch_id from public.profiles
  where id = auth.uid();
$$;

-- 4. Replace profiles RLS with admin-aware policies
drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;

drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select using (
    id = auth.uid() or is_admin()
  );

drop policy if exists "profiles_insert" on public.profiles;
create policy "profiles_insert" on public.profiles
  for insert with check (is_admin());

drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_update" on public.profiles
  for update using (is_admin() or id = auth.uid());

drop policy if exists "profiles_delete" on public.profiles;
create policy "profiles_delete" on public.profiles
  for delete using (is_admin());

-- 5. Tighten other tables: admin-only write, all authenticated can read
drop policy if exists "Authenticated users can manage categories" on public.category;
drop policy if exists "category_select" on public.category;
create policy "category_select" on public.category for select using (auth.role() = 'authenticated');
drop policy if exists "category_insert" on public.category;
create policy "category_insert" on public.category for insert with check (is_admin());
drop policy if exists "category_update" on public.category;
create policy "category_update" on public.category for update using (is_admin());
drop policy if exists "category_delete" on public.category;
create policy "category_delete" on public.category for delete using (is_admin());

drop policy if exists "Authenticated users can manage products" on public.products;
drop policy if exists "products_select" on public.products;
create policy "products_select" on public.products for select using (auth.role() = 'authenticated');
drop policy if exists "products_insert" on public.products;
create policy "products_insert" on public.products for insert with check (auth.role() = 'authenticated');
drop policy if exists "products_update" on public.products;
create policy "products_update" on public.products for update using (auth.role() = 'authenticated');
drop policy if exists "products_delete" on public.products;
create policy "products_delete" on public.products for delete using (is_admin());

drop policy if exists "Authenticated users can manage branches" on public.branch;
drop policy if exists "branch_select" on public.branch;
create policy "branch_select" on public.branch for select using (auth.role() = 'authenticated');
drop policy if exists "branch_insert" on public.branch;
create policy "branch_insert" on public.branch for insert with check (is_admin());
drop policy if exists "branch_update" on public.branch;
create policy "branch_update" on public.branch for update using (is_admin());
drop policy if exists "branch_delete" on public.branch;
create policy "branch_delete" on public.branch for delete using (is_admin());

drop policy if exists "Authenticated users can manage inventory" on public.inventory;
drop policy if exists "inventory_select" on public.inventory;
create policy "inventory_select" on public.inventory for select using (auth.role() = 'authenticated');
drop policy if exists "inventory_insert" on public.inventory;
create policy "inventory_insert" on public.inventory for insert with check (auth.role() = 'authenticated');
drop policy if exists "inventory_update" on public.inventory;
create policy "inventory_update" on public.inventory for update using (auth.role() = 'authenticated');
drop policy if exists "inventory_delete" on public.inventory;
create policy "inventory_delete" on public.inventory for delete using (is_admin());

drop policy if exists "Authenticated users can manage inventory adjustments" on public.inventory_adjustments;
drop policy if exists "inventory_adjustments_select" on public.inventory_adjustments;
create policy "inventory_adjustments_select" on public.inventory_adjustments for select using (auth.role() = 'authenticated');
drop policy if exists "inventory_adjustments_insert" on public.inventory_adjustments;
create policy "inventory_adjustments_insert" on public.inventory_adjustments for insert with check (auth.role() = 'authenticated');
drop policy if exists "inventory_adjustments_update" on public.inventory_adjustments;
create policy "inventory_adjustments_update" on public.inventory_adjustments for update using (auth.role() = 'authenticated');
drop policy if exists "inventory_adjustments_delete" on public.inventory_adjustments;
create policy "inventory_adjustments_delete" on public.inventory_adjustments for delete using (is_admin());

-- 6. admin_set_user_role: SECURITY DEFINER so only admins can elevate roles
create or replace function public.admin_set_user_role(target_id uuid, new_role varchar)
returns void
language plpgsql
security definer
as $$
begin
  if not is_admin() then
    raise exception 'Only admins can change roles';
  end if;
  update public.profiles set "role" = new_role where id = target_id;
end;
$$;

-- 7. Update handle_new_user trigger to accept branch_id from metadata
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, username, "role", status, branch_id)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'role', 'Cashier'),
    'Active',
    nullif(new.raw_user_meta_data ->> 'branch_id', '')::int
  );
  return new;
end;
$$;
