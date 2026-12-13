import React, { useState, useEffect, useContext, createContext, useRef, useCallback } from 'react';
import {
  Home,
  CheckSquare,
  Users,
  Trophy,
  Wallet,
  Play,
  Copy,
  Check,
  Share2,
  Clock,
  Sparkles,
  X,
  ExternalLink,
  RefreshCw,
  Zap
} from 'lucide-react';

// ============================================================================
// 1. CENTRALIZED CONFIGURATION
// ============================================================================
const APP_CONFIG = {
  appName: 'Pepe-token-mining',
  pointLabel: 'PEPE',
  tagline: 'DIG · INVITE · EARN PEPE',
  supabase: {
    url: 'https://wgbokfqhjnrpsmvgesxa.supabase.co',
    anonKey: 'sb_publishable_6eiszX8GzUbLOd3ySvsqjQ_EasziQ25'
  },
  splashDurationMs: 5000, // Minimum 5 seconds
  miningSessionDurationMs: 24 * 60 * 60 * 1000, // 24 hours
  miningSessionReward: 1000,
  adRewardAmount: 100,
  dailyAdCap: 100,
  adDurationSeconds: 4,
  minWithdrawalAmount: 50000,
  requiredLifetimeAdsForWithdrawal: 30
} as const;

// ============================================================================
// 2. TYPES & STORAGE HELPERS
// ============================================================================
export type TabId = 'home' | 'tasks' | 'invite' | 'top' | 'wallet';

export interface SupabaseTaskItem {
  id: string;
  title: string;
  reward: number;
  task_type: string;
  url?: string | null;
  target_count?: number | null;
  is_active: boolean;
}

export interface LeaderboardUserRow {
  telegram_id: string;
  username: string;
  balance: number;
}

export interface WithdrawalEntry {
  id: string;
  userId: string;
  userName: string;
  amount: number;
  bep20Address: string;
  status: 'Pending' | 'Paid' | 'Rejected';
  txHash?: string;
  createdAt: string;
}

export interface UserMiningState {
  userName: string;
  userLevel: number;
  userRankTitle: string;
  referralCode: string;
  balance: number;
  todayEarnings: number;
  todayAds: number;
  lifetimeAds: number;
  taskRewardsTotal: number;
  lastUtcDay: string;
  miningEndTime: number | null;
  miningReadyToClaim: boolean;
  totalMiningSessionsClaimed: number;
  visitedTaskIds: string[];
  claimedTaskIds: string[];
  invitesCount: number;
  referralEarnings: number;
  savedBep20Address: string;
  withdrawalHistory: WithdrawalEntry[];
}

function getCurrentUtcDayString(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

function getNextUtcMidnightIso(now = Date.now()): string {
  const d = new Date(now);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0);
  return new Date(next).toISOString().slice(11, 16) + ' UTC';
}

function getTelegramUserProfile(): { id: string; name: string; isTelegram: boolean } {
  if (typeof window === 'undefined') {
    return { id: 'miner_ssr', name: 'Pepe Miner', isTelegram: false };
  }
  try {
    const tgUser = (
      window as unknown as {
        Telegram?: {
          WebApp?: {
            initDataUnsafe?: {
              user?: { id?: number; first_name?: string; username?: string };
            };
          };
        };
      }
    )?.Telegram?.WebApp?.initDataUnsafe?.user;
    if (tgUser?.id) {
      return {
        id: String(tgUser.id),
        name: tgUser.first_name || tgUser.username || `Miner_${tgUser.id}`,
        isTelegram: true
      };
    }
  } catch {
    // Ignore outside Telegram
  }
  let fallbackId = window.localStorage.getItem('pepe_miner_device_id');
  if (!fallbackId) {
    fallbackId = `miner_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem('pepe_miner_device_id', fallbackId);
  }
  return { id: fallbackId, name: 'Pepe Miner', isTelegram: false };
}

function createInitialUserState(): UserMiningState {
  const now = Date.now();
  const profile = getTelegramUserProfile();
  return {
    userName: profile.name,
    userLevel: 1,
    userRankTitle: 'Digger',
    referralCode: `PEPE-${profile.id.slice(-5).toUpperCase()}`,
    balance: 0,
    todayEarnings: 0,
    todayAds: 0,
    lifetimeAds: 0,
    taskRewardsTotal: 0,
    lastUtcDay: getCurrentUtcDayString(now),
    miningEndTime: now + APP_CONFIG.miningSessionDurationMs,
    miningReadyToClaim: false,
    totalMiningSessionsClaimed: 0,
    visitedTaskIds: [],
    claimedTaskIds: [],
    invitesCount: 0,
    referralEarnings: 0,
    savedBep20Address: '',
    withdrawalHistory: []
  };
}

const STORAGE_KEY = 'pepe_token_mining_live_v1';

function loadLocalUserState(): UserMiningState {
  if (typeof window === 'undefined') {
    return createInitialUserState();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const profile = getTelegramUserProfile();
    if (!raw) {
      const fresh = createInitialUserState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as UserMiningState;
    const now = Date.now();
    const todayUtc = getCurrentUtcDayString(now);

    if (profile.isTelegram && profile.name && parsed.userName === 'Pepe Miner') {
      parsed.userName = profile.name;
    }
    if (parsed.lastUtcDay !== todayUtc) {
      parsed.lastUtcDay = todayUtc;
      parsed.todayAds = 0;
      parsed.todayEarnings = 0;
    }
    if (parsed.miningEndTime && now >= parsed.miningEndTime) {
      parsed.miningReadyToClaim = true;
    }
    return parsed;
  } catch {
    return createInitialUserState();
  }
}

function saveLocalUserState(state: UserMiningState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

// ============================================================================
// 2B. LIVE SUPABASE SYNC & REAL DATA QUERIES (ZERO FAKE DATA)
// ============================================================================
async function syncUserToSupabase(state: UserMiningState): Promise<void> {
  const { url, anonKey } = APP_CONFIG.supabase;
  if (!url || !anonKey) return;
  const tgUser = getTelegramUserProfile();
  try {
    await fetch(`${url}/rest/v1/users?on_conflict=telegram_id`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates'
      },
      body: JSON.stringify({
        telegram_id: tgUser.id,
        username: state.userName || tgUser.name,
        balance: state.balance,
        today_earnings: state.todayEarnings,
        today_ads: state.todayAds,
        lifetime_ads: state.lifetimeAds,
        task_rewards_total: state.taskRewardsTotal,
        bep20_address: state.savedBep20Address || null,
        updated_at: new Date().toISOString()
      })
    });
  } catch {
    // Keep offline fallback smooth
  }
}

async function fetchActiveTasksFromSupabase(): Promise<SupabaseTaskItem[]> {
  const { url, anonKey } = APP_CONFIG.supabase;
  if (!url || !anonKey) return [];
  try {
    const res = await fetch(
      `${url}/rest/v1/tasks?select=*&is_active=eq.true&order=created_at.asc`,
      {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`
        }
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as SupabaseTaskItem[]) : [];
  } catch {
    return [];
  }
}

