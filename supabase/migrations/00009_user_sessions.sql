-- ============================================================
-- User sessions tracking for active users monitoring
-- ============================================================

CREATE TABLE IF NOT EXISTS user_sessions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE UNIQUE,
  username    VARCHAR(255) NOT NULL,
  role        VARCHAR(50) NOT NULL,
  branch_name VARCHAR(255),
  logged_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY user_sessions_select ON user_sessions
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY user_sessions_insert ON user_sessions
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY user_sessions_update ON user_sessions
  FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY user_sessions_delete ON user_sessions
  FOR DELETE USING (user_id = auth.uid() OR is_admin());

CREATE OR REPLACE FUNCTION public.cleanup_stale_sessions()
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
AS $$
  DELETE FROM public.user_sessions
  WHERE last_seen_at < NOW() - INTERVAL '2 minutes';
$$;
