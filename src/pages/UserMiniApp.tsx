import React, {
  useState,
  useEffect,
  useContext,
  createContext,
  useRef,
  useCallback,
} from "react";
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
  ExternalLink,
  RefreshCw,
  Zap,
  Globe,
  Crown,
  ArrowUpRight,
  ArrowDownLeft,
  History,
} from "lucide-react";
import {
  APP_CONFIG,
  AppSettings,
  DEFAULT_APP_SETTINGS,
  RequiredChannelItem,
  SupabaseTaskItem,
  LeaderboardUserRow,
  WithdrawalEntry,
  ActivityEntry,
  UserMiningState,
  TabId,
  getTelegramUserProfile,
  getCurrentUtcDayString,
  getNextUtcMidnightIso,
  openExternalUrl,
  showRewardAd,
  playPepeRewardSound,
  formatPoints,
  formatCountdown,
  isValidBep20Address,
  shortenAddress,
  createUuidOrId,
} from "../config/appConfig";
import { api, fetchActiveTasksFromSupabase } from "../services/supabaseApi";
import { FrogMinerCoin, UserAvatar } from "../components/FrogMinerCoin";
import { SplashLaunchScreen } from "../components/SplashLaunchScreen";
import { ChannelJoinGate } from "../components/ChannelJoinGate";
function count(value: unknown) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function createInitialUserState(settings: AppSettings): UserMiningState {
  const now = Date.now();
  const profile = getTelegramUserProfile();
  return {
    userName: profile.name,
    photoUrl: profile.photoUrl,
    userLevel: 1,
    userRankTitle: "Digger",
    referralCode: `PEPE-${profile.id.slice(-5).toUpperCase()}`,
    balance: 0,
    todayEarnings: 0,
    todayAds: 0,
    lifetimeAds: 0,
    todayDirectLinkVisits: 0,
    lifetimeDirectLinkVisits: 0,
    taskRewardsTotal: 0,
    lastUtcDay: getCurrentUtcDayString(now),
    miningEndTime: null,
    miningReadyToClaim: false,
    totalMiningSessionsClaimed: 0,
    visitedTaskIds: [],
    claimedTaskIds: [],
    verifiedChannelIds: [],
    invitesCount: 0,
    referralEarnings: 0,
    savedBep20Address: "",
    withdrawalHistory: [],
    activityHistory: [],
  };
}

interface AppContextValue {
  state: UserMiningState;
  settings: AppSettings;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  nowMs: number;
  displayedBalance: number;
  balancePulse: boolean;
  rewardBurst: { id: number; amount: number } | null;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  openAd1Modal: () => void;
  openAd2Modal: () => void;
  claimMiningSession: () => void;
  stopMining: () => void;
  startNextMiningSession: () => void;
  liveTasks: SupabaseTaskItem[];
  tasksLoading: boolean;
  refreshLiveTasks: () => Promise<void>;
  visitExternalTask: (task: SupabaseTaskItem) => Promise<void>;
  claimLiveTaskReward: (task: SupabaseTaskItem) => void;
  leaderboard: LeaderboardUserRow[];
  leaderboardLoading: boolean;
  refreshLeaderboard: () => Promise<void>;
  saveBep20Address: (address: string) => void;
  submitBep20Withdrawal: (amount: number) => Promise<boolean>;
  refreshWalletRecords: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);
function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppStore must be used inside AppProvider");
  return ctx;
}

