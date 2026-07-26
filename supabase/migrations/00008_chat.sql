-- ============================================================
-- In-app chat messaging
-- ============================================================

CREATE TABLE IF NOT EXISTS messages (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  username   VARCHAR(255) NOT NULL,
  role       VARCHAR(50) NOT NULL,
  branch_name VARCHAR(255),
  message    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY messages_select ON messages
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY messages_insert ON messages
  FOR INSERT WITH CHECK (user_id = auth.uid());
