begin;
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

alter table public.app_settings add column if not exists referral_reward bigint not null default 0 check(referral_reward>=0),
 add column if not exists welcome_text text not null default E'🐸 Welcome to PEPE Mining!\n\n⛏ Start a mining session\n🏆 Climb the leaderboard\n🤝 Invite friends and follow your rewards\n\nTap below to open your dashboard 👇',
 add column if not exists welcome_photo text not null default '';
alter table public.users add column if not exists blocked boolean not null default false,
 add column if not exists total_earned bigint,
 add column if not exists mining_end timestamptz,
 add column if not exists sessions integer not null default 0,
 add column if not exists earned_day date default (now() at time zone 'utc')::date,
 add column if not exists sponsor text,
 add column if not exists referrals int not null default 0,
 add column if not exists referral_total bigint not null default 0,
 add column if not exists verified_until timestamptz,
 add column if not exists ticket text, add column if not exists ticket_time timestamptz,
 add column if not exists completed text[] not null default '{}';
update public.users u set total_earned=greatest(balance+coalesce((select sum(amount) from public.withdrawals w where w.telegram_id=u.telegram_id and status in ('Paid','Pending')),0),
 coalesce((select sum(amount) from public.activity_history a where a.telegram_id=u.telegram_id and amount>0 and category<>'withdrawal'),0)),
 mining_end=now()+make_interval(hours=>(select mining_session_hours from public.app_settings where id=1))
 where total_earned is null;
alter table public.users alter column total_earned set default 0, alter column total_earned set not null;
create index if not exists pepe_rank on public.users(total_earned desc,created_at,telegram_id) where not blocked;
create table if not exists public.pepe_admins(uid uuid primary key);
alter table public.pepe_admins enable row level security;
revoke all on public.pepe_admins from anon,authenticated;
grant select on public.pepe_admins to authenticated, service_role;
drop policy if exists self on public.pepe_admins;
create policy self on public.pepe_admins for select to authenticated using(uid=auth.uid());
do $$
declare t text; p record;
begin
 foreach t in array array['users','tasks','app_settings','withdrawals','activity_history','required_channels'] loop
 execute format('alter table public.%I enable row level security',t);
 for p in select policyname from pg_policies where schemaname='public' and tablename=t and policyname=any(array['settings_read','settings_admin_write','channels_read','channels_admin_write','users_read','users_insert','users_update','tasks_read','tasks_admin_write','withdrawals_read','withdrawals_insert','withdrawals_admin_update','activity_read','activity_insert','pepe_admin','pepe_read']) loop
 execute format('drop policy %I on public.%I',p.policyname,t);
 end loop;
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy pepe_admin on public.%I for all to authenticated using(exists(select 1 from public.pepe_admins where uid=auth.uid()))',t);
 if t in ('tasks','app_settings','required_channels') then
 execute format('grant select on public.%I to anon',t);
 execute format('grant insert, update, delete on public.%I to authenticated',t);
 execute format('create policy pepe_read on public.%I for select to anon, authenticated using (%s)',t,case when t='app_settings' then 'true' else 'is_active' end);
 end if;
 end loop;
end $$;
create or replace function public.pepe_action(who text, op text, arg jsonb)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare
 u users; s app_settings; w withdrawals; t tasks; ref text; n bigint:=0; tag text:=op; label text;
 dayutc date:=(now() at time zone 'utc')::date; notify jsonb; key text:=arg->>'key'; amt bigint;