// ============================================================================
// HOME SCREEN (Mining + Watch Ad 1 + Watch Ad 2 Direct Link)
// ============================================================================
const HomeScreen: React.FC = () => {
  const {
    state,
    settings,
    nowMs,
    openAd1Modal,
    openAd2Modal,
    claimMiningSession,
    stopMining,
    startNextMiningSession,
    showToast,
  } = useAppStore();

  const sessionDurationMs = settings.mining_session_hours * 3600 * 1000;
  const remainingMs = state.miningEndTime
    ? Math.max(0, state.miningEndTime - nowMs)
    : state.pausedSeconds != null
      ? state.pausedSeconds * 1000
      : sessionDurationMs;
  const elapsedMs = Math.max(0, sessionDurationMs - remainingMs);
  const progressRatio = state.miningReadyToClaim
    ? 1
    : Math.min(1, Math.max(0.04, elapsedMs / sessionDurationMs));

  const radius = 90;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progressRatio);
  const adsRemaining = Math.max(0, settings.daily_ad_cap - state.todayAds);
  const directLinksRemaining = Math.max(
    0,
    settings.daily_direct_link_cap - state.todayDirectLinkVisits,
  );
  const isMiningActive = Boolean(
    state.miningEndTime && !state.miningReadyToClaim,
  );

  const handleClaim = claimMiningSession;
  return (
    <div className="space-y-3.5 screen-enter">
      {/* Main Hero Mining Card */}
      <section className="rounded-[24px] bg-[#281C10] border border-[#59401D] shadow-[inset_0_1px_0_rgba(255,244,217,0.12)] p-4 flex flex-col items-center text-center relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 34%, rgba(255, 210, 40, 0.22) 0%, rgba(40, 28, 16, 0) 68%)",
          }}
        />

        <div className="relative w-[204px] h-[204px] flex items-center justify-center">
          <div
            className={`absolute w-[172px] h-[172px] rounded-full bg-[#FFDF18]/15 blur-xl ${
              isMiningActive || state.miningReadyToClaim
                ? "animate-pulse"
                : "opacity-40"
            }`}
          />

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
            <FrogMinerCoin size={160} animated />
          </div>
        </div>

        <div
          className="mt-2 text-[40px] leading-none font-black text-[#FFDF18] tabular-nums tracking-tight"
          style={{ fontFamily: "'Nunito', sans-serif" }}
        >
          {state.miningReadyToClaim ? "00:00:00" : formatCountdown(remainingMs)}
        </div>
        <p className="mt-1 text-xs font-semibold text-[#D5C4A4]">
          {formatPoints(settings.mining_session_reward)} {APP_CONFIG.pointLabel}{" "}
          at session completion
          {state.pausedSeconds != null ? " · Progress saved" : ""}
        </p>

        <div className="w-full mt-3.5">
          {state.miningReadyToClaim ? (
            <button
              type="button"
              onClick={handleClaim}
              className="btn-gold-3d w-full min-h-[48px] rounded-2xl text-base font-black"
            >
              Watch ad & claim {formatPoints(settings.mining_session_reward)}{" "}
              {APP_CONFIG.pointLabel}
            </button>
          ) : state.miningEndTime ? (
            <div className="w-full min-h-[48px] rounded-2xl bg-[#1A120A] border border-[#59401D] px-4 flex items-center justify-center gap-2 text-xs font-bold text-[#D5C4A4]">
              <Clock className="w-4 h-4 text-[#FFDF18] animate-pulse" />
              <span>Mining in progress</span>
              <button
                type="button"
                className="ml-auto min-h-[42px] px-3 text-[#FFDF18] font-black rounded-xl border border-[#806229]"
                onClick={stopMining}
              >
                Stop Mining
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={startNextMiningSession}
              className="btn-gold-3d w-full min-h-[48px] rounded-2xl text-base font-black flex items-center justify-center gap-2"
            >
              <Zap className="w-5 h-5 fill-current" />
              {state.pausedSeconds != null ? "Resume Mining" : "Start Mining"} ·
              Watch ad
            </button>
          )}
        </div>
      </section>

      {/* Three Compact Stat Tiles */}
      <section className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-[#281C10] border border-[#59401D] p-2.5 text-center">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#D5C4A4]">
            Today
          </div>
          <div className="mt-0.5 text-sm font-black text-[#FFDF18] tabular-nums">
            +{formatPoints(state.todayEarnings)}
          </div>
        </div>
        <div className="rounded-2xl bg-[#281C10] border border-[#59401D] p-2.5 text-center">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#D5C4A4]">
            Ads 1
          </div>
          <div className="mt-0.5 text-sm font-black text-[#FFF4D9] tabular-nums">
            {state.todayAds}/{settings.daily_ad_cap}
          </div>
        </div>
        <div className="rounded-2xl bg-[#281C10] border border-[#59401D] p-2.5 text-center">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#D5C4A4]">
            Ads 2
          </div>
          <div className="mt-0.5 text-sm font-black text-[#FFF4D9] tabular-nums">
            {state.todayDirectLinkVisits}/{settings.daily_direct_link_cap}
          </div>
        </div>
      </section>

      {/* Watch Ad 1 (Rewarded Interstitial) */}
      <section className="grid gap-4">
        <button
          type="button"
          onClick={openAd1Modal}
          disabled={adsRemaining <= 0}
          className="btn-gold-3d w-full min-h-[50px] rounded-2xl text-sm font-black flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Play className="w-4 h-4 fill-current" />
          Watch Ad 1 · +{formatPoints(settings.ad_reward_amount)}{" "}
          {APP_CONFIG.pointLabel}
        </button>

        {/* Watch Ad 2 */}
        <button
          type="button"
          onClick={openAd2Modal}
          disabled={directLinksRemaining <= 0}
          className="w-full min-h-[50px] rounded-2xl bg-[#281C10] border-2 border-[#FFDF18]/80 text-[#FFDF18] hover:bg-[#352413] text-sm font-black flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          <Globe className="w-4 h-4" />
          Watch Ad 2 · +{formatPoints(settings.direct_link_reward)}{" "}
          {APP_CONFIG.pointLabel}
          <span className="ml-1 px-2 py-0.5 rounded-full bg-[#FFDF18]/15 text-[10px] font-bold tabular-nums">
            {directLinksRemaining} left
          </span>
        </button>

        <p className="text-center text-[11px] text-[#D5C4A4]">
          Resets daily at {getNextUtcMidnightIso()} · Lifetime Ads:{" "}
          {state.lifetimeAds + state.lifetimeDirectLinkVisits}
        </p>
      </section>
    </div>
  );
};

