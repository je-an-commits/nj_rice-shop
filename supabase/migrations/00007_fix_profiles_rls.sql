-- ============================================================
-- 007: Fix profiles RLS — allow all authenticated users to read profiles
-- ============================================================

-- The previous policy (00003) only allowed admins to see all profiles.
-- Cashiers need to see usernames on reports and transactions.
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select using (auth.role() = 'authenticated');
