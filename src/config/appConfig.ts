export const APP_CONFIG = {
  appName: 'Pepe-token-mining',
  pointLabel: 'PEPE',
  tagline: 'DIG · INVITE · EARN PEPE',
  monetagZoneId: '12468224',
  supabase: {
    url: 'https://wgbokfqhjnrpsmvgesxa.supabase.co',
    anonKey: 'sb_publishable_6eiszX8GzUbLOd3ySvsqjQ_EasziQ25'
  },
  splashDurationMs: 5000,
  adDurationSeconds: 4,
  directLinkVerifySeconds: 5
} as const;

export type TabId = 'home' | 'tasks' | 'invite' | 'top' | 'wallet';

export interface AppSettings {
  mining_session_reward: number;
  mining_session_hours: number;
  ad_reward_amount: number;
  daily_ad_cap: number;
  direct_link_url: string;
  direct_link_reward: number;
  daily_direct_link_cap: number;
  min_withdrawal_amount: number;
  required_lifetime_ads_for_withdrawal: number;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  mining_session_reward: 1000,
  mining_session_hours: 24,
  ad_reward_amount: 100,
  daily_ad_cap: 100,
  direct_link_url: '',
  direct_link_reward: 150,
  daily_direct_link_cap: 20,
  min_withdrawal_amount: 50000,
  required_lifetime_ads_for_withdrawal: 30
};

export interface RequiredChannelItem {
  id: string;
  title: string;
  chat_id: string;
  url: string;
  is_active: boolean;
}

export interface SupabaseTaskItem {
  id: string;
  title: string;
  reward: number;
  task_type: string; // 'social_follow' | 'telegram_join' | 'sponsored_ad' | 'link' | 'ads_milestone' | 'mining_milestone'
  url?: string | null;
  target_count?: number | null;
  is_active: boolean;
}

export interface LeaderboardUserRow {
  telegram_id: string;
  username: string;
  photo_url?: string | null;
  balance: number;
  lifetime_ads?: number;
  lifetime_direct_link_visits?: number;
  bep20_address?: string | null;
}

export interface WithdrawalEntry {
  id: string;
  telegram_id?: string;
  userId?: string;
  user_name?: string;
  userName?: string;
  amount: number;
  bep20_address?: string;
  bep20Address?: string;
  status: 'Pending' | 'Paid' | 'Rejected';
  tx_hash?: string | null;
  txHash?: string;
  created_at?: string;
  createdAt?: string;
}

export interface ActivityEntry {
  id: string;
  telegram_id?: string;
  title: string;
  category: 'mining' | 'ad' | 'direct_link' | 'task' | 'withdrawal';
  amount: number;
  created_at: string;
}

export interface UserMiningState {
  userName: string;
  photoUrl: string;
  userLevel: number;
  userRankTitle: string;
  referralCode: string;
  balance: number;
  todayEarnings: number;
  todayAds: number;
  lifetimeAds: number;
  todayDirectLinkVisits: number;
  lifetimeDirectLinkVisits: number;
  taskRewardsTotal: number;
  lastUtcDay: string;
  miningEndTime: number | null;
  miningReadyToClaim: boolean;
  totalMiningSessionsClaimed: number;
  visitedTaskIds: string[];
  claimedTaskIds: string[];
  verifiedChannelIds: string[];
  invitesCount: number;
  referralEarnings: number;
  savedBep20Address: string;
  withdrawalHistory: WithdrawalEntry[];
  activityHistory: ActivityEntry[];
}

export interface TelegramProfile {
  id: string;
  name: string;
  photoUrl: string;
  isTelegram: boolean;
}