async function fetchLeaderboardFromSupabase(): Promise<LeaderboardUserRow[]> {
  const { url, anonKey } = APP_CONFIG.supabase;
  if (!url || !anonKey) return [];
  try {
    const res = await fetch(
      `${url}/rest/v1/users?select=telegram_id,username,balance&order=balance.desc&limit=50`,
      {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`
        }
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as LeaderboardUserRow[]) : [];
  } catch {
    return [];
  }
}

async function insertWithdrawalToSupabase(entry: WithdrawalEntry): Promise<void> {
  const { url, anonKey } = APP_CONFIG.supabase;
  if (!url || !anonKey) return;
  const tgUser = getTelegramUserProfile();
  try {
    await fetch(`${url}/rest/v1/withdrawals`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        id: entry.id,
        telegram_id: tgUser.id,
        user_name: entry.userName,
        amount: entry.amount,
        bep20_address: entry.bep20Address,
        status: entry.status
      })
    });
  } catch {
    // Keep local history updated
  }
}

// ============================================================================
// 3. SINGLETON COIN CHIME SOUND EFFECT & FORMATTING HELPERS
// ============================================================================
let sharedAudioContext: AudioContext | null = null;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    sharedAudioContext = new AudioCtx();
  }
  return sharedAudioContext;
}

function playPepeRewardSound(): void {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;

    const triggerNotes = () => {
      const now = ctx.currentTime;
      // Crisp 3-note coin chime (B5 -> E6 -> G#6)
      const notes = [
        { freq: 987.77, delay: 0, dur: 0.24, vol: 0.18 },
        { freq: 1318.51, delay: 0.075, dur: 0.28, vol: 0.22 },
        { freq: 1661.22, delay: 0.15, dur: 0.36, vol: 0.16 }
      ];

      notes.forEach(({ freq, delay, dur, vol }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + delay);

        gain.gain.setValueAtTime(0.001, now + delay);
        gain.gain.exponentialRampToValueAtTime(vol, now + delay + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + delay + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.02);
      });
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(triggerNotes).catch(() => {});
    } else {
      triggerNotes();
    }
  } catch {
    // Ignore autoplay restriction if device blocks audio
  }
}

function formatPoints(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString('en-US');
}

function formatCountdown(msRemaining: number): string {
  const totalSeconds = Math.max(0, Math.floor(msRemaining / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

function isValidBep20Address(addr: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(addr.trim());
}

function shortenAddress(addr: string): string {
  if (!addr || addr.length < 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

// ============================================================================
// 4. FROG MINER COIN SVG ARTWORK WITH REAL SMOOTH EYELID BLINKING
// ============================================================================
const FrogMinerCoin: React.FC<{
  size?: number;
  animated?: boolean;
  className?: string;
}> = ({ size = 180, animated = false, className = '' }) => {
  const uid = useRef(`frog-${Math.random().toString(36).slice(2, 8)}`).current;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 220 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`select-none ${animated ? 'frog-breathe' : ''} ${className}`}
      aria-label="Pepe Token Miner Mascot Coin"
    >
      <defs>
        <radialGradient id={`${uid}-rim`} cx="35%" cy="25%" r="75%">
          <stop offset="0%" stopColor="#FFF59D" />
          <stop offset="45%" stopColor="#FFDF18" />
          <stop offset="85%" stopColor="#D48B08" />
          <stop offset="100%" stopColor="#8A5200" />
        </radialGradient>
        <radialGradient id={`${uid}-face`} cx="45%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#FFE94D" />
          <stop offset="65%" stopColor="#F5BD08" />
          <stop offset="100%" stopColor="#C97E04" />
        </radialGradient>
        <linearGradient id={`${uid}-frog`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6CE075" />
          <stop offset="55%" stopColor="#32A848" />
          <stop offset="100%" stopColor="#1B6E2E" />
        </linearGradient>
        <linearGradient id={`${uid}-helmet`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF3A1" />
          <stop offset="50%" stopColor="#FFB800" />
          <stop offset="100%" stopColor="#B86B00" />
        </linearGradient>
        <radialGradient id={`${uid}-lamp`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#FFF59D" />
          <stop offset="100%" stopColor="#FF9900" />
        </radialGradient>
        <clipPath id={`${uid}-left-eye-clip`}>
          <circle cx="83" cy="86" r="11.2" />
        </clipPath>
        <clipPath id={`${uid}-right-eye-clip`}>
          <circle cx="137" cy="86" r="11.2" />
        </clipPath>
        <clipPath id={`${uid}-coin-face-clip`}>
          <circle cx="110" cy="110" r="90" />
        </clipPath>
      </defs>

      {/* Outer Embossed Gold Coin Rim */}
      <circle cx="110" cy="110" r="104" fill={`url(#${uid}-rim)`} />
      <circle cx="110" cy="110" r="93" fill="#6E4100" />
      <circle cx="110" cy="110" r="90" fill={`url(#${uid}-face)`} />

      {/* Subtle Diagonal Shimmer Sweep Across Coin */}
      {animated && (
        <g clipPath={`url(#${uid}-coin-face-clip)`}>
          <rect
            x="-40"
            y="0"
            width="44"
            height="230"
            fill="#FFFDF0"
            opacity="0.22"
            transform="rotate(24 110 110)"
            className="coin-shine"
          />
        </g>
      )}

      {/* Coin Specular Highlight Arc */}
      <path
        d="M 46 62 A 80 80 0 0 1 164 52"
        stroke="#FFFBE0"
        strokeWidth="4"
        strokeLinecap="round"
        opacity="0.68"
      />

      {/* Subtle Coin Dimples */}
      <circle cx="52" cy="138" r="5" fill="#B87004" opacity="0.45" />
      <circle cx="168" cy="132" r="6" fill="#B87004" opacity="0.45" />
      <circle cx="154" cy="162" r="3.5" fill="#B87004" opacity="0.4" />

      {/* Frog Shadow on Coin */}
      <ellipse cx="110" cy="165" rx="46" ry="11" fill="#7A4500" opacity="0.45" />

      {/* Frog Head & Cheeks */}
      <path
        d="M 60 124 C 60 94, 82 82, 110 82 C 138 82, 160 94, 160 124 C 160 148, 139 160, 110 160 C 81 160, 60 148, 60 124 Z"
        fill={`url(#${uid}-frog)`}
        stroke="#154D22"
        strokeWidth="3.5"
      />

      {/* Belly / Chin Highlight */}
      <path
        d="M 76 135 C 86 151, 134 151, 144 135 C 134 143, 86 143, 76 135 Z"
        fill="#A7F29B"
        opacity="0.72"
      />

      {/* Left & Right Eye Bumps */}
      <circle cx="83" cy="86" r="18" fill={`url(#${uid}-frog)`} stroke="#154D22" strokeWidth="3.5" />
      <circle cx="137" cy="86" r="18" fill={`url(#${uid}-frog)`} stroke="#154D22" strokeWidth="3.5" />

      {/* Eye Whites */}
      <circle cx="83" cy="86" r="11.2" fill="#FFFDF5" />
      <circle cx="137" cy="86" r="11.2" fill="#FFFDF5" />

      {/* Pupils & Specular Catchlights */}
      <g>
        <circle cx="85" cy="86" r="5.8" fill="#1A1208" />
        <circle cx="135" cy="86" r="5.8" fill="#1A1208" />
        <circle cx="87" cy="83.5" r="2.2" fill="#FFFFFF" />
        <circle cx="137" cy="83.5" r="2.2" fill="#FFFFFF" />
      </g>

      {/* Smooth Closing Upper Eyelids (Palak Jhapkna) */}
      {animated && (
        <>
          <g clipPath={`url(#${uid}-left-eye-clip)`} className="pointer-events-none">
            <g className="frog-eyelid-shut" style={{ transformOrigin: '83px 74px' }}>
              <rect x="70" y="73" width="26" height="25" fill="#32A848" />
              <path
                d="M 72 95 Q 83 99 94 95"
                stroke="#154D22"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          </g>
          <g clipPath={`url(#${uid}-right-eye-clip)`} className="pointer-events-none">
            <g className="frog-eyelid-shut" style={{ transformOrigin: '137px 74px' }}>
              <rect x="124" y="73" width="26" height="25" fill="#32A848" />
              <path
                d="M 126 95 Q 137 99 148 95"
                stroke="#154D22"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          </g>
        </>
      )}

      {/* Rosy Cheeks */}
      <ellipse cx="73" cy="123" rx="8" ry="4.5" fill="#FF7E67" opacity="0.68" />
      <ellipse cx="147" cy="123" rx="8" ry="4.5" fill="#FF7E67" opacity="0.68" />

      {/* Confident Miner Smile */}
      <path
        d="M 92 126 Q 110 138 128 126"
        stroke="#133D1B"
        strokeWidth="3.8"
        strokeLinecap="round"
        fill="none"
      />

      {/* Miner's Hard Hat */}
      <path
        d="M 78 73 C 78 52, 142 52, 142 73 Z"
        fill={`url(#${uid}-helmet)`}
        stroke="#5C3600"
        strokeWidth="3"
      />
      <rect
        x="71"
        y="70"
        width="78"
        height="8"
        rx="4"
        fill="#FFDF18"
        stroke="#5C3600"
        strokeWidth="2.5"
      />

      {/* Headlamp + Pulsing Glow */}
      <rect
        x="99"
        y="55"
        width="22"
        height="15"
        rx="5"
        fill="#3B260E"
        stroke="#5C3600"
        strokeWidth="2"
      />
      {animated && (
        <circle
          cx="110"
          cy="62.5"
          r="11"
          fill="#FFF59D"
          opacity="0.35"
          className="frog-lamp-glow"
        />
      )}
      <circle cx="110" cy="62.5" r="5.5" fill={`url(#${uid}-lamp)`} />
    </svg>
  );
};

// ============================================================================
// 5. STATE CONTEXT & MINIMUM 5-SECOND SPLASH SCREEN
// ============================================================================
interface AppContextValue {
  state: UserMiningState;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  nowMs: number;
  displayedBalance: number;
  balancePulse: boolean;
  rewardBurst: { id: number; amount: number } | null;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  isAdModalOpen: boolean;
  openAdModal: () => void;
  closeAdModal: () => void;
  completeAdReward: () => boolean;
  claimMiningSession: () => boolean;
  startNextMiningSession: () => void;
  liveTasks: SupabaseTaskItem[];
  tasksLoading: boolean;
  refreshLiveTasks: () => Promise<void>;
  visitExternalTask: (task: SupabaseTaskItem) => void;
  claimLiveTaskReward: (task: SupabaseTaskItem) => boolean;
  leaderboard: LeaderboardUserRow[];
  leaderboardLoading: boolean;
  refreshLeaderboard: () => Promise<void>;
  saveBep20Address: (address: string) => boolean;
  submitBep20Withdrawal: (amount: number) => boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppProvider');
  return ctx;
}

const SplashLaunchScreen: React.FC<{ onFinish: () => void }> = ({ onFinish }) => {
  const [progress, setProgress] = useState(0);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const start = performance.now();
    const minDurationMs = APP_CONFIG.splashDurationMs; // Guaranteed 5000ms
    let raf = 0;
    let finished = false;

    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(100, Math.round((elapsed / minDurationMs) * 100));
      setProgress(pct);

      if (elapsed >= minDurationMs) {
        if (!finished) {
          finished = true;
          onFinishRef.current();
        }
      } else {
        raf = window.requestAnimationFrame(tick);
      }
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const statusText =
    progress < 35
      ? 'Starting PEPE Mining Engine...'
      : progress < 75
      ? 'Syncing BNB Smart Chain (BEP20)...'
      : 'Preparing Your Mining Rig...';

  return (
    <div className="min-h-[100dvh] w-full bg-[#120D07] text-[#FFF4D9] flex flex-col items-center justify-between px-6 py-12 relative overflow-hidden">
      {/* Warm Golden Spotlight */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(255, 200, 28, 0.28) 0%, rgba(18, 13, 7, 0) 64%)'
        }}
      />

      <div className="relative z-10 text-[11px] font-black tracking-[0.22em] text-[#FFDF18]/85 uppercase">
        BNB Smart Chain · BEP20
      </div>

      {/* Centered Blinking Frog Miner Coin + Spinning Rim + Full App Name */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="relative flex items-center justify-center">
          <div className="absolute w-[224px] h-[224px] rounded-full bg-[#FFDF18]/10 blur-xl animate-pulse" />
          <div className="absolute w-[216px] h-[216px] rounded-full border-2 border-[#59401D]/60" />
          <div className="absolute w-[216px] h-[216px] rounded-full border-t-[3px] border-r-[3px] border-[#FFDF18] animate-spin" />
          <FrogMinerCoin size={184} animated />
        </div>

        <h1
          className="mt-7 text-[30px] sm:text-3xl font-black tracking-tight text-[#FFF4D9] drop-shadow-[0_2px_10px_rgba(255,223,24,0.25)]"
          style={{ fontFamily: "'Nunito', sans-serif" }}
        >
          <span className="text-[#FFDF18]">Pepe</span>-token-mining
        </h1>
        <p className="mt-2 text-xs font-medium text-[#D5C4A4]">{statusText}</p>

        {/* Gold Progress Bar */}
        <div className="w-64 h-3 rounded-full bg-[#281C10] border border-[#59401D] overflow-hidden mt-5 p-0.5 shadow-inner">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FFDF18] to-[#FFF59D] transition-all duration-100"
            style={{ width: `${progress}%` }}
          />
        </div>
        <span className="mt-2 text-xs font-black text-[#FFDF18] tabular-nums">{progress}%</span>
      </div>

      <div className="relative z-10 text-[10px] font-bold tracking-[0.22em] text-[#D5C4A4]/80 uppercase">
        {APP_CONFIG.tagline}
      </div>
    </div>
  );
};

// ============================================================================
// 6. SPONSORED AD MODAL
// ============================================================================
const AdSimulationModal: React.FC = () => {
  const { isAdModalOpen, closeAdModal, completeAdReward, showToast } = useAppStore();
  const [secondsLeft, setSecondsLeft] = useState<number>(APP_CONFIG.adDurationSeconds);

  useEffect(() => {
    if (!isAdModalOpen) {
      setSecondsLeft(APP_CONFIG.adDurationSeconds);
      return;
    }

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isAdModalOpen]);

  if (!isAdModalOpen) return null;

  const completed = secondsLeft === 0;

  const handleCollect = () => {
    const ok = completeAdReward();
    closeAdModal();
    if (ok) {
      showToast(`+${APP_CONFIG.adRewardAmount} ${APP_CONFIG.pointLabel} added to wallet!`);
    } else {
      showToast('Daily ad limit reached. Come back tomorrow!');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 modal-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ad-sim-title"
    >
      <div className="w-full max-w-[360px] rounded-[24px] bg-[#281C10] border border-[#59401D] shadow-2xl p-5 text-[#FFF4D9] text-center space-y-4">
        <div className="flex items-center justify-between">
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#1A120A] border border-[#59401D] text-[#FFDF18]">
            Sponsored Reward
          </span>
          <button
            type="button"
            onClick={closeAdModal}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#D5C4A4] hover:text-[#FFF4D9]"
            aria-label="Close ad"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-3 flex flex-col items-center">
          <FrogMinerCoin size={102} animated />
          <h3
            id="ad-sim-title"
            className="text-lg font-black text-[#FFF4D9] mt-3"
            style={{ fontFamily: "'Nunito', sans-serif" }}
          >
            {completed ? 'Reward Unlocked!' : 'Watching Sponsor...'}
          </h3>
          <p className="text-xs text-[#D5C4A4] mt-1 max-w-[260px]">
            {completed
              ? `Tap below to collect +${APP_CONFIG.adRewardAmount} ${APP_CONFIG.pointLabel}.`
              : `Stay until the timer ends to earn +${APP_CONFIG.adRewardAmount} ${APP_CONFIG.pointLabel}.`}
          </p>
        </div>

        {!completed ? (
          <div className="rounded-2xl bg-[#1A120A] border border-[#59401D] py-3 px-4 text-sm font-black text-[#FFDF18] tabular-nums">
            Unlocks in {secondsLeft}s...
          </div>
        ) : (
          <button
            type="button"
            onClick={handleCollect}
            className="btn-gold-3d w-full min-h-[48px] rounded-2xl text-sm font-black"
          >
            Collect +{APP_CONFIG.adRewardAmount} {APP_CONFIG.pointLabel}
          </button>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 7. FIVE MAIN SCREENS (HOME, TASKS, INVITE, TOP, WALLET) — 100% REAL DATA
// ============================================================================

// 7A. HOME SCREEN
const HomeScreen: React.FC = () => {
  const {
    state,
    nowMs,
    openAdModal,
    claimMiningSession,
    startNextMiningSession,
    showToast
  } = useAppStore();

  const remainingMs = state.miningEndTime ? Math.max(0, state.miningEndTime - nowMs) : 0;
  const elapsedMs = Math.max(0, APP_CONFIG.miningSessionDurationMs - remainingMs);
  const progressRatio = state.miningReadyToClaim
    ? 1
    : Math.min(1, Math.max(0.04, elapsedMs / APP_CONFIG.miningSessionDurationMs));

  const radius = 92;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progressRatio);
  const adsRemaining = Math.max(0, APP_CONFIG.dailyAdCap - state.todayAds);
  const isMiningActive = Boolean(state.miningEndTime && !state.miningReadyToClaim);

  const handleClaim = () => {
    const ok = claimMiningSession();
    if (ok) {
      showToast(`+${formatPoints(APP_CONFIG.miningSessionReward)} ${APP_CONFIG.pointLabel} claimed!`);
    }
  };

  return (
    <div className="space-y-4 screen-enter">
      {/* Main Hero Mining Card */}
      <section className="rounded-[24px] bg-[#281C10] border border-[#59401D] shadow-[inset_0_1px_0_rgba(255,244,217,0.12)] p-5 flex flex-col items-center text-center relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 34%, rgba(255, 210, 40, 0.22) 0%, rgba(40, 28, 16, 0) 68%)'
          }}
        />

        {/* Circular Progress Ring + Orbiting Sparks + Blinking Frog Miner Coin */}
        <div className="relative w-[212px] h-[212px] flex items-center justify-center">
          {/* Ambient Mining Pulse Glow */}
          <div
            className={`absolute w-[180px] h-[180px] rounded-full bg-[#FFDF18]/15 blur-xl ${
              isMiningActive || state.miningReadyToClaim ? 'animate-pulse' : 'opacity-40'
            }`}
          />

          {/* Orbiting Gold Mining Sparks */}
          {isMiningActive && (
            <div className="absolute inset-0 mining-orbit pointer-events-none">
              <span className="absolute top-1 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#FFF59D] shadow-[0_0_10px_#FFDF18]" />
              <span className="absolute bottom-2 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#FFDF18] shadow-[0_0_8px_#FFDF18]" />
            </div>
          )}

          <svg className="w-full h-full -rotate-90" viewBox="0 0 206 206">
            <circle
              cx="103"
              cy="103"
              r={radius}
              stroke="#3E2A14"
              strokeWidth="10"
              fill="none"
            />
            <circle
              cx="103"
              cy="103"
              r={radius - 9}
              stroke="#59401D"
              strokeWidth="1.5"
              strokeDasharray="3 5"
              fill="none"
            />
            <circle
              cx="103"
              cy="103"
              r={radius}
              stroke="#FFDF18"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              fill="none"
              className="transition-all duration-300 drop-shadow-[0_0_6px_rgba(255,223,24,0.55)]"
            />
          </svg>

          <div className="absolute inset-0 flex items-center justify-center">
            <FrogMinerCoin size={166} animated />
          </div>
        </div>

        {/* Oversized Gold Countdown */}
        <div
          className="mt-3 text-[42px] leading-none font-black text-[#FFDF18] tabular-nums tracking-tight"
          style={{ fontFamily: "'Nunito', sans-serif" }}
        >
          {state.miningReadyToClaim ? '00:00:00' : formatCountdown(remainingMs)}
        </div>
        <p className="mt-1.5 text-xs font-semibold text-[#D5C4A4]">
          {formatPoints(APP_CONFIG.miningSessionReward)} {APP_CONFIG.pointLabel} at session completion
        </p>

        {/* Action / Status Pill */}
        <div className="w-full mt-4">
          {state.miningReadyToClaim ? (
            <button
              type="button"
              onClick={handleClaim}
              className="btn-gold-3d w-full min-h-[50px] rounded-2xl text-base font-black animate-bounce"
            >
              Claim {formatPoints(APP_CONFIG.miningSessionReward)} {APP_CONFIG.pointLabel}
            </button>
          ) : state.miningEndTime ? (
            <div className="w-full min-h-[46px] rounded-2xl bg-[#1A120A] border border-[#59401D] px-4 flex items-center justify-center gap-2 text-xs font-bold text-[#D5C4A4]">
              <Clock className="w-4 h-4 text-[#FFDF18] animate-pulse" />
              Mining in progress
            </div>
          ) : (
            <button
              type="button"
              onClick={startNextMiningSession}
              className="btn-gold-3d w-full min-h-[50px] rounded-2xl text-base font-black flex items-center justify-center gap-2"
            >
              <Zap className="w-5 h-5 fill-current" />
              Start next session
            </button>
          )}
        </div>
      </section>

      {/* Three Compact Stat Tiles */}
      <section className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-[#281C10] border border-[#59401D] p-3 text-center">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#D5C4A4]">
            Today
          </div>
          <div className="mt-1 text-sm font-black text-[#FFDF18] tabular-nums">
            +{formatPoints(state.todayEarnings)}
          </div>
        </div>
        <div className="rounded-2xl bg-[#281C10] border border-[#59401D] p-3 text-center">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#D5C4A4]">
            Ads Today
          </div>
          <div className="mt-1 text-sm font-black text-[#FFF4D9] tabular-nums">
            {state.todayAds}/{APP_CONFIG.dailyAdCap}
          </div>
        </div>
        <div className="rounded-2xl bg-[#281C10] border border-[#59401D] p-3 text-center">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#D5C4A4]">
            Lifetime Ads
          </div>
          <div className="mt-1 text-sm font-black text-[#FFF4D9] tabular-nums">
            {state.lifetimeAds}
          </div>
        </div>
      </section>

      {/* Watch Sponsored Ad CTA */}
      <section className="space-y-1.5">
        <button
          type="button"
          onClick={openAdModal}
          disabled={adsRemaining <= 0}
          className="btn-gold-3d w-full min-h-[52px] rounded-2xl text-base font-black flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Play className="w-5 h-5 fill-current" />
          Watch ad · +{APP_CONFIG.adRewardAmount} {APP_CONFIG.pointLabel}
        </button>
        <p className="text-center text-[11px] text-[#D5C4A4]">
          {adsRemaining > 0
            ? `${adsRemaining} ads left today · resets ${getNextUtcMidnightIso()}`
            : `Daily limit reached · resets ${getNextUtcMidnightIso()}`}
        </p>
      </section>
    </div>
  );
};

// 7B. TASKS SCREEN (100% Driven by Admin Panel / Supabase `tasks` Table — No Fake Demo)
const TasksScreen: React.FC = () => {
  const {
    state,
    openAdModal,
    liveTasks,
    tasksLoading,
    refreshLiveTasks,
    visitExternalTask,
    claimLiveTaskReward,
    showToast
  } = useAppStore();

  useEffect(() => {
    void refreshLiveTasks();
  }, [refreshLiveTasks]);

  const completedCount = liveTasks.filter((t) => state.claimedTaskIds.includes(t.id)).length;
  const totalCount = liveTasks.length;

  const isTaskClaimable = (task: SupabaseTaskItem): boolean => {
    if (state.claimedTaskIds.includes(task.id)) return false;
    if (task.task_type === 'ads_milestone') {
      return state.lifetimeAds >= (task.target_count || 10);
    }
    if (task.task_type === 'mining_milestone') {
      return state.totalMiningSessionsClaimed >= (task.target_count || 1);
    }
    return state.visitedTaskIds.includes(task.id);
  };

  const getTaskProgressLabel = (task: SupabaseTaskItem): string => {
    if (task.task_type === 'ads_milestone') {
      const target = task.target_count || 10;
      return `${Math.min(target, state.lifetimeAds)}/${target} ads`;
    }
    if (task.task_type === 'mining_milestone') {
      const target = task.target_count || 1;
      return `${Math.min(target, state.totalMiningSessionsClaimed)}/${target} sessions`;
    }
    return state.visitedTaskIds.includes(task.id) ? 'Ready to claim' : 'Tap Open to complete';
  };

  const handleClaim = (task: SupabaseTaskItem) => {
    const ok = claimLiveTaskReward(task);
    if (ok) {
      showToast(`+${formatPoints(task.reward)} ${APP_CONFIG.pointLabel} credited!`);
    }
  };

  return (
    <div className="space-y-4 screen-enter">
      {/* Header Summary */}
      <section className="rounded-[24px] bg-[#281C10] border border-[#59401D] p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div>
              <h2 className="text-lg font-black text-[#FFF4D9]">Tasks</h2>
              <p className="text-xs text-[#D5C4A4]">
                {totalCount > 0 ? `${completedCount} of ${totalCount} completed` : 'Official admin tasks'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase text-[#D5C4A4]">Task Earned</div>
              <div className="text-sm font-black text-[#FFDF18] tabular-nums">
                {formatPoints(state.taskRewardsTotal)} {APP_CONFIG.pointLabel}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void refreshLiveTasks()}
              aria-label="Refresh tasks"
              className="w-9 h-9 rounded-xl bg-[#1A120A] border border-[#59401D] flex items-center justify-center text-[#FFDF18] hover:border-[#FFDF18]"
            >
              <RefreshCw className={`w-4 h-4 ${tasksLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
        {totalCount > 0 && (
          <div className="h-2 rounded-full bg-[#1A120A] border border-[#59401D] overflow-hidden">
            <div
              className="h-full bg-[#FFDF18] transition-all duration-300"
              style={{ width: `${(completedCount / totalCount) * 100}%` }}
            />
          </div>
        )}
      </section>

      {/* Featured Sponsored Ad Row */}
      <section className="rounded-[22px] bg-[#281C10] border border-[#59401D] p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#1A120A] border border-[#59401D] flex items-center justify-center text-[#FFDF18]">
            <Play className="w-5 h-5 fill-current" />
          </div>
          <div>
            <div className="text-sm font-black text-[#FFF4D9]">Sponsored Ad</div>
            <div className="text-xs text-[#D5C4A4]">
              +{APP_CONFIG.adRewardAmount} {APP_CONFIG.pointLabel} ·{' '}
              {Math.max(0, APP_CONFIG.dailyAdCap - state.todayAds)} left today
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={openAdModal}
          className="btn-gold-3d min-h-[42px] px-4 rounded-xl text-xs font-black"
        >
          Watch
        </button>
      </section>

      {/* Live Tasks Added Strictly From Admin Panel */}
      <section className="space-y-2.5">
        {tasksLoading ? (
          <div className="rounded-[22px] bg-[#281C10] border border-[#59401D] p-6 text-center text-xs text-[#D5C4A4]">
            Loading active tasks...
          </div>
        ) : liveTasks.length === 0 ? (
          <div className="rounded-[22px] bg-[#281C10] border border-[#59401D] p-6 text-center space-y-1.5">
            <div className="text-sm font-black text-[#FFF4D9]">No active tasks right now</div>
            <p className="text-xs text-[#D5C4A4]">
              Tasks published from the admin panel will appear here automatically.
            </p>
          </div>
        ) : (
          liveTasks.map((task) => {
            const claimed = state.claimedTaskIds.includes(task.id);
            const claimable = isTaskClaimable(task);
            const isMilestone =
              task.task_type === 'ads_milestone' || task.task_type === 'mining_milestone';

            return (
              <div
                key={task.id}
                className="rounded-[22px] bg-[#281C10] border border-[#59401D] p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-[#1A120A] border border-[#59401D] flex items-center justify-center text-[#FFDF18] shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#FFF4D9] truncate">{task.title}</div>
                    <div className="text-xs text-[#FFDF18] font-bold">
                      +{formatPoints(task.reward)} {APP_CONFIG.pointLabel}{' '}
                      <span className="text-[#D5C4A4] font-normal">
                        · {getTaskProgressLabel(task)}
                      </span>
                    </div>
                  </div>
                </div>

                {claimed ? (
                  <span className="px-3 py-2 rounded-xl bg-[#1A120A] border border-emerald-500/40 text-emerald-300 text-xs font-black shrink-0">
                    Claimed
                  </span>
                ) : claimable ? (
                  <button
                    type="button"
                    onClick={() => handleClaim(task)}
                    className="btn-gold-3d min-h-[40px] px-3.5 rounded-xl text-xs font-black shrink-0"
                  >
                    Claim
                  </button>
                ) : !isMilestone ? (
                  <button
                    type="button"
                    onClick={() => visitExternalTask(task)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#1A120A] border border-[#59401D] text-xs font-black text-[#FFF4D9] flex items-center gap-1 shrink-0 hover:border-[#FFDF18]"
                  >
                    Open <ExternalLink className="w-3 h-3" />
                  </button>
                ) : (
                  <span className="px-3 py-2 rounded-xl bg-[#1A120A] border border-[#3E2C14] text-[#D5C4A4] text-xs font-bold shrink-0">
                    In Progress
                  </span>
                )}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
};

// 7C. INVITE SCREEN
const InviteScreen: React.FC = () => {
  const { state, showToast } = useAppStore();
  const [copied, setCopied] = useState(false);

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?ref=${state.referralCode}`
      : '';

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(state.referralCode);
    setCopied(true);
    showToast('Referral code copied!');
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleShareInvite = async () => {
    const shareText = `Mine ${APP_CONFIG.pointLabel} with me on ${APP_CONFIG.appName}! Use code ${state.referralCode}: ${inviteUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: APP_CONFIG.appName,
          text: shareText,
          url: inviteUrl
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    navigator.clipboard?.writeText(inviteUrl);
    showToast('Invite link copied to clipboard!');
  };

  return (
    <div className="space-y-4 screen-enter">
      {/* Invitation Pass */}
      <section className="rounded-[24px] bg-[#281C10] border border-[#59401D] p-5 text-center space-y-4">
        <div className="flex justify-center">
          <FrogMinerCoin size={96} animated />
        </div>
        <div>
          <h2 className="text-xl font-black text-[#FFF4D9]">Invite Fellow Miners</h2>
          <p className="text-xs text-[#D5C4A4] mt-1">
            Share your miner pass and earn bonus {APP_CONFIG.pointLabel} when friends mine.
          </p>
        </div>

        <div className="rounded-2xl bg-[#1A120A] border border-[#59401D] p-3.5 flex items-center justify-between gap-2">
          <div className="text-left">
            <div className="text-[10px] font-bold uppercase text-[#D5C4A4]">Your Code</div>
            <div className="text-base font-black text-[#FFDF18] tracking-wider">
              {state.referralCode}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#281C10] border border-[#59401D] text-xs font-black text-[#FFF4D9] flex items-center gap-1.5"
          >
            {copied ? <Check className="w-4 h-4 text-[#FFDF18]" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy Code'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleShareInvite()}
          className="btn-gold-3d w-full min-h-[50px] rounded-2xl text-sm font-black flex items-center justify-center gap-2"
        >
          <Share2 className="w-4 h-4" />
          Share Invite Link
        </button>
      </section>

      {/* Referral Stats */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-[#281C10] border border-[#59401D] p-4 text-center">
          <div className="text-[10px] font-bold uppercase text-[#D5C4A4]">Total Invites</div>
          <div className="mt-1 text-xl font-black text-[#FFF4D9] tabular-nums">
            {state.invitesCount}
          </div>
        </div>
        <div className="rounded-2xl bg-[#281C10] border border-[#59401D] p-4 text-center">
          <div className="text-[10px] font-bold uppercase text-[#D5C4A4]">Referral Earnings</div>
          <div className="mt-1 text-xl font-black text-[#FFDF18] tabular-nums">
            {formatPoints(state.referralEarnings)} {APP_CONFIG.pointLabel}
          </div>
        </div>
      </section>
    </div>
  );
};

// 7D. TOP LEADERBOARD SCREEN (100% Live Supabase Users Only — Zero Fake Bots)
const TopScreen: React.FC = () => {
  const { state, leaderboard, leaderboardLoading, refreshLeaderboard } = useAppStore();
  const currentUserId = getTelegramUserProfile().id;

  useEffect(() => {
    void refreshLeaderboard();
  }, [refreshLeaderboard]);

  const mergedMap = new Map<string, LeaderboardUserRow>();
  leaderboard.forEach((row) => {
    if (row && row.telegram_id) {
      mergedMap.set(row.telegram_id, row);
    }
  });
  mergedMap.set(currentUserId, {
    telegram_id: currentUserId,
    username: state.userName,
    balance: state.balance
  });

  const sortedEntries = Array.from(mergedMap.values()).sort(
    (a, b) => Number(b.balance || 0) - Number(a.balance || 0)
  );

  return (
    <div className="space-y-3 screen-enter">
      <div className="flex items-center justify-between px-1">
        <div>
          <h2 className="text-lg font-black text-[#FFF4D9]">Top Miners</h2>
          <span className="text-[11px] font-semibold text-[#D5C4A4]">
            {sortedEntries.length} live {sortedEntries.length === 1 ? 'miner' : 'miners'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void refreshLeaderboard()}
          aria-label="Refresh leaderboard"
          className="w-9 h-9 rounded-xl bg-[#281C10] border border-[#59401D] flex items-center justify-center text-[#FFDF18] hover:border-[#FFDF18]"
        >
          <RefreshCw className={`w-4 h-4 ${leaderboardLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {leaderboardLoading && sortedEntries.length <= 1 ? (
        <div className="rounded-[22px] bg-[#281C10] border border-[#59401D] p-6 text-center text-xs text-[#D5C4A4]">
          Syncing live rankings...
        </div>
      ) : (
        <div className="space-y-2.5">
          {sortedEntries.map((user, idx) => {
            const rank = idx + 1;
            const isCurrentUser = user.telegram_id === currentUserId;
            return (
              <div
                key={user.telegram_id}
                className={`rounded-[22px] p-3.5 border flex items-center justify-between gap-3 transition-colors ${
                  isCurrentUser
                    ? 'bg-[#352413] border-[#FFDF18] shadow-[0_0_16px_rgba(255,223,24,0.12)]'
                    : 'bg-[#281C10] border-[#59401D]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black shrink-0 ${
                      rank === 1
                        ? 'bg-[#FFDF18] text-[#1A1208]'
                        : rank === 2
                        ? 'bg-[#D5C4A4] text-[#1A1208]'
                        : rank === 3
                        ? 'bg-[#B45309] text-[#FFF4D9]'
                        : 'bg-[#1A120A] text-[#D5C4A4]'
                    }`}
                  >
                    #{rank}
                  </div>
                  <FrogMinerCoin size={36} />
                  <div className="min-w-0">
                    <div className="text-sm font-black text-[#FFF4D9] truncate flex items-center gap-1.5">
                      <span>{user.username || 'Miner'}</span>
                      {isCurrentUser && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#FFDF18] text-[#1A1208] font-black">
                          You
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#D5C4A4]">Live Miner</div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-sm font-black text-[#FFDF18] tabular-nums">
                    {formatPoints(Number(user.balance || 0))}
                  </div>
                  <div className="text-[10px] font-bold text-[#D5C4A4]">
                    {APP_CONFIG.pointLabel}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// 7E. WALLET SCREEN (BEP20 BNB Smart Chain Address + Withdrawal Request)
const WalletScreen: React.FC = () => {
  const { state, saveBep20Address, submitBep20Withdrawal, showToast } = useAppStore();
  const [addressInput, setAddressInput] = useState(state.savedBep20Address || '');
  const [amountInput, setAmountInput] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    setAddressInput(state.savedBep20Address || '');
  }, [state.savedBep20Address]);

  const parsedAmount = Math.floor(Number(amountInput) || 0);
  const hasValidWallet = isValidBep20Address(state.savedBep20Address);
  const hasEnoughBalance = state.balance >= APP_CONFIG.minWithdrawalAmount;
  const hasEnoughAds = state.lifetimeAds >= APP_CONFIG.requiredLifetimeAdsForWithdrawal;
  const isAmountValid =
    parsedAmount >= APP_CONFIG.minWithdrawalAmount && parsedAmount <= state.balance;

  const handleSaveWallet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidBep20Address(addressInput)) {
      showToast('Enter a valid 42-character BEP20 (0x...) address');
      return;
    }
    saveBep20Address(addressInput);
  };

  const handleConfirmWithdrawal = () => {
    const ok = submitBep20Withdrawal(parsedAmount);
    setConfirmOpen(false);
    if (ok) {
      setAmountInput('');
    }
  };

  return (
    <div className="space-y-4 screen-enter">
      {/* Balance Hero Card */}
      <section className="rounded-[24px] bg-[#281C10] border border-[#59401D] p-5 flex flex-col items-center text-center">
        <FrogMinerCoin size={78} animated />
        <div className="mt-2 text-xs font-bold text-[#D5C4A4]">Available balance</div>
        <div
          className="mt-0.5 text-3xl font-black text-[#FFDF18] tabular-nums"
          style={{ fontFamily: "'Nunito', sans-serif" }}
        >
          {formatPoints(state.balance)} {APP_CONFIG.pointLabel}
        </div>
        <div className="mt-1 text-[11px] text-[#D5C4A4]">
          Network: BNB Smart Chain (BEP20)
        </div>
      </section>

      {/* BEP20 Address Input Card */}
      <form
        onSubmit={handleSaveWallet}
        className="rounded-[24px] bg-[#281C10] border border-[#59401D] p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <div className="text-sm font-black text-[#FFF4D9]">
            BEP20 wallet (BNB Smart Chain)
          </div>
          {hasValidWallet && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black">
              Saved
            </span>
          )}
        </div>
        <p className="text-xs text-[#D5C4A4]">
          Paste your {APP_CONFIG.pointLabel} deposit address on BNB Smart Chain (BEP20): Binance, Trust Wallet, MetaMask...
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            placeholder="Your BEP20 address (0x...)"
            className="flex-1 min-h-[46px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-xs font-mono text-[#FFF4D9] focus:outline-none focus:border-[#FFDF18]"
          />
          <button
            type="submit"
            className="btn-gold-3d min-h-[46px] px-4 rounded-xl text-xs font-black shrink-0"
          >
            Save
          </button>
        </div>
      </form>

      {/* Eligibility & Withdrawal Request Card */}
      <section className="rounded-[24px] bg-[#281C10] border border-[#59401D] p-4 space-y-3">
        <div className="text-sm font-black text-[#FFF4D9]">Withdraw {APP_CONFIG.pointLabel}</div>

        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between rounded-xl bg-[#1A120A] border border-[#3E2C14] px-3 py-2.5">
            <span className="text-[#D5C4A4]">
              Minimum {formatPoints(APP_CONFIG.minWithdrawalAmount)} {APP_CONFIG.pointLabel}
            </span>
            {hasEnoughBalance ? (
              <span className="text-emerald-300 font-black">Eligible</span>
            ) : (
              <span className="text-[#FFDF18] font-bold tabular-nums">
                {formatPoints(APP_CONFIG.minWithdrawalAmount - state.balance)} to go
              </span>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl bg-[#1A120A] border border-[#3E2C14] px-3 py-2.5">
            <span className="text-[#D5C4A4]">
              Required lifetime ads ({APP_CONFIG.requiredLifetimeAdsForWithdrawal})
            </span>
            {hasEnoughAds ? (
              <span className="text-emerald-300 font-black">
                {state.lifetimeAds}/{APP_CONFIG.requiredLifetimeAdsForWithdrawal}
              </span>
            ) : (
              <span className="text-[#FFDF18] font-bold tabular-nums">
                {state.lifetimeAds}/{APP_CONFIG.requiredLifetimeAdsForWithdrawal} ads
              </span>
            )}
          </div>
        </div>

        {/* Amount + Max */}
        <div className="flex gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder={`Amount (min ${formatPoints(APP_CONFIG.minWithdrawalAmount)})`}
            className="flex-1 min-h-[46px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-sm font-bold text-[#FFF4D9] tabular-nums focus:outline-none focus:border-[#FFDF18]"
          />
          <button
            type="button"
            onClick={() => setAmountInput(String(state.balance))}
            className="min-h-[46px] px-3.5 rounded-xl bg-[#1A120A] border border-[#59401D] text-xs font-black text-[#FFDF18]"
          >
            Max
          </button>
        </div>

        <button
          type="button"
          disabled={!hasValidWallet || !hasEnoughBalance || !hasEnoughAds || !isAmountValid}
          onClick={() => setConfirmOpen(true)}
          className="btn-gold-3d w-full min-h-[48px] rounded-2xl text-sm font-black disabled:opacity-45"
        >
          Request BEP20 Withdrawal
        </button>
      </section>

      {/* Withdrawal History */}
      {state.withdrawalHistory.length > 0 && (
        <section className="rounded-[24px] bg-[#281C10] border border-[#59401D] p-4 space-y-2.5">
          <div className="text-sm font-black text-[#FFF4D9]">Withdrawal History</div>
          {state.withdrawalHistory.map((w) => (
            <div
              key={w.id}
              className="rounded-xl bg-[#1A120A] border border-[#3E2C14] p-3 flex items-center justify-between gap-2 text-xs"
            >
              <div>
                <div className="font-black text-[#FFF4D9] tabular-nums">
                  {formatPoints(w.amount)} {APP_CONFIG.pointLabel}
                </div>
                <div className="font-mono text-[11px] text-[#D5C4A4]">
                  {shortenAddress(w.bep20Address)} · {w.createdAt}
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                  w.status === 'Paid'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : w.status === 'Rejected'
                    ? 'bg-red-500/20 text-red-300'
                    : 'bg-amber-500/20 text-[#FFDF18]'
                }`}
              >
                {w.status}
              </span>
            </div>
          ))}
        </section>
      )}

      {/* Confirmation Sheet */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-sm p-4 modal-fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[390px] rounded-[24px] bg-[#281C10] border border-[#59401D] p-5 space-y-4 text-[#FFF4D9]">
            <h3 className="text-lg font-black">Confirm BEP20 Payout</h3>
            <div className="rounded-2xl bg-[#1A120A] border border-[#59401D] p-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#D5C4A4]">Network</span>
                <span className="font-extrabold text-[#FFDF18]">BNB Smart Chain (BEP20)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#D5C4A4]">Amount</span>
                <span className="font-black text-[#FFDF18] tabular-nums">
                  {formatPoints(parsedAmount)} {APP_CONFIG.pointLabel}
                </span>
              </div>
              <div className="flex flex-col gap-1 pt-1 border-t border-[#2E2010]">
                <span className="text-[#D5C4A4]">BEP20 Receiving Address</span>
                <span className="font-mono text-[11px] text-[#FFF4D9] break-all">
                  {state.savedBep20Address}
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-[#2E2010]">
                <span className="text-[#D5C4A4]">Remaining balance</span>
                <span className="font-black text-[#FFF4D9] tabular-nums">
                  {formatPoints(state.balance - parsedAmount)} {APP_CONFIG.pointLabel}
                </span>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={handleConfirmWithdrawal}
                className="btn-gold-3d flex-1 min-h-[48px] rounded-2xl text-sm font-black"
              >
                Confirm Withdrawal
              </button>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="min-h-[48px] px-4 rounded-2xl bg-[#1A120A] border border-[#59401D] text-[#FFF4D9] font-bold text-sm"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 8. ROOT APPLICATION SHELL, REWARD PARTICLES, SOUND & FLOATING GOLD DOCK
// ============================================================================
export default function App() {
  const [state, setState] = useState<UserMiningState>(() => loadLocalUserState());
  const stateRef = useRef<UserMiningState>(state);
  stateRef.current = state;

  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [displayedBalance, setDisplayedBalance] = useState<number>(state.balance);
  const displayedBalanceRef = useRef<number>(state.balance);
  displayedBalanceRef.current = displayedBalance;

  const [balancePulse, setBalancePulse] = useState(false);
  const [rewardBurst, setRewardBurst] = useState<{ id: number; amount: number } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isAdModalOpen, setIsAdModalOpen] = useState(false);
  const [liveTasks, setLiveTasks] = useState<SupabaseTaskItem[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardUserRow[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [showSplashOverlay, setShowSplashOverlay] = useState(true);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const refreshLiveTasks = useCallback(async () => {
    setTasksLoading(true);
    const items = await fetchActiveTasksFromSupabase();
    setLiveTasks(items);
    setTasksLoading(false);
  }, []);

  const refreshLeaderboard = useCallback(async () => {
    setLeaderboardLoading(true);
    const rows = await fetchLeaderboardFromSupabase();
    setLeaderboard(rows);
    setLeaderboardLoading(false);
  }, []);

  // Telegram WebApp Initialization + Initial Supabase Sync
  useEffect(() => {
    try {
      const tg = (
        window as unknown as {
          Telegram?: { WebApp?: { ready?: () => void; expand?: () => void } };
        }
      )?.Telegram?.WebApp;
      tg?.ready?.();
      tg?.expand?.();
    } catch {
      // Safe outside Telegram
    }
    void syncUserToSupabase(stateRef.current);
    void refreshLiveTasks();
    void refreshLeaderboard();
  }, [refreshLiveTasks, refreshLeaderboard]);

  // Synchronous State Update + Local & Supabase Persistence (No Async Setter Bugs)
  const commitStateUpdate = useCallback(
    (updater: (prev: UserMiningState) => UserMiningState): UserMiningState => {
      const next = updater(stateRef.current);
      stateRef.current = next;
      setState(next);
      saveLocalUserState(next);
      void syncUserToSupabase(next);
      return next;
    },
    []
  );

  // Countdown Ticker
  useEffect(() => {
    const interval = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      const currState = stateRef.current;
      if (currState.miningEndTime && !currState.miningReadyToClaim && current >= currState.miningEndTime) {
        commitStateUpdate((prev) => {
          if (prev.miningEndTime && !prev.miningReadyToClaim && Date.now() >= prev.miningEndTime) {
            return { ...prev, miningReadyToClaim: true };
          }
          return prev;
        });
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [commitStateUpdate]);

  // Smooth 450ms Count-Up Animation for Header Balance
  useEffect(() => {
    const startVal = displayedBalanceRef.current;
    const endVal = state.balance;
    if (startVal === endVal) return;

    const startTime = performance.now();
    const duration = 450;
    let raf = 0;

    const animateBalance = (t: number) => {
      const p = Math.min(1, (t - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const nextDisplay = Math.round(startVal + (endVal - startVal) * eased);
      displayedBalanceRef.current = nextDisplay;
      setDisplayedBalance(nextDisplay);
      if (p < 1) {
        raf = window.requestAnimationFrame(animateBalance);
      }
    };

    raf = window.requestAnimationFrame(animateBalance);
    return () => window.cancelAnimationFrame(raf);
  }, [state.balance]);

  const triggerRewardChoreography = useCallback((amount: number) => {
    if (amount <= 0) return;
    playPepeRewardSound();
    setBalancePulse(true);
    setRewardBurst({ id: Date.now(), amount });
    window.setTimeout(() => setBalancePulse(false), 550);
    window.setTimeout(() => setRewardBurst(null), 950);
  }, []);

  const completeAdReward = useCallback((): boolean => {
    const prev = stateRef.current;
    if (prev.todayAds >= APP_CONFIG.dailyAdCap) return false;

    commitStateUpdate((curr) => ({
      ...curr,
      balance: curr.balance + APP_CONFIG.adRewardAmount,
      todayEarnings: curr.todayEarnings + APP_CONFIG.adRewardAmount,
      todayAds: curr.todayAds + 1,
      lifetimeAds: curr.lifetimeAds + 1
    }));
    triggerRewardChoreography(APP_CONFIG.adRewardAmount);
    return true;
  }, [commitStateUpdate, triggerRewardChoreography]);

  const claimMiningSession = useCallback((): boolean => {
    const prev = stateRef.current;
    if (!prev.miningReadyToClaim) return false;

    commitStateUpdate((curr) => ({
      ...curr,
      balance: curr.balance + APP_CONFIG.miningSessionReward,
      todayEarnings: curr.todayEarnings + APP_CONFIG.miningSessionReward,
      miningReadyToClaim: false,
      miningEndTime: null,
      totalMiningSessionsClaimed: curr.totalMiningSessionsClaimed + 1
    }));
    triggerRewardChoreography(APP_CONFIG.miningSessionReward);
    return true;
  }, [commitStateUpdate, triggerRewardChoreography]);

  const startNextMiningSession = useCallback(() => {
    commitStateUpdate((curr) => ({
      ...curr,
      miningReadyToClaim: false,
      miningEndTime: Date.now() + APP_CONFIG.miningSessionDurationMs
    }));
    showToast('24-hour mining session started!');
  }, [commitStateUpdate, showToast]);

  const visitExternalTask = useCallback(
    (task: SupabaseTaskItem) => {
      if (task.url) {
        window.open(task.url, '_blank', 'noopener,noreferrer');
      }
      commitStateUpdate((curr) => ({
        ...curr,
        visitedTaskIds: curr.visitedTaskIds.includes(task.id)
          ? curr.visitedTaskIds
          : [...curr.visitedTaskIds, task.id]
      }));
      showToast('Task opened — tap Claim to collect reward!');
    },
    [commitStateUpdate, showToast]
  );

  const claimLiveTaskReward = useCallback(
    (task: SupabaseTaskItem): boolean => {
      const prev = stateRef.current;
      if (prev.claimedTaskIds.includes(task.id)) return false;

      if (task.task_type === 'ads_milestone') {
        if (prev.lifetimeAds < (task.target_count || 10)) return false;
      } else if (task.task_type === 'mining_milestone') {
        if (prev.totalMiningSessionsClaimed < (task.target_count || 1)) return false;
      } else {
        if (!prev.visitedTaskIds.includes(task.id)) return false;
      }

      const grantedReward = Number(task.reward) || 0;
      if (grantedReward <= 0) return false;

      commitStateUpdate((curr) => ({
        ...curr,
        balance: curr.balance + grantedReward,
        todayEarnings: curr.todayEarnings + grantedReward,
        taskRewardsTotal: curr.taskRewardsTotal + grantedReward,
        claimedTaskIds: [...curr.claimedTaskIds, task.id]
      }));
      triggerRewardChoreography(grantedReward);
      return true;
    },
    [commitStateUpdate, triggerRewardChoreography]
  );

  const saveBep20Address = useCallback(
    (address: string): boolean => {
      const trimmed = address.trim();
      if (!isValidBep20Address(trimmed)) return false;
      commitStateUpdate((curr) => ({
        ...curr,
        savedBep20Address: trimmed
      }));
      showToast('BEP20 wallet address saved!');
      return true;
    },
    [commitStateUpdate, showToast]
  );

  const submitBep20Withdrawal = useCallback(
    (amount: number): boolean => {
      const prev = stateRef.current;
      if (!isValidBep20Address(prev.savedBep20Address)) return false;
      if (amount < APP_CONFIG.minWithdrawalAmount || amount > prev.balance) return false;
      if (prev.lifetimeAds < APP_CONFIG.requiredLifetimeAdsForWithdrawal) return false;

      const entry: WithdrawalEntry = {
        id:
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `wd_${Date.now()}`,
        userId: getTelegramUserProfile().id,
        userName: prev.userName,
        amount,
        bep20Address: prev.savedBep20Address,
        status: 'Pending',
        createdAt: new Date().toLocaleString()
      };

      commitStateUpdate((curr) => ({
        ...curr,
        balance: curr.balance - amount,
        withdrawalHistory: [entry, ...curr.withdrawalHistory]
      }));
      void insertWithdrawalToSupabase(entry);
      showToast(`BEP20 withdrawal of ${formatPoints(amount)} ${APP_CONFIG.pointLabel} submitted!`);
      return true;
    },
    [commitStateUpdate, showToast]
  );

  const handleSplashFinish = useCallback(() => {
    setShowSplashOverlay(false);
  }, []);

  const contextValue: AppContextValue = {
    state,
    activeTab,
    setActiveTab,
    nowMs,
    displayedBalance,
    balancePulse,
    rewardBurst,
    toastMessage,
    showToast,
    isAdModalOpen,
    openAdModal: () => setIsAdModalOpen(true),
    closeAdModal: () => setIsAdModalOpen(false),
    completeAdReward,
    claimMiningSession,
    startNextMiningSession,
    liveTasks,
    tasksLoading,
    refreshLiveTasks,
    visitExternalTask,
    claimLiveTaskReward,
    leaderboard,
    leaderboardLoading,
    refreshLeaderboard,
    saveBep20Address,
    submitBep20Withdrawal
  };

  const navItems: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'tasks', label: 'Tasks', icon: CheckSquare },
    { id: 'invite', label: 'Invite', icon: Users },
    { id: 'top', label: 'Top', icon: Trophy },
    { id: 'wallet', label: 'Wallet', icon: Wallet }
  ];

  const activeTabIndex = navItems.findIndex((item) => item.id === activeTab);

  return (
    <AppContext.Provider value={contextValue}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Nunito:wght@800;900&display=swap');

        body {
          background-color: #120D07;
          color: #FFF4D9;
          font-family: 'DM Sans', system-ui, -apple-system, sans-serif;
          margin: 0;
          -webkit-tap-highlight-color: transparent;
        }

        .btn-gold-3d {
          background: linear-gradient(180deg, #FFF066 0%, #FFDF18 52%, #EAB308 100%);
          color: #1A1208;
          box-shadow: 0 3px 0 #8A5200, inset 0 1px 0 rgba(255, 255, 255, 0.7);
          transition: transform 140ms ease, box-shadow 140ms ease, filter 140ms ease;
        }

        .btn-gold-3d:hover:not(:disabled) {
          filter: brightness(1.04);
        }

        .btn-gold-3d:active:not(:disabled) {
          transform: translateY(2px);
          box-shadow: 0 1px 0 #8A5200, inset 0 1px 0 rgba(255, 255, 255, 0.5);
        }

        @keyframes frogBreathe {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-3px); }
        }

        .frog-breathe {
          animation: frogBreathe 3.4s ease-in-out infinite;
        }

        /* Realistic Eyelid Blink (Single blink + quick double blink cycle) */
        @keyframes frogEyelidShut {
          0%, 42%, 48%, 84%, 90%, 93%, 98%, 100% {
            transform: scaleY(0);
          }
          45%, 87%, 95.5% {
            transform: scaleY(1);
          }
        }

        .frog-eyelid-shut {
          transform: scaleY(0);
          animation: frogEyelidShut 5.2s ease-in-out infinite;
        }

        @keyframes frogLampPulse {
          0%, 100% { opacity: 0.25; transform: scale(0.95); }
          50% { opacity: 0.65; transform: scale(1.18); }
        }

        .frog-lamp-glow {
          transform-origin: 110px 62.5px;
          animation: frogLampPulse 2.2s ease-in-out infinite;
        }

        @keyframes coinShineSweep {
          0%, 60% { transform: translateX(-160px) rotate(24deg); }
          100% { transform: translateX(260px) rotate(24deg); }
        }

        .coin-shine {
          animation: coinShineSweep 4.5s ease-in-out infinite;
        }

        @keyframes miningOrbit {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        .mining-orbit {
          animation: miningOrbit 6s linear infinite;
        }

        @keyframes screenEnter {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .screen-enter {
          animation: screenEnter 220ms ease-out;
        }

        @keyframes modalFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        .modal-fade-in {
          animation: modalFadeIn 180ms ease-out;
        }

        @keyframes particleFly {
          0% { opacity: 1; transform: translate(0, 0) scale(1); }
          100% { opacity: 0; transform: translate(24px, -110px) scale(0.65); }
        }

        .gold-particle {
          animation: particleFly 880ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }

        @media (prefers-reduced-motion: reduce) {
          .frog-breathe, .frog-eyelid-shut, .frog-lamp-glow, .coin-shine, .mining-orbit, .gold-particle, .screen-enter {
            animation: none !important;
          }
        }
      `}</style>

      {showSplashOverlay ? (
        <SplashLaunchScreen onFinish={handleSplashFinish} />
      ) : (
        <div className="min-h-[100dvh] w-full bg-[#120D07] text-[#FFF4D9] flex justify-center">
          <div className="w-full max-w-[430px] min-h-[100dvh] flex flex-col px-4 pt-3 pb-28 relative">
            {/* Clean Player Header (Zero Admin Panel) */}
            <header className="flex items-center justify-between gap-2 py-2">
              <div className="flex items-center gap-2.5 text-left min-h-[44px]">
                <div className="w-10 h-10 rounded-full bg-[#281C10] border border-[#FFDF18]/60 flex items-center justify-center shrink-0">
                  <FrogMinerCoin size={32} animated />
                </div>
                <div>
                  <div className="text-sm font-black text-[#FFF4D9] leading-tight">
                    {state.userName}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="px-1.5 py-0.2 rounded bg-[#FFDF18] text-[#1A1208] text-[10px] font-black">
                      Lv {state.userLevel}
                    </span>
                    <span className="text-[11px] text-[#D5C4A4]">{state.userRankTitle}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center relative">
                {/* Gold-rimmed Balance Pill */}
                <div
                  className={`h-10 px-3.5 rounded-full bg-[#281C10] border flex items-center gap-2 shadow-inner transition-transform duration-200 ${
                    balancePulse
                      ? 'scale-110 border-[#FFF59D] shadow-[0_0_16px_rgba(255,223,24,0.55)]'
                      : 'border-[#FFDF18]/70'
                  }`}
                >
                  <FrogMinerCoin size={22} />
                  <span className="text-sm font-black text-[#FFDF18] tabular-nums">
                    {formatPoints(displayedBalance)}
                  </span>
                </div>

                {/* Reward Burst Particles */}
                {rewardBurst && (
                  <div
                    key={rewardBurst.id}
                    className="pointer-events-none absolute -bottom-6 right-4 flex items-center gap-1"
                  >
                    <span className="gold-particle px-2.5 py-0.5 rounded-full bg-[#FFDF18] text-[#1A1208] text-xs font-black shadow-lg">
                      +{formatPoints(rewardBurst.amount)} {APP_CONFIG.pointLabel}
                    </span>
                  </div>
                )}
              </div>
            </header>

            {/* Toast Banner */}
            {toastMessage && (
              <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#281C10] border border-[#FFDF18] text-xs font-black text-[#FFDF18] shadow-xl whitespace-nowrap">
                {toastMessage}
              </div>
            )}

            {/* Main Screen Content */}
            <main className="flex-1 pt-2">
              {activeTab === 'home' && <HomeScreen />}
              {activeTab === 'tasks' && <TasksScreen />}
              {activeTab === 'invite' && <InviteScreen />}
              {activeTab === 'top' && <TopScreen />}
              {activeTab === 'wallet' && <WalletScreen />}
            </main>

            {/* Floating Cocoa & Gold Navigation Dock */}
            <nav
              aria-label="Primary Navigation"
              className="fixed bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[406px] z-30 rounded-[24px] bg-[#281C10]/95 backdrop-blur-md border border-[#59401D] p-1.5 shadow-2xl"
            >
              <div className="relative grid grid-cols-5 items-center">
                {/* Sliding Active Yellow Tile */}
                <div
                  className="absolute top-0 bottom-0 w-1/5 p-0.5 transition-transform duration-200 ease-out pointer-events-none"
                  style={{ transform: `translateX(${activeTabIndex * 100}%)` }}
                >
                  <div className="w-full h-full rounded-[18px] bg-gradient-to-b from-[#FFF066] to-[#FFDF18] shadow-[0_2px_0_#8A5200]" />
                </div>

                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`relative z-10 min-h-[52px] flex flex-col items-center justify-center gap-0.5 rounded-[18px] transition-colors ${
                        isActive ? 'text-[#1A1208]' : 'text-[#D5C4A4] hover:text-[#FFF4D9]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      <span className="text-[11px] font-black leading-none">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </nav>
          </div>

          {/* Sponsored Ad Modal */}
          <AdSimulationModal />
        </div>
      )}
    </AppContext.Provider>
  );
}