begin
 select * into strict s from app_settings where id=1;
 if op='settle' then
 select * into strict w from withdrawals where id=key and status='Pending' for update;
 who:=w.telegram_id;
 end if;
 if op='open' then
 insert into users(telegram_id,username,photo_url,mining_end)
 values(who,arg->>'name',arg->>'photo',now()+make_interval(hours=>s.mining_session_hours))
 on conflict(telegram_id) do nothing;
 if found and arg->>'ref'<>who then
 update users set referrals=referrals+1,referral_total=referral_total+s.referral_reward,
 balance=balance+s.referral_reward,total_earned=total_earned+s.referral_reward,
 today_earnings=case when earned_day=dayutc then today_earnings else 0 end+s.referral_reward,
 today_ads=case when earned_day=dayutc then today_ads else 0 end,
 today_direct_link_visits=case when earned_day=dayutc then today_direct_link_visits else 0 end,earned_day=dayutc
 where telegram_id=arg->>'ref' and not blocked returning telegram_id into ref;
 if found then
 update users set sponsor=ref where telegram_id=who;
 insert into activity_history(id,telegram_id,title,category,amount) values('ref-'||who,ref,'Successful referral','referral',s.referral_reward);
 notify:=jsonb_build_object('id',ref,'text','🎉 आपके लिंक से एक नया यूज़र जुड़ा! +'||s.referral_reward||' PEPE');
 end if;
 end if;
 update users set username=arg->>'name',photo_url=arg->>'photo',verified_until=now()+interval '5 minutes' where telegram_id=who;
 end if;
 select * into strict u from users where telegram_id=who for update;
 if op='settle' then
 if arg->>'status'='Paid' and (arg->>'hash') ~ '^0x[0-9A-Fa-f]{64}$' then
 update withdrawals set status='Paid',tx_hash=arg->>'hash' where id=key;
 notify:=jsonb_build_object('id',who,'text','✅ आपका '||w.amount||' PEPE का भुगतान एडमिन ने Paid मार्क किया है। TX: '||(arg->>'hash'));
 elsif arg->>'status'='Rejected' then
 update withdrawals set status='Rejected' where id=key;
 update users set balance=balance+w.amount where telegram_id=who;
 insert into activity_history values(gen_random_uuid()::text,who,'Withdrawal returned','withdrawal',w.amount,now());
 else raise exception 'Invalid payment'; end if;
 return jsonb_build_object('notice',notify);
 end if;
 if u.blocked then return '{"blocked":true}'; end if;
 if u.verified_until is null or u.verified_until<now() then return '{"expired":true}'; end if;
 if u.earned_day is distinct from dayutc then
 update users set today_ads=0,today_direct_link_visits=0,today_earnings=0,earned_day=dayutc where telegram_id=who returning * into u;
 end if;
 if op='start' and u.mining_end is null then
 update users set mining_end=now()+make_interval(hours=>s.mining_session_hours) where telegram_id=who;
 elsif op='ticket' then
 if key='direct_link' and s.direct_link_url not like 'https://%' then raise exception 'Missing link'; end if;
 if key='mining' and (u.mining_end is null or u.mining_end>now()) then raise exception 'Not ready'; end if;
 update users set ticket=key,ticket_time=now() where telegram_id=who;
 elsif op in ('mining','ad','direct_link','task') then
 if u.ticket is distinct from key or u.ticket_time<now()-interval '30 minutes' or (op<>'task' and key<>op) then raise exception 'Expired'; end if;
 update users set ticket=null where telegram_id=who;
 if op='mining' and u.mining_end<=now() then
 n:=s.mining_session_reward; label:='Mining session';
 update users set mining_end=null,sessions=sessions+1 where telegram_id=who;
 elsif op='ad' and u.today_ads<s.daily_ad_cap and now()-u.ticket_time>=interval '1 second' then
 n:=s.ad_reward_amount;label:='Watch Ad 1';
 update users set today_ads=today_ads+1,lifetime_ads=lifetime_ads+1 where telegram_id=who;
 elsif op='direct_link' and u.today_direct_link_visits<s.daily_direct_link_cap and now()-u.ticket_time>=interval '5 seconds' then
 n:=s.direct_link_reward;label:='Watch Ad 2';
 update users set today_direct_link_visits=today_direct_link_visits+1,lifetime_direct_link_visits=lifetime_direct_link_visits+1 where telegram_id=who;
 elsif op='task' and not(key=any(u.completed)) then
 select * into strict t from tasks where id=key::uuid and is_active;
 if (t.task_type='ads_milestone' and u.lifetime_ads<coalesce(t.target_count,10)) or (t.task_type='mining_milestone' and u.sessions<coalesce(t.target_count,1)) then raise exception 'Incomplete'; end if;
 n:=t.reward;label:='Task: '||t.title;
 update users set completed=array_append(completed,key),task_rewards_total=task_rewards_total+n where telegram_id=who;
 else raise exception 'Unavailable'; end if;
 if n<0 then raise exception 'Invalid'; end if;
 update users set balance=balance+n,total_earned=total_earned+n,today_earnings=today_earnings+n where telegram_id=who;
 elsif op='wallet' and key ~ '^0x[0-9A-Fa-f]{40}$' then
 update users set bep20_address=key where telegram_id=who;
 elsif op='withdraw' then
 amt:=key::bigint;
 if amt is null or amt<=0 or amt<s.min_withdrawal_amount or amt>u.balance or u.bep20_address is null or u.lifetime_ads+u.lifetime_direct_link_visits<s.required_lifetime_ads_for_withdrawal then raise exception 'Invalid withdrawal';end if;
 insert into withdrawals(id,telegram_id,user_name,amount,bep20_address) values(gen_random_uuid()::text,who,u.username,amt,u.bep20_address);
 update users set balance=balance-amt where telegram_id=who;
 n:=-amt;label:='Withdrawal (BEP20)';tag:='withdrawal';
 elsif op not in ('open','state') then raise exception 'Invalid action';
 end if;
 if label is not null then insert into activity_history(id,telegram_id,title,category,amount) values(gen_random_uuid()::text,who,label,tag,n);end if;
 return jsonb_build_object('user',(select to_jsonb(x) from users x where telegram_id=who),'notice',notify,'change',n);
end $$;
revoke all on function public.pepe_action(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.pepe_action(text,text,jsonb) to service_role;
commit;