export function getTelegramUserProfile(): TelegramProfile {
  if (typeof window === 'undefined') {
    return { id: 'miner_ssr', name: 'Pepe Miner', photoUrl: '', isTelegram: false };
  }
  try {
    const tgUser = (
      window as unknown as {
        Telegram?: {
          WebApp?: {
            initDataUnsafe?: {
              user?: {
                id?: number;
                first_name?: string;
                last_name?: string;
                username?: string;
                photo_url?: string;
              };
            };
          };
        };
      }
    )?.Telegram?.WebApp?.initDataUnsafe?.user;

    if (tgUser?.id) {
      const fullName = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ').trim();
      return {
        id: String(tgUser.id),
        name: fullName || tgUser.username || `Miner_${tgUser.id}`,
        photoUrl: tgUser.photo_url || '',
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
  return { id: fallbackId, name: 'Pepe Miner', photoUrl: '', isTelegram: false };
}

export function openExternalUrl(url: string): void {
  if (!url || typeof window === 'undefined') return;
  try {
    const tg = (
      window as unknown as {
        Telegram?: {
          WebApp?: {
            openTelegramLink?: (u: string) => void;
            openLink?: (u: string) => void;
          };
        };
      }
    )?.Telegram?.WebApp;

    if (url.includes('t.me/') && tg?.openTelegramLink) {
      tg.openTelegramLink(url);
      return;
    }
    if (tg?.openLink) {
      tg.openLink(url);
      return;
    }
  } catch {
    // Fallback to window.open
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

// ============================================================================
// MONETAG HIGH-eCPM SDK HELPERS (Zone 12468224)
// ============================================================================
type MonetagFn = (options?: string | Record<string, unknown>) => Promise<unknown>;

function getMonetagSdk(): MonetagFn | null {
  if (typeof window === 'undefined') return null;
  const fn = (window as unknown as Record<string, unknown>)[`show_${APP_CONFIG.monetagZoneId}`];
  return typeof fn === 'function' ? (fn as MonetagFn) : null;
}

export function preloadMonetagAd(ymid: string): void {
  const sdk = getMonetagSdk();
  if (!sdk) return;
  try {
    void sdk({ type: 'preload', ymid }).catch(() => {});
  } catch {
    // Ignore preload failures
  }
}

let inAppInitialized = false;
export function initMonetagInAppInterstitial(): void {
  if (inAppInitialized) return;
  const sdk = getMonetagSdk();
  if (!sdk) return;
  inAppInitialized = true;
  try {
    void sdk({
      type: 'inApp',
      inAppSettings: {
        frequency: 2,
        capping: 0.1,
        interval: 45,
        timeout: 6,
        everyPage: false
      }
    }).catch(() => {});
  } catch {
    // Ignore in-app interstitial errors
  }
}

export async function triggerMonetagHighEcpmAd(
  ymid: string,
  requestVar: string,
  preferredFormat: 'interstitial' | 'pop' = 'interstitial'
): Promise<{ shown: boolean; viaSdk: boolean }> {
  const sdk = getMonetagSdk();
  if (!sdk) {
    return { shown: false, viaSdk: false };
  }

  try {
    if (preferredFormat === 'pop') {
      await sdk({ type: 'pop', ymid, requestVar });
      return { shown: true, viaSdk: true };
    }
    // Primary: Rewarded Interstitial
    await sdk({ ymid, requestVar });
    preloadMonetagAd(ymid);
    return { shown: true, viaSdk: true };
  } catch {
    // Fallback: Try Rewarded Popup for higher fill & eCPM
    if (preferredFormat === 'interstitial') {
      try {
        await sdk({ type: 'pop', ymid, requestVar: `${requestVar}_pop` });
        preloadMonetagAd(ymid);
        return { shown: true, viaSdk: true };
      } catch {
        return { shown: false, viaSdk: true };
      }
    }
    return { shown: false, viaSdk: true };
  }
}

// ============================================================================
// SINGLETON COIN CHIME SOUND & FORMATTING HELPERS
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

export function playPepeRewardSound(): void {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    const triggerNotes = () => {
      const now = ctx.currentTime;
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
    // Ignore audio errors
  }
}

export function getCurrentUtcDayString(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function getNextUtcMidnightIso(now = Date.now()): string {
  const d = new Date(now);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0);
  return new Date(next).toISOString().slice(11, 16) + ' UTC';
}

export function formatPoints(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString('en-US');
}

export function formatCountdown(msRemaining: number): string {
  const totalSeconds = Math.max(0, Math.floor(msRemaining / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

export function isValidBep20Address(addr: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(addr.trim());
}

export function shortenAddress(addr: string): string {
  if (!addr || addr.length < 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function createUuidOrId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}
