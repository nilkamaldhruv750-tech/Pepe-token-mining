-- ============================================================================
-- PEPE-TOKEN-MINING : COMPLETE PRODUCTION SCHEMA & RLS POLICIES
-- ============================================================================

-- 1. APP SETTINGS (Controlled from Admin Panel)
CREATE TABLE IF NOT EXISTS public.app_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  mining_session_reward BIGINT NOT NULL DEFAULT 1000,
  mining_session_hours INTEGER NOT NULL DEFAULT 24,
  ad_reward_amount BIGINT NOT NULL DEFAULT 100,
  daily_ad_cap INTEGER NOT NULL DEFAULT 100,
  direct_link_url TEXT NOT NULL DEFAULT '',
  direct_link_reward BIGINT NOT NULL DEFAULT 150,
  daily_direct_link_cap INTEGER NOT NULL DEFAULT 20,
  min_withdrawal_amount BIGINT NOT NULL DEFAULT 50000,
  required_lifetime_ads_for_withdrawal INTEGER NOT NULL DEFAULT 30,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Insert default row (1 row only)
INSERT INTO public.app_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- 2. REQUIRED TELEGRAM CHANNELS (Mandatory Join Gate after 5s Splash)
CREATE TABLE IF NOT EXISTS public.required_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  chat_id TEXT NOT NULL,          -- e.g. @mychannel or -1001234567890
  url TEXT NOT NULL,              -- e.g. https://t.me/mychannel
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. USERS TABLE (Real Telegram Profile + Balances + Leaderboard)
CREATE TABLE IF NOT EXISTS public.users (
  telegram_id TEXT PRIMARY KEY,
  username TEXT NOT NULL DEFAULT 'Pepe Miner',
  photo_url TEXT,
  balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
  today_earnings BIGINT NOT NULL DEFAULT 0 CHECK (today_earnings >= 0),
  today_ads INTEGER NOT NULL DEFAULT 0 CHECK (today_ads >= 0),
  lifetime_ads INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_ads >= 0),
  today_direct_link_visits INTEGER NOT NULL DEFAULT 0 CHECK (today_direct_link_visits >= 0),
  lifetime_direct_link_visits INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_direct_link_visits >= 0),
  task_rewards_total BIGINT NOT NULL DEFAULT 0 CHECK (task_rewards_total >= 0),
  bep20_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_balance_desc ON public.users (balance DESC);

-- 4. TASKS TABLE (100% Admin Added — Social Follow, Telegram Join, Sponsored Ad, Milestones)
CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  reward BIGINT NOT NULL DEFAULT 100 CHECK (reward >= 0),
  task_type TEXT NOT NULL DEFAULT 'social_follow',
  url TEXT,
  target_count INTEGER,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_active_created ON public.tasks (is_active, created_at ASC);

-- 5. WITHDRAWALS TABLE (BEP20 Payout Records)
CREATE TABLE IF NOT EXISTS public.withdrawals (
  id TEXT PRIMARY KEY,
  telegram_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK (amount > 0),
  bep20_address TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Paid', 'Rejected')),
  tx_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_withdrawals_tg_created ON public.withdrawals (telegram_id, created_at DESC);

-- 6. ACTIVITY HISTORY TABLE (Detailed Earning & Withdrawal Log)
CREATE TABLE IF NOT EXISTS public.activity_history (
  id TEXT PRIMARY KEY,
  telegram_id TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,         -- 'mining' | 'ad' | 'direct_link' | 'task' | 'withdrawal'
  amount BIGINT NOT NULL,         -- positive for earn, negative for withdraw
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_tg_created ON public.activity_history (telegram_id, created_at DESC);

-- 7. AUTO-UPDATE TRIGGER
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_settings_updated_at ON public.app_settings;
CREATE TRIGGER trg_settings_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. ROW LEVEL SECURITY (RLS)
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.required_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_history ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON TABLE public.app_settings, public.required_channels, public.users, public.tasks, public.withdrawals, public.activity_history TO anon, authenticated;

-- App Settings: Public read, ONLY logged-in Admin (authenticated) can edit
DROP POLICY IF EXISTS "settings_read" ON public.app_settings;
CREATE POLICY "settings_read" ON public.app_settings FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "settings_admin_write" ON public.app_settings;
CREATE POLICY "settings_admin_write" ON public.app_settings FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Required Channels: Public read, ONLY logged-in Admin can manage
DROP POLICY IF EXISTS "channels_read" ON public.required_channels;
CREATE POLICY "channels_read" ON public.required_channels FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "channels_admin_write" ON public.required_channels;
CREATE POLICY "channels_admin_write" ON public.required_channels FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Users: Mini App & Admin read/upsert
DROP POLICY IF EXISTS "users_read" ON public.users;
CREATE POLICY "users_read" ON public.users FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "users_insert" ON public.users;
CREATE POLICY "users_insert" ON public.users FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "users_update" ON public.users;
CREATE POLICY "users_update" ON public.users FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

-- Tasks: Public read, ONLY logged-in Admin can add/edit/delete
DROP POLICY IF EXISTS "tasks_read" ON public.tasks;
CREATE POLICY "tasks_read" ON public.tasks FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "tasks_admin_write" ON public.tasks;
CREATE POLICY "tasks_admin_write" ON public.tasks FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Withdrawals: Public read/insert, ONLY logged-in Admin can update status (Paid/Rejected)
DROP POLICY IF EXISTS "withdrawals_read" ON public.withdrawals;
CREATE POLICY "withdrawals_read" ON public.withdrawals FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "withdrawals_insert" ON public.withdrawals;
CREATE POLICY "withdrawals_insert" ON public.withdrawals FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "withdrawals_admin_update" ON public.withdrawals;
CREATE POLICY "withdrawals_admin_update" ON public.withdrawals FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

-- Activity History: Public read/insert
DROP POLICY IF EXISTS "activity_read" ON public.activity_history;
CREATE POLICY "activity_read" ON public.activity_history FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "activity_insert" ON public.activity_history;
CREATE POLICY "activity_insert" ON public.activity_history FOR INSERT TO anon, authenticated WITH CHECK (true);