// ============================================================================
// TASKS SCREEN (Clean User Copy — Zero Mention of Admin)
// ============================================================================
const TasksScreen: React.FC = () => {
  const {
    state,
    liveTasks,
    tasksLoading,
    refreshLiveTasks,
    visitExternalTask,
    claimLiveTaskReward,
    showToast,
  } = useAppStore();

  useEffect(() => {
    void refreshLiveTasks();
  }, [refreshLiveTasks]);

  const completedCount = liveTasks.filter((t) =>
    state.claimedTaskIds.includes(t.id),
  ).length;
  const totalCount = liveTasks.length;

  const isTaskClaimable = (task: SupabaseTaskItem): boolean => {
    if (state.claimedTaskIds.includes(task.id)) return false;
    if (task.task_type === "ads_milestone") {
      return (
        state.lifetimeAds + state.lifetimeDirectLinkVisits >=
        (task.target_count || 10)
      );
    }
    if (task.task_type === "mining_milestone") {
      return state.totalMiningSessionsClaimed >= (task.target_count || 1);
    }
    return state.visitedTaskIds.includes(task.id);
  };

  const getTaskBadgeLabel = (task: SupabaseTaskItem): string => {
    switch (task.task_type) {
      case "social_follow":
        return "Social Follow";
      case "telegram_join":
        return "Telegram Join";
      case "sponsored_ad":
        return "Sponsored Ad";
      case "ads_milestone":
        return `${Math.min(task.target_count || 10, state.lifetimeAds + state.lifetimeDirectLinkVisits)}/${
          task.target_count || 10
        } ads`;
      case "mining_milestone":
        return `${Math.min(task.target_count || 1, state.totalMiningSessionsClaimed)}/${
          task.target_count || 1
        } sessions`;
      default:
        return state.visitedTaskIds.includes(task.id)
          ? "Ready to claim"
          : "Special Task";
    }
  };

  const handleClaim = claimLiveTaskReward;
  return (
    <div className="space-y-4 screen-enter">
      <section className="rounded-[24px] bg-[#281C10] border border-[#59401D] p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-[#FFF4D9]">
              Earn Bonus {APP_CONFIG.pointLabel}
            </h2>
            <p className="text-xs text-[#D5C4A4]">
              {totalCount > 0
                ? `${completedCount} of ${totalCount} tasks completed`
                : "Complete tasks to boost your balance"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase text-[#D5C4A4]">
                Task Earned
              </div>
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
              <RefreshCw
                className={`w-4 h-4 ${tasksLoading ? "animate-spin" : ""}`}
              />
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

      {/* Live Tasks List */}
      <section className="space-y-2.5">
        {tasksLoading ? (
          <div className="rounded-[22px] bg-[#281C10] border border-[#59401D] p-6 text-center text-xs text-[#D5C4A4]">
            Loading tasks...
          </div>
        ) : liveTasks.length === 0 ? (
          <div className="rounded-[22px] bg-[#281C10] border border-[#59401D] p-6 text-center space-y-1.5">
            <div className="text-sm font-black text-[#FFF4D9]">
              No new tasks right now
            </div>
            <p className="text-xs text-[#D5C4A4]">
              Check back soon for fresh partner missions!
            </p>
          </div>
        ) : (
          liveTasks.map((task) => {
            const claimed = state.claimedTaskIds.includes(task.id);
            const claimable = isTaskClaimable(task);
            const isMilestone =
              task.task_type === "ads_milestone" ||
              task.task_type === "mining_milestone";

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
                    <div className="text-sm font-bold text-[#FFF4D9] truncate">
                      {task.title}
                    </div>
                    <div className="text-xs text-[#FFDF18] font-bold">
                      +{formatPoints(task.reward)} {APP_CONFIG.pointLabel}{" "}
                      <span className="text-[#D5C4A4] font-normal">
                        · {getTaskBadgeLabel(task)}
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
                    onClick={() => void visitExternalTask(task)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#1A120A] border border-[#59401D] text-xs font-black text-[#FFF4D9] flex items-center gap-1 shrink-0 hover:border-[#FFDF18]"
                  >
                    Start <ExternalLink className="w-3 h-3" />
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

// ============================================================================
// INVITE SCREEN
// ============================================================================
const InviteScreen: React.FC = () => {
  const { state, settings } = useAppStore();
  const [copied, setCopied] = useState(false);

  const inviteUrl =
    "https://t.me/Pepetokenmining_bot?start=ref_" + state.referralCode;
  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy your link", inviteUrl);
    }
  };
  const handleShareInvite = () => {
    const share =
      "https://t.me/share/url?url=" +
      encodeURIComponent(inviteUrl) +
      "&text=" +
      encodeURIComponent(
        "🐸 Join PEPE Mining! Tap Start, then Open PEPE Mining.",
      );
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.openTelegramLink) tg.openTelegramLink(share);
    else openExternalUrl(share);
  };
  return (
    <div className="space-y-4 screen-enter">
      <section className="rounded-[24px] bg-[#281C10] border border-[#59401D] p-5 text-center space-y-4">
        <div className="flex justify-center">
          <FrogMinerCoin size={92} animated />
        </div>
        <div>
          <h2 className="text-xl font-black text-[#FFF4D9]">
            Invite Fellow Miners
          </h2>
          <p className="text-xs text-[#D5C4A4] mt-1">
            Earn {formatPoints(settings.referral_reward)} PEPE when a new friend
            joins and verifies.
          </p>
        </div>

        <div className="rounded-2xl bg-[#1A120A] border border-[#59401D] p-3.5 flex items-center justify-between gap-2">
          <div className="text-left">
            <div className="text-[10px] font-bold uppercase text-[#D5C4A4]">
              Your referral link
            </div>
            <div className="text-xs font-bold text-[#FFDF18] break-all select-all">
              {inviteUrl}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="shrink-0 min-h-[42px] px-3.5 rounded-xl bg-[#281C10] border border-[#59401D] text-xs font-black text-[#FFF4D9] flex items-center gap-1.5"
          >
            {copied ? (
              <Check className="w-4 h-4 text-[#FFDF18]" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            {copied ? "Copied" : "Copy Link"}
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

      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-[#281C10] border border-[#59401D] p-4 text-center">
          <div className="text-[10px] font-bold uppercase text-[#D5C4A4]">
            Total Invites
          </div>
          <div className="mt-1 text-xl font-black text-[#FFF4D9] tabular-nums">
            {state.invitesCount}
          </div>
        </div>
        <div className="rounded-2xl bg-[#281C10] border border-[#59401D] p-4 text-center">
          <div className="text-[10px] font-bold uppercase text-[#D5C4A4]">
            Referral Earnings
          </div>
          <div className="mt-1 text-xl font-black text-[#FFDF18] tabular-nums">
            {formatPoints(state.referralEarnings)} {APP_CONFIG.pointLabel}
          </div>
        </div>
      </section>
    </div>
  );
};

// ============================================================================
// TOP LEADERBOARD SCREEN (Big #1 / #2 / #3 Podium + Real Telegram Avatars)
// ============================================================================
const TopScreen: React.FC = () => {
  const { state, leaderboard, leaderboardLoading, refreshLeaderboard } =
    useAppStore();
  const currentUserId = getTelegramUserProfile().id;

  useEffect(() => {
    void refreshLeaderboard();
  }, [refreshLeaderboard]);

  useEffect(() => {
    const i = setInterval(() => {
      if (!document.hidden) void refreshLeaderboard();
    }, 20000);
    return () => clearInterval(i);
  }, [refreshLeaderboard]);
  const sortedEntries = leaderboard;
  const top1 = sortedEntries[0];
  const top2 = sortedEntries[1];
  const top3 = sortedEntries[2];
  const restEntries = sortedEntries.slice(3);

  return (
    <div className="space-y-4 screen-enter">
      <div className="flex items-center justify-between px-1">
        <div>
          <h2 className="text-lg font-black text-[#FFF4D9]">Leaderboard</h2>
          <span className="text-[11px] font-semibold text-[#D5C4A4]">
            Top 100 · Lifetime PEPE earned
          </span>
        </div>
        <button
          type="button"
          onClick={() => void refreshLeaderboard()}
          aria-label="Refresh leaderboard"
          className="w-9 h-9 rounded-xl bg-[#281C10] border border-[#59401D] flex items-center justify-center text-[#FFDF18] hover:border-[#FFDF18]"
        >
          <RefreshCw
            className={`w-4 h-4 ${leaderboardLoading ? "animate-spin" : ""}`}
          />
        </button>
      </div>

      <section className="grid grid-cols-3 items-end gap-2 pt-6 pb-3 rounded-3xl bg-gradient-to-b from-[#402b0f] to-[#1d130a] px-2 border border-[#5c4218]">
        {[top2, top1, top3].map((u, i) => {
          const color = ["#d3e0f5", "#ffdf18", "#ffab70"][i];
          return (
            <div key={i} className="min-w-0 flex flex-col items-center">
              <span className="font-black text-lg" style={{ color }}>
                {i === 1 ? "♛ " : ""}#{[2, 1, 3][i]}
              </span>
              {u && (
                <div
                  className="rounded-full p-0.5 my-2"
                  style={{ background: color }}
                >
                  <UserAvatar
                    photoUrl={u.photo_url}
                    name={u.username}
                    size={i === 1 ? 62 : 46}
                  />
                </div>
              )}
              <div className="truncate w-full text-center text-xs font-bold">
                {u?.username || "Open"}
              </div>
              <div
                className="w-full rounded-t-xl mt-2 pt-3 text-center text-xs font-black break-all border-t-2"
                style={{
                  color,
                  background: color + "17",
                  borderColor: color,
                  minHeight: [72, 102, 58][i],
                }}
              >
                {u ? formatPoints(u.total_earned || 0) : "—"}
                <div className="text-[10px] mt-1">PEPE</div>
              </div>
            </div>
          );
        })}
      </section>
      {/* Ranks #4+ */}
      {restEntries.length > 0 && (
        <div className="space-y-2.5">
          {restEntries.map((user, idx) => {
            const rank = idx + 4;
            const isCurrentUser = user.telegram_id === currentUserId;
            return (
              <div
                key={user.telegram_id}
                className={`rounded-[20px] p-3 border flex items-center justify-between gap-3 ${
                  isCurrentUser
                    ? "bg-[#352413] border-[#FFDF18]"
                    : "bg-[#281C10] border-[#59401D]"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#1A120A] text-[#D5C4A4] flex items-center justify-center text-xs font-black shrink-0">
                    #{rank}
                  </div>
                  <UserAvatar
                    photoUrl={user.photo_url}
                    name={user.username}
                    size={38}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-black text-[#FFF4D9] truncate flex items-center gap-1.5">
                      <span>{user.username || "Miner"}</span>
                      {isCurrentUser && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#FFDF18] text-[#1A1208] font-black">
                          You
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-sm font-black text-[#FFDF18] tabular-nums">
                    {formatPoints(Number(user.total_earned || 0))}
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

// ============================================================================
// WALLET SCREEN (BEP20 Withdraw + Live Withdrawal Records + Activity History)
// ============================================================================
const WalletScreen: React.FC = () => {
  const {
    state,
    settings,
    saveBep20Address,
    submitBep20Withdrawal,
    refreshWalletRecords,
    showToast,
  } = useAppStore();

  const [addressInput, setAddressInput] = useState(
    state.savedBep20Address || "",
  );
  const [amountInput, setAmountInput] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [historyTab, setHistoryTab] = useState<"withdrawals" | "activity">(
    "withdrawals",
  );

  useEffect(() => {
    setAddressInput(state.savedBep20Address || "");
  }, [state.savedBep20Address]);

  useEffect(() => {
    void refreshWalletRecords();
  }, [refreshWalletRecords]);

  const parsedAmount = Math.floor(Number(amountInput) || 0);
  const hasValidWallet = isValidBep20Address(state.savedBep20Address);
  const hasEnoughBalance = state.balance >= settings.min_withdrawal_amount;
  const totalAdsForEligibility =
    count(state.lifetimeAds) + count(state.lifetimeDirectLinkVisits);
  const hasEnoughAds =
    totalAdsForEligibility >= settings.required_lifetime_ads_for_withdrawal;
  const isAmountValid =
    parsedAmount >= settings.min_withdrawal_amount &&
    parsedAmount <= state.balance;

  const handleSaveWallet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidBep20Address(addressInput)) {
      showToast("Enter a valid 42-character BEP20 (0x...) address");
      return;
    }
    saveBep20Address(addressInput);
  };

  const handleConfirmWithdrawal = async () => {
    const ok = await submitBep20Withdrawal(parsedAmount);
    setConfirmOpen(false);
    if (ok) {
      setAmountInput("");
    }
  };

  return (
    <div className="space-y-4 screen-enter">
      {/* Balance Hero Card */}
      <section className="rounded-[24px] bg-[#281C10] border border-[#59401D] p-5 flex flex-col items-center text-center">
        <FrogMinerCoin size={76} animated />
        <div className="mt-2 text-xs font-bold text-[#D5C4A4]">
          Available balance
        </div>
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
          Paste your {APP_CONFIG.pointLabel} deposit address on BNB Smart Chain
          (BEP20).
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

      {/* Withdraw Section */}
      <section className="rounded-[24px] bg-[#281C10] border border-[#59401D] p-4 space-y-3">
        <div className="text-sm font-black text-[#FFF4D9]">
          Withdraw {APP_CONFIG.pointLabel}
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between rounded-xl bg-[#1A120A] border border-[#3E2C14] px-3 py-2.5">
            <span className="text-[#D5C4A4]">
              Minimum payout: {formatPoints(settings.min_withdrawal_amount)}{" "}
              {APP_CONFIG.pointLabel}
            </span>
            {hasEnoughBalance ? (
              <span className="text-emerald-300 font-black">Eligible</span>
            ) : (
              <span className="text-[#FFDF18] font-bold tabular-nums">
                {formatPoints(settings.min_withdrawal_amount - state.balance)}{" "}
                to go
              </span>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl bg-[#1A120A] border border-[#3E2C14] px-3 py-2.5">
            <span className="text-[#D5C4A4]">
              Required ads ({settings.required_lifetime_ads_for_withdrawal})
            </span>
            {hasEnoughAds ? (
              <span className="text-emerald-300 font-black">
                {totalAdsForEligibility}/
                {settings.required_lifetime_ads_for_withdrawal}
              </span>
            ) : (
              <span className="text-[#FFDF18] font-bold tabular-nums">
                {totalAdsForEligibility}/
                {settings.required_lifetime_ads_for_withdrawal} ads
              </span>
            )}
          </div>
        </div>

        <div className="flex gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder={`Amount (min ${formatPoints(settings.min_withdrawal_amount)})`}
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
          disabled={
            !hasValidWallet ||
            !hasEnoughBalance ||
            !hasEnoughAds ||
            !isAmountValid
          }
          onClick={() => setConfirmOpen(true)}
          className="btn-gold-3d w-full min-h-[48px] rounded-2xl text-sm font-black disabled:opacity-45"
        >
          Request BEP20 Withdrawal
        </button>
      </section>

      {/* Withdrawal Records & Activity History Segmented Tabs */}
      <section className="rounded-[24px] bg-[#281C10] border border-[#59401D] p-4 space-y-3">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#1A120A] p-1 border border-[#3E2C14]">
          <button
            type="button"
            onClick={() => setHistoryTab("withdrawals")}
            className={`min-h-[38px] rounded-lg text-xs font-black transition-colors ${
              historyTab === "withdrawals"
                ? "bg-[#FFDF18] text-[#1A1208]"
                : "text-[#D5C4A4] hover:text-[#FFF4D9]"
            }`}
          >
            Withdrawal Records
          </button>
          <button
            type="button"
            onClick={() => setHistoryTab("activity")}
            className={`min-h-[38px] rounded-lg text-xs font-black flex items-center justify-center gap-1 transition-colors ${
              historyTab === "activity"
                ? "bg-[#FFDF18] text-[#1A1208]"
                : "text-[#D5C4A4] hover:text-[#FFF4D9]"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Activity History
          </button>
        </div>

        {historyTab === "withdrawals" ? (
          state.withdrawalHistory.length === 0 ? (
            <div className="py-5 text-center text-xs text-[#D5C4A4]">
              No withdrawal requests yet.
            </div>
          ) : (
            <div className="space-y-2">
              {state.withdrawalHistory.map((w) => {
                const addr = w.bep20Address || w.bep20_address || "";
                const dateLabel = w.created_at
                  ? new Date(w.created_at).toLocaleString()
                  : w.createdAt || "";
                const txHash = w.txHash || w.tx_hash;
                return (
                  <div
                    key={w.id}
                    className="rounded-xl bg-[#1A120A] border border-[#3E2C14] p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-black text-[#FFF4D9] tabular-nums">
                        {formatPoints(w.amount)} {APP_CONFIG.pointLabel}
                      </div>
                      <div className="font-mono text-[11px] text-[#D5C4A4] truncate">
                        {shortenAddress(addr)} · {dateLabel}
                      </div>
                      {txHash && (
                        <div className="font-mono text-[10px] text-emerald-300 truncate mt-0.5">
                          TX: {shortenAddress(txHash)}
                        </div>
                      )}
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 ${
                        w.status === "Paid"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : w.status === "Rejected"
                            ? "bg-red-500/20 text-red-300"
                            : "bg-amber-500/20 text-[#FFDF18]"
                      }`}
                    >
                      {w.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )
        ) : state.activityHistory.length === 0 ? (
          <div className="py-5 text-center text-xs text-[#D5C4A4]">
            No coin activity yet. Start mining or watching ads!
          </div>
        ) : (
          <div className="space-y-2 max-h-[320px] overflow-y-auto pr-0.5">
            {state.activityHistory.map((act) => {
              const isPositive = act.amount >= 0;
              return (
                <div
                  key={act.id}
                  className="rounded-xl bg-[#1A120A] border border-[#3E2C14] p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isPositive
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-amber-500/15 text-[#FFDF18]"
                      }`}
                    >
                      {isPositive ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-[#FFF4D9] truncate">
                        {act.category === "ad" ? "Watch Ad 1" : act.title}
                      </div>
                      <div className="text-[10px] text-[#D5C4A4]">
                        {new Date(act.created_at).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`font-black tabular-nums shrink-0 ${
                      isPositive ? "text-emerald-300" : "text-[#FFDF18]"
                    }`}
                  >
                    {isPositive
                      ? `+${formatPoints(act.amount)}`
                      : formatPoints(act.amount)}{" "}
                    {APP_CONFIG.pointLabel}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Confirm Withdrawal Modal */}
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
                <span className="font-extrabold text-[#FFDF18]">
                  BNB Smart Chain (BEP20)
                </span>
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
// MAIN USER MINI APP SHELL
// ============================================================================
export const UserMiniApp: React.FC = () => {
  const [state, setState] = useState<UserMiningState>(() =>
    createInitialUserState(DEFAULT_APP_SETTINGS),
  );
  const stateRef = useRef<UserMiningState>(state);
  stateRef.current = state;

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);

  const [requiredChannels, setRequiredChannels] = useState<
    RequiredChannelItem[]
  >([]);
  const [activeTab, setActiveTab] = useState<TabId>("home");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [displayedBalance, setDisplayedBalance] = useState<number>(
    state.balance,
  );
  const displayedBalanceRef = useRef<number>(state.balance);
  displayedBalanceRef.current = displayedBalance;

  const [balancePulse, setBalancePulse] = useState(false);
  const [rewardBurst, setRewardBurst] = useState<{
    id: number;
    amount: number;
  } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [liveTasks, setLiveTasks] = useState<SupabaseTaskItem[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardUserRow[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [showSplashOverlay, setShowSplashOverlay] = useState(true);

  const showToast = useCallback((msg: string) => setToastMessage(msg), []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const [problem, setProblem] = useState("");
  const [ready, setReady] = useState(false);
  const serial = useRef(0);
  const busy = useRef(false);
  const call = useCallback(
    async (op: string, key = "") => {
      const seq = ++serial.current;
      try {
        const d = await api({ op, key });
        if (d.allJoined === false) {
          setRequiredChannels(d.channels);
          setReady(false);
          return null;
        }
        if (seq !== serial.current) return null;
        const u = d.user;
        if (d.settings) setSettings(d.settings);
        const end = u.mining_end ? Date.parse(u.mining_end) : null;
        setState((prev) => ({
          ...prev,
          userName: u.username,
          photoUrl: u.photo_url || "",
          balance: u.balance,
          referralCode: u.telegram_id,
          invitesCount: count(u.referrals),
          referralEarnings: count(u.referral_total),
          todayEarnings: u.today_earnings || 0,
          todayAds: count(u.today_ads),
          lifetimeAds: count(u.lifetime_ads),
          todayDirectLinkVisits: count(u.today_direct_link_visits),
          lifetimeDirectLinkVisits: count(u.lifetime_direct_link_visits),
          taskRewardsTotal: count(u.task_rewards_total),
          miningEndTime: end,
          pausedSeconds: u.paused_seconds,
          miningReadyToClaim: !!end && end <= Date.now(),
          totalMiningSessionsClaimed: u.sessions,
          savedBep20Address: u.bep20_address || "",
          claimedTaskIds: u.completed,
          activityHistory: d.history ?? prev.activityHistory,
          withdrawalHistory: d.withdrawals ?? prev.withdrawalHistory,
        }));
        setRequiredChannels([]);
        setReady(true);
        setProblem("");
        return d;
      } catch (e: any) {
        if (e.code === 403 || e.code === 401 || op === "open")
          setProblem(e.message);
        else showToast(e.message);
        return null;
      }
    },
    [showToast],
  );
  const refreshLiveTasks = useCallback(async () => {
    setTasksLoading(true);
    const items = await fetchActiveTasksFromSupabase();
    setLiveTasks(items);
    setTasksLoading(false);
  }, []);

  const refreshLeaderboard = useCallback(async () => {
    setLeaderboardLoading(true);
    try {
      const d = await api({ op: "top" });
      setLeaderboard(d.rows || []);
    } catch (e: any) {
      showToast(e.message);
    } finally {
      setLeaderboardLoading(false);
    }
  }, [showToast]);
  const refreshWalletRecords = useCallback(async () => {
    if (!busy.current) await call("state");
  }, [call]);
  useEffect(() => {
    let stop = false;
    const boot = async () => {
      for (let i = 0; i < 50 && !stop && !(window as any).Telegram?.WebApp; i++)
        await new Promise((r) => setTimeout(r, 100));
      if (stop) return;
      const tg = (window as any).Telegram?.WebApp;
      tg?.ready?.();
      tg?.expand?.();
      void call("open");
      void refreshLiveTasks();
    };
    void boot();
    return () => {
      stop = true;
    };
  }, [call, refreshLiveTasks]);
  useEffect(() => {
    if (!ready || problem) return;
    const i = setInterval(() => {
      if (!document.hidden && !busy.current) void call("state");
    }, 30000);
    return () => clearInterval(i);
  }, [ready, problem, call]);
  const channelsGatePending = requiredChannels.length > 0;
  useEffect(() => {
    const i = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (
        stateRef.current.miningEndTime &&
        stateRef.current.miningEndTime <= now &&
        !stateRef.current.miningReadyToClaim
      )
        setState((p) => ({ ...p, miningReadyToClaim: true }));
    }, 1000);
    return () => clearInterval(i);
  }, []);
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
      if (p < 1) raf = window.requestAnimationFrame(animateBalance);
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

  const perform = async (op: string, key = op, prepare = false) => {
    if (busy.current) return false;
    busy.current = true;
    try {
      if (prepare && !(await call("ticket", key))) return false;
      const d = await call(op, key);
      if (!d) return false;
      if (d.change > 0) {
        triggerRewardChoreography(d.change);
        showToast("+" + formatPoints(d.change) + " PEPE credited!");
      }
      if (op === "wallet") showToast("Wallet saved");
      if (op === "withdraw") showToast("Withdrawal submitted");
      if (op === "pause")
        showToast(
          d.user.paused_seconds != null
            ? "Mining stopped. Progress saved."
            : "Session finished. Claim your reward.",
        );
      return true;
    } finally {
      busy.current = false;
    }
  };
  const popup = useRef<{ id: string; until: number } | null>(null);
  const preparing = useRef<Promise<any> | null>(null);
  const preparePopup = useCallback(() => {
    if (preparing.current) return preparing.current;
    preparing.current = api({ op: "ad_issue", key: "direct_link" })
      .then((d) => {
        if (d.id) popup.current = { id: d.id, until: Date.now() + 240000 };
        return d;
      })
      .finally(() => {
        preparing.current = null;
      });
    return preparing.current;
  }, []);
  useEffect(() => {
    if (
      !ready ||
      problem ||
      activeTab !== "home" ||
      state.todayDirectLinkVisits >= settings.daily_direct_link_cap
    )
      return;
    const warm = () => {
      if (
        !document.hidden &&
        !busy.current &&
        (!popup.current || popup.current.until < Date.now())
      )
        void preparePopup().catch(() => {});
    };
    warm();
    const timer = setInterval(warm, 60000);
    return () => clearInterval(timer);
  }, [
    ready,
    problem,
    activeTab,
    state.todayDirectLinkVisits,
    settings.daily_direct_link_cap,
    preparePopup,
  ]);
  const runAd = async (key: string) => {
    if (busy.current) {
      showToast("Please wait for the current action.");
      return;
    }
    busy.current = true;
    try {
      const isPop = key === "direct_link";
      const cached =
        isPop && popup.current && popup.current.until > Date.now()
          ? popup.current
          : null;
      const ticket =
        cached ||
        (isPop ? await preparePopup() : await api({ op: "ad_issue", key }));
      if (isPop && !cached && ticket.id) {
        showToast("Ready. Tap Watch Ad 2 again to open.");
        return;
      }
      if (cached) popup.current = null;
      if (ticket.allJoined === false) {
        setRequiredChannels(ticket.channels);
        setReady(false);
        return;
      }
      if (!ticket.id) {
        showToast(
          ticket.status === "busy"
            ? "Please wait a few seconds."
            : "Action unavailable. Check progress or daily limits.",
        );
        return;
      }
      const ad = await Promise.race([
        showRewardAd(
          ticket.id,
          key,
          key === "direct_link" ? "pop" : "interstitial",
        ),
        new Promise<{ shown: boolean }>((r) =>
          setTimeout(() => r({ shown: false }), 120000),
        ),
      ]);
      for (let i = 0; i < (ad.shown ? 9 : 2); i++) {
        if (i) await new Promise((r) => setTimeout(r, i < 3 ? 900 : 2000));
        const result = await api({ op: "ad_status", key: ticket.id });
        if (result.allJoined === false) {
          setRequiredChannels(result.channels);
          setReady(false);
          return;
        }
        if (result.status === "confirmed") {
          await call("state");
          if (result.amount > 0) triggerRewardChoreography(result.amount);
          showToast(
            key === "start"
              ? "Mining started"
              : "+" + formatPoints(result.amount) + " PEPE credited",
          );
          return;
        }
        if (result.status !== "pending") {
          showToast("Ad not verified. No credit.");
          return;
        }
        if (i === 1 && ad.shown) showToast("Waiting for ad verification…");
      }
      showToast(
        ad.shown
          ? "Still pending. Your balance will refresh after confirmation."
          : "Ad unavailable. No confirmed reward.",
      );
    } catch (e: any) {
      if (e.code === 403 || e.code === 401) setProblem(e.message);
      else showToast(e.message || "Could not verify ad.");
    } finally {
      busy.current = false;
      if (key === "direct_link" && !popup.current)
        window.setTimeout(() => {
          if (!popup.current && !busy.current && !document.hidden)
            void preparePopup().catch(() => {});
        }, 5200);
    }
  };
  const stopMining = () => void perform("pause");
  const claimMiningSession = () => void runAd("mining");
  const startNextMiningSession = () => void runAd("start");
  const saveBep20Address = (address: string) =>
    void perform("wallet", address.trim());
  const submitBep20Withdrawal = (amount: number) =>
    perform("withdraw", String(amount));
  const visitExternalTask = async (t: SupabaseTaskItem) => {
    if (t.task_type === "sponsored_ad") {
      await runAd("task_" + t.id);
      return;
    }
    if (t.url) openExternalUrl(t.url);
    setState((p) => ({ ...p, visitedTaskIds: [...p.visitedTaskIds, t.id] }));
  };
  const claimLiveTaskReward = (t: SupabaseTaskItem) =>
    void perform("task", t.id, true);
  const handleSplashFinish = useCallback(() => setShowSplashOverlay(false), []);
  const handleChannelsVerified = useCallback(() => {
    void call("open");
  }, [call]);
  const contextValue: AppContextValue = {
    state,
    settings,
    activeTab,
    setActiveTab,
    nowMs,
    displayedBalance,
    balancePulse,
    rewardBurst,
    toastMessage,
    showToast,
    openAd1Modal: () => void runAd("ad"),
    openAd2Modal: () => void runAd("direct_link"),
    claimMiningSession,
    stopMining,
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
    submitBep20Withdrawal,
    refreshWalletRecords,
  };

  const navItems: Array<{
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "home", label: "Home", icon: Home },
    { id: "tasks", label: "Tasks", icon: CheckSquare },
    { id: "invite", label: "Invite", icon: Users },
    { id: "top", label: "Top", icon: Trophy },
    { id: "wallet", label: "Wallet", icon: Wallet },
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
        .btn-gold-3d:active:not(:disabled) {
          transform: translateY(2px);
          box-shadow: 0 1px 0 #8A5200, inset 0 1px 0 rgba(255, 255, 255, 0.5);
        }
        @keyframes frogBreathe {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-3px); }
        }
        .frog-breathe { animation: frogBreathe 3.4s ease-in-out infinite; }
        @keyframes frogEyelidShut {
          0%, 42%, 48%, 84%, 90%, 93%, 98%, 100% { transform: scaleY(0); }
          45%, 87%, 95.5% { transform: scaleY(1); }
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
        .coin-shine { animation: coinShineSweep 4.5s ease-in-out infinite; }
        @keyframes miningOrbit {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .mining-orbit { animation: miningOrbit 6s linear infinite; }
        @keyframes screenEnter {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .screen-enter { animation: screenEnter 220ms ease-out; }
        @keyframes modalFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .modal-fade-in { animation: modalFadeIn 180ms ease-out; }
        @keyframes particleFly {
          0% { opacity: 1; transform: translate(0, 0) scale(1); }
          100% { opacity: 0; transform: translate(24px, -110px) scale(0.65); }
        }
        .gold-particle { animation: particleFly 880ms cubic-bezier(0.22, 1, 0.36, 1) forwards; }
      `}</style>

      {showSplashOverlay ? (
        <SplashLaunchScreen onFinish={handleSplashFinish} />
      ) : problem || (!ready && !channelsGatePending) ? (
        <div className="min-h-screen grid place-items-center px-8 text-center text-[#FFDF18] bg-[#120D07]">
          <div>
            {problem || "Connecting…"}
            {problem && (
              <button
                className="block mx-auto mt-4 underline"
                onClick={() => location.reload()}
              >
                Retry
              </button>
            )}
            <a
              className="block mt-4"
              href="https://t.me/Pepetokenmining_bot/Pepemining"
            >
              Open in Telegram ↗
            </a>
          </div>
        </div>
      ) : channelsGatePending ? (
        <ChannelJoinGate
          channels={requiredChannels}
          onVerifiedAll={handleChannelsVerified}
        />
      ) : (
        <div className="min-h-[100dvh] w-full bg-[#120D07] text-[#FFF4D9] flex justify-center">
          <div className="w-full max-w-[430px] min-h-[100dvh] flex flex-col px-4 pt-3 pb-28 relative">
            {/* Clean Player Header with Real Telegram Profile Photo */}
            <header className="flex items-center justify-between gap-2 py-2">
              <div className="flex items-center gap-2.5 text-left min-h-[44px]">
                <div className="w-10 h-10 rounded-full bg-[#281C10] border-2 border-[#FFDF18]/75 flex items-center justify-center shrink-0 overflow-hidden">
                  <UserAvatar
                    photoUrl={state.photoUrl}
                    name={state.userName}
                    size={38}
                  />
                </div>
                <div>
                  <div className="text-sm font-black text-[#FFF4D9] leading-tight">
                    {state.userName}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="px-1.5 py-0.2 rounded bg-[#FFDF18] text-[#1A1208] text-[10px] font-black">
                      Lv {state.userLevel}
                    </span>
                    <span className="text-[11px] text-[#D5C4A4]">
                      {state.userRankTitle}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center relative">
                <div
                  className={`h-10 px-3.5 rounded-full bg-[#281C10] border flex items-center gap-2 shadow-inner transition-transform duration-200 ${
                    balancePulse
                      ? "scale-110 border-[#FFF59D] shadow-[0_0_16px_rgba(255,223,24,0.55)]"
                      : "border-[#FFDF18]/70"
                  }`}
                >
                  <FrogMinerCoin size={22} />
                  <span className="text-sm font-black text-[#FFDF18] tabular-nums">
                    {formatPoints(displayedBalance)}
                  </span>
                </div>

                {rewardBurst && (
                  <div
                    key={rewardBurst.id}
                    className="pointer-events-none absolute -bottom-6 right-4 flex items-center gap-1"
                  >
                    <span className="gold-particle px-2.5 py-0.5 rounded-full bg-[#FFDF18] text-[#1A1208] text-xs font-black shadow-lg">
                      +{formatPoints(rewardBurst.amount)}{" "}
                      {APP_CONFIG.pointLabel}
                    </span>
                  </div>
                )}
              </div>
            </header>

            {toastMessage && (
              <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#281C10] border border-[#FFDF18] text-xs font-black text-[#FFDF18] shadow-xl whitespace-nowrap">
                {toastMessage}
              </div>
            )}

            <main className="flex-1 pt-2">
              {activeTab === "home" && <HomeScreen />}
              {activeTab === "tasks" && <TasksScreen />}
              {activeTab === "invite" && <InviteScreen />}
              {activeTab === "top" && <TopScreen />}
              {activeTab === "wallet" && <WalletScreen />}
            </main>

            <nav
              aria-label="Primary Navigation"
              className="fixed bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[406px] z-30 rounded-[24px] bg-[#281C10]/95 backdrop-blur-md border border-[#59401D] p-1.5 shadow-2xl"
            >
              <div className="relative grid grid-cols-5 items-center">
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
                        isActive
                          ? "text-[#1A1208]"
                          : "text-[#D5C4A4] hover:text-[#FFF4D9]"
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      <span className="text-[11px] font-black leading-none">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </nav>
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
};
