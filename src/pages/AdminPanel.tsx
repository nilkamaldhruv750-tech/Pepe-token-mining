import React, { useCallback, useEffect, useState } from "react";
import {
  Lock,
  LogOut,
  Settings,
  CheckSquare,
  Send,
  Wallet,
  Users,
  Trash2,
  Plus,
  Copy,
  Check,
  RefreshCw,
} from "lucide-react";
import {
  APP_CONFIG,
  AppSettings,
  DEFAULT_APP_SETTINGS,
  RequiredChannelItem,
  SupabaseTaskItem,
  WithdrawalEntry,
  LeaderboardUserRow,
  formatPoints,
} from "../config/appConfig";
import {
  AdminSession,
  adminSignIn,
  fetchAppSettings,
  adminUpdateSettings,
  adminFetchAllChannels,
  adminCreateChannel,
  adminToggleChannel,
  adminDeleteChannel,
  adminFetchAllTasks,
  adminCreateTask,
  adminToggleTask,
  adminDeleteTask,
  adminFetchAllWithdrawals,
  api,
  adminFetchAllUsers,
} from "../services/supabaseApi";
import { FrogMinerCoin, UserAvatar } from "../components/FrogMinerCoin";

const ADMIN_SESSION_KEY = "pepe_admin_auth_session";

function AdminPhoto({
  user,
  token,
}: {
  user: LeaderboardUserRow;
  token: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState(user.photo_url || "");
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    setUrl(user.photo_url || "");
    setFallback(false);
  }, [user.photo_url]);
  useEffect(() => {
    if (url || fallback || !ref.current) return;
    let disposed = false;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      void api({ admin: "avatar", id: user.telegram_id }, token)
        .then((d) => {
          if (!disposed) {
            setFallback(true);
            setUrl(d.photo || "");
          }
        })
        .catch(() => {
          if (!disposed) setFallback(true);
        });
    });
    observer.observe(ref.current);
    return () => {
      disposed = true;
      observer.disconnect();
    };
  }, [token, user.telegram_id, url, fallback]);
  return (
    <div className="shrink-0" ref={ref}>
      {url ? (
        <img
          loading="lazy"
          referrerPolicy="no-referrer"
          alt={user.username}
          className="w-10 h-10 rounded-full object-cover"
          src={url}
          onError={() => setUrl("")}
        />
      ) : (
        <UserAvatar name={user.username} size={40} />
      )}
    </div>
  );
}
const amountOf = (u: LeaderboardUserRow) =>
  BigInt(u.balance_exact ?? String(u.balance || 0));
export const AdminPanel: React.FC = () => {
  const [session, setSession] = useState<AdminSession | null>(() => {
    try {
      const raw = window.sessionStorage.getItem(ADMIN_SESSION_KEY);
      return raw ? (JSON.parse(raw) as AdminSession) : null;
    } catch {
      return null;
    }
  });

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState<
    "settings" | "channels" | "tasks" | "withdrawals" | "users" | "broadcast"
  >("settings");
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Data States
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [channels, setChannels] = useState<RequiredChannelItem[]>([]);
  const [tasks, setTasks] = useState<SupabaseTaskItem[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalEntry[]>([]);
  const [users, setUsers] = useState<LeaderboardUserRow[]>([]);
  const [userSearch, setUserSearch] = useState("");

  // Forms
  const [newChannel, setNewChannel] = useState({
    title: "",
    chat_id: "",
    url: "",
  });
  const [newTask, setNewTask] = useState({
    title: "",
    reward: "250",
    task_type: "social_follow",
    url: "",
    target_count: "10",
  });
  const [buttonLabel, labelButton] = useState("🐸 Open PEPE Mining");
  const [checkMsg, setCheckMsg] = useState("");
  const [callback, setCallback] = useState("");
  const [message, body] = useState("");
  const [photo, image] = useState("");
  const [progress, report] = useState("");
  const [sending, working] = useState(false);
  const [txHashes, setTxHashes] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const [directoryError, setDirectoryError] = useState("");
  const [ready, setReady] = useState(false);
  const sequence = React.useRef(0);
  const refreshUsers = useCallback(async (token: string) => {
    const request = ++sequence.current;
    try {
      const rows = await adminFetchAllUsers(token);
      if (request === sequence.current) {
        setUsers(rows);
        setDirectoryError("");
        setReady(true);
      }
      return rows;
    } catch (e: any) {
      if (request === sequence.current) {
        setDirectoryError(e.message || "Cannot load users");
        setReady(false);
        setUsers([]);
      }
      return null;
    }
  }, []);
  useEffect(() => {
    if (!session?.access_token) return;
    const reload = () => {
      if (!document.hidden) void refreshUsers(session.access_token);
    };
    if (["users", "broadcast"].includes(activeTab)) reload();
    window.addEventListener("focus", reload);
    const timer = setInterval(reload, 30000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", reload);
    };
  }, [activeTab, session, refreshUsers]);
  const loadAllAdminData = useCallback(
    async (token: string) => {
      setLoading(true);
      const [s, chs, tsk, wd] = await Promise.all([
        fetchAppSettings(),
        adminFetchAllChannels(token),
        adminFetchAllTasks(token),
        adminFetchAllWithdrawals(token),
        refreshUsers(token),
      ]);
      setSettings(s);
      setChannels(chs);
      setTasks(tsk);
      setWithdrawals(wd);
      setLoading(false);
    },
    [refreshUsers],
  );

  useEffect(() => {
    if (session?.access_token) {
      void loadAllAdminData(session.access_token);
    }
  }, [session, loadAllAdminData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError("");
    const res = await adminSignIn(email, password);
    setLoggingIn(false);
    if (!res.session) {
      setLoginError(res.error || "Login failed");
      return;
    }
    window.sessionStorage.setItem(
      ADMIN_SESSION_KEY,
      JSON.stringify(res.session),
    );
    setSession(res.session);
  };

  const handleLogout = () => {
    window.sessionStorage.removeItem(ADMIN_SESSION_KEY);
    setSession(null);
  };

  if (!session) {
    return (
      <div className="min-h-[100dvh] w-full bg-[#120D07] text-[#FFF4D9] flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-[390px] rounded-[26px] bg-[#281C10] border border-[#59401D] p-6 space-y-4 shadow-2xl"
        >
          <div className="flex flex-col items-center text-center">
            <FrogMinerCoin size={78} animated />
            <h1 className="mt-3 text-xl font-black text-[#FFDF18]">
              {APP_CONFIG.appName} Admin
            </h1>
            <p className="text-xs text-[#D5C4A4] mt-1">
              Sign in with your Gmail & Password
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-xs font-bold text-[#D5C4A4] block mb-1">
                Admin Gmail
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@gmail.com"
                className="w-full min-h-[46px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-sm text-[#FFF4D9] focus:outline-none focus:border-[#FFDF18]"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-[#D5C4A4] block mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full min-h-[46px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-sm text-[#FFF4D9] focus:outline-none focus:border-[#FFDF18]"
              />
            </div>
          </div>

          {loginError && (
            <div className="rounded-xl bg-red-950/60 border border-red-500/40 p-2.5 text-xs text-red-200">
              {loginError}
            </div>
          )}

          <button
            type="submit"
            disabled={loggingIn}
            className="w-full min-h-[48px] rounded-2xl bg-[#FFDF18] text-[#1A1208] font-black text-sm flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Lock className="w-4 h-4" />
            {loggingIn ? "Signing In..." : "Login to Admin Panel"}
          </button>
        </form>
      </div>
    );
  }

  const totalBalance = users.reduce((sum, u) => sum + amountOf(u), 0n);
  const pendingWithdrawalsCount = withdrawals.filter(
    (w) => w.status === "Pending",
  ).length;

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await adminUpdateSettings(session.access_token, settings);
    showToast(
      ok ? "Settings updated live!" : "Session expired — please re-login",
    );
  };

  const handleAddChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannel.title || !newChannel.chat_id || !newChannel.url) return;
    let checked;
    try {
      checked = await api(
        { admin: "channelTest", chat: newChannel.chat_id, url: newChannel.url },
        session.access_token,
      );
    } catch (e: any) {
      setCheckMsg(e.message);
      return;
    }
    const ok = await adminCreateChannel(session.access_token, {
      title: newChannel.title.trim(),
      chat_id: checked.chatId,
      url: newChannel.url.trim(),
      is_active: true,
    });
    if (ok) {
      setNewChannel({ title: "", chat_id: "", url: "" });
      setCheckMsg(checked.message);
      showToast("Required channel added!");
      void loadAllAdminData(session.access_token);
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.title) return;
    const isMilestone =
      newTask.task_type === "ads_milestone" ||
      newTask.task_type === "mining_milestone";
    const ok = await adminCreateTask(session.access_token, {
      title: newTask.title.trim(),
      reward: Number(newTask.reward) || 100,
      task_type: newTask.task_type,
      url: isMilestone ? null : newTask.url.trim() || null,
      target_count: isMilestone ? Number(newTask.target_count) || 10 : null,
      is_active: true,
    });
    if (ok) {
      setNewTask({
        title: "",
        reward: "250",
        task_type: "social_follow",
        url: "",
        target_count: "10",
      });
      showToast("Task published to Mini App!");
      void loadAllAdminData(session.access_token);
    }
  };

  const handleWithdrawalAction = async (
    id: string,
    status: "Paid" | "Rejected",
  ) => {
    if (
      status === "Paid" &&
      !/^0x[0-9a-f]{64}$/i.test(txHashes[id]?.trim() || "")
    ) {
      showToast("Enter the payment transaction hash first");
      return;
    }
    if (
      !confirm(
        status === "Paid"
          ? "Confirm the transfer has succeeded before notifying this user."
          : "Reject and return the balance?",
      )
    )
      return;
    await manage({ admin: "settle", id, status, hash: txHashes[id]?.trim() });
  };
  async function manage(payload: object) {
    if (sending || !session) return;
    working(true);
    try {
      const result = await api({ ...payload }, session.access_token);
      showToast(result.message);
      report(result.message);
      if (
        !["connect", "checkBot", "testWelcome", "checkReferral"].includes(
          (payload as any).admin,
        )
      )
        await loadAllAdminData(session.access_token);
    } catch (e: any) {
      report(e.message);
      showToast(e.message);
    } finally {
      working(false);
    }
  }
  async function send() {
    if (!session || sending || !message.trim()) return;
    if (photo.trim() && !/^https:\/\//i.test(photo.trim())) {
      report("Provide an HTTPS photo URL.");
      return;
    }
    if (!buttonLabel.trim()) {
      report("Choose button text.");
      return;
    }
    working(true);
    report("Checking recipients…");
    let sent = 0,
      photos = 0,
      failed = 0,
      skipped = 0;
    try {
      const rows = await refreshUsers(session.access_token);
      if (!rows) {
        report("Could not load recipients. See the error above.");
        return;
      }
      const ids = rows.filter(eligible).map((u) => u.telegram_id);
      if (!ids.length) {
        report(
          rows.length
            ? "No eligible recipients. Check blocked accounts and /start status."
            : "No saved users yet. Send /start to the bot and refresh.",
        );
        return;
      }
      if (
        !confirm(
          "Send this message to all " +
            ids.length +
            " eligible Telegram user(s)?",
        )
      ) {
        report("Cancelled");
        return;
      }
      for (let i = 0; i < ids.length; i += 10) {
        if (i) await new Promise((r) => setTimeout(r, 1100));
        const d = await api(
          {
            admin: "send",
            text: message.trim(),
            photo: photo.trim(),
            label: buttonLabel.trim(),
            ids: ids.slice(i, i + 10),
          },
          session.access_token,
        );
        sent += d.sent;
        photos += d.photos;
        failed += d.failed || 0;
        skipped += d.skipped || 0;
        report(
          "Sent " +
            sent +
            " / " +
            ids.length +
            " • Failed " +
            failed +
            " • Skipped " +
            skipped +
            " • With photo " +
            photos +
            " • Processed " +
            Math.min(ids.length, i + 10),
        );
      }
    } catch (e: any) {
      report("Stopped after " + sent + " sent. " + e.message);
    } finally {
      working(false);
    }
  }

  const eligible = (u: LeaderboardUserRow) =>
    !u.blocked && u.subscribed === true;
  const normalize = (str: string) =>
    str.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
  const term = normalize(userSearch).replace(/^@/, "");
  const filteredUsers = users.filter(
    (u) =>
      normalize(u.username || "").includes(term) ||
      normalize(u.tg_handle || "").includes(term) ||
      String(u.telegram_id).includes(term),
  );
  return (
    <div className="min-h-[100dvh] w-full bg-[#120D07] text-[#FFF4D9] p-4 pb-16">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Header */}
        <header className="rounded-2xl bg-[#281C10] border border-[#59401D] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <FrogMinerCoin size={42} />
            <div>
              <h1 className="text-lg font-black text-[#FFDF18]">
                {APP_CONFIG.appName} Admin
              </h1>
              <p className="text-xs text-[#D5C4A4]">{session.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAllAdminData(session.access_token)}
              className="px-3 py-2 rounded-xl bg-[#1A120A] border border-[#59401D] text-xs font-bold flex items-center gap-1.5"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-2 rounded-xl bg-red-950/50 border border-red-500/40 text-xs font-bold text-red-200 flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </header>

        {toast && (
          <div className="fixed top-4 right-4 z-50 px-4 py-2.5 rounded-xl bg-[#FFDF18] text-[#1A1208] text-xs font-black shadow-xl">
            {toast}
          </div>
        )}

        {directoryError && (
          <div role="alert" className="text-red-300 p-3 text-sm">
            Users unavailable • {directoryError} • Refresh after fixing the
            error.
          </div>
        )}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-[#281C10] border border-[#59401D] p-3.5">
            <div className="text-[11px] text-[#D5C4A4]">Total Users</div>
            <div className="text-xl font-black text-[#FFF4D9] mt-0.5">
              {ready ? users.length : "—"}
            </div>
          </div>
          <div className="rounded-2xl bg-[#281C10] border border-[#59401D] p-3.5">
            <div className="text-[11px] text-[#D5C4A4]">
              Total {APP_CONFIG.pointLabel}
            </div>
            <div className="text-xl break-all font-black text-[#FFDF18] mt-0.5">
              {ready ? totalBalance.toLocaleString("en-US") : "—"}
            </div>
            <p className="text-[11px] text-[#D5C4A4] break-words">
              Current balances · Earned all time{" "}
              {ready
                ? users
                    .reduce((v, u) => v + BigInt(u.earned_exact || 0), 0n)
                    .toLocaleString("en-US")
                : "—"}
            </p>
          </div>
          <div className="rounded-2xl bg-[#281C10] border border-[#59401D] p-3.5">
            <div className="text-[11px] text-[#D5C4A4]">Pending Payouts</div>
            <div className="text-xl font-black text-amber-300 mt-0.5">
              {pendingWithdrawalsCount}
            </div>
          </div>
          <div className="rounded-2xl bg-[#281C10] border border-[#59401D] p-3.5">
            <div className="text-[11px] text-[#D5C4A4]">Active Channels</div>
            <div className="text-xl font-black text-emerald-300 mt-0.5">
              {channels.filter((c) => c.is_active).length}
            </div>
          </div>
        </section>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: "settings", label: "App & Ads Settings", icon: Settings },
            { id: "channels", label: "Join Channels", icon: Send },
            { id: "tasks", label: "Tasks", icon: CheckSquare },
            { id: "withdrawals", label: "Withdrawals", icon: Wallet },
            { id: "users", label: "Users", icon: Users },
            { id: "broadcast", label: "Broadcast", icon: Send },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === "users") setUserSearch("");
                  setActiveTab(tab.id as typeof activeTab);
                }}
                className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 border ${
                  active
                    ? "bg-[#FFDF18] text-[#1A1208] border-[#FFDF18]"
                    : "bg-[#281C10] text-[#D5C4A4] border-[#59401D]"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: SETTINGS (Mining, Ad 1, Ad 2 Direct Link, Minimum Payout) */}
        {activeTab === "settings" && (
          <form
            onSubmit={handleSaveSettings}
            className="rounded-2xl bg-[#281C10] border border-[#59401D] p-5 space-y-4"
          >
            <h2 className="text-base font-black text-[#FFF4D9]">
              Referral & Telegram welcome
            </h2>
            <label className="block text-sm">
              PEPE per verified referral
              <input
                required
                min="0"
                type="number"
                className="mt-2 block p-3 w-full bg-black/40 rounded-xl"
                value={settings.referral_reward}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    referral_reward: Number(e.target.value),
                  })
                }
              />
            </label>
            <textarea
              required
              maxLength={1000}
              aria-label="Welcome text"
              placeholder="Welcome text for /start"
              className="p-3 w-full bg-black/40 rounded-xl"
              rows={6}
              value={settings.welcome_text}
              onChange={(e) =>
                setSettings({ ...settings, welcome_text: e.target.value })
              }
            />
            <input
              type="url"
              placeholder="Welcome photo HTTPS URL • blank uses PEPE banner"
              className="p-3 w-full bg-black/40 rounded-xl"
              value={settings.welcome_photo}
              onChange={(e) =>
                setSettings({ ...settings, welcome_photo: e.target.value })
              }
            />
            <button
              type="button"
              disabled={sending}
              className="text-[#FFDF18] font-bold"
              onClick={() => {
                if (
                  confirm("Replace the current Telegram webhook for this bot?")
                )
                  void manage({ admin: "connect" });
              }}
            >
              Connect Telegram /start
            </button>
            <section className="rounded-xl border border-[#59401D] bg-[#1A120A] p-4 space-y-3">
              <button
                type="button"
                disabled={sending}
                className="rounded-xl bg-[#FFDF18] text-black font-bold px-4 py-2"
                onClick={() => void manage({ admin: "checkBot" })}
              >
                Check Bot
              </button>
              <button
                type="button"
                disabled={sending}
                className="ml-3 text-[#FFDF18] underline"
                onClick={() => {
                  const id = window.prompt(
                    "Your own numeric Telegram ID. This sends one saved welcome message.",
                  );
                  if (
                    id?.trim() &&
                    confirm(
                      "Send one Telegram welcome message to " + id.trim() + "?",
                    )
                  )
                    void manage({ admin: "testWelcome", id: id.trim() });
                }}
              >
                Test Welcome
              </button>
              <button
                type="button"
                disabled={sending}
                className="block text-[#FFDF18] underline"
                onClick={() => {
                  const id = window.prompt(
                    "Enter the invited friend's Telegram ID from Users",
                  );
                  if (id?.trim())
                    void manage({ admin: "checkReferral", id: id.trim() });
                }}
              >
                Check Referral
              </button>
              <p
                className="text-xs whitespace-pre-wrap break-words"
                role="status"
              >
                {sending ? "Checking…" : progress}
              </p>
            </section>
            <h2 className="font-bold">Mining, Ads & Payout Controls</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <label className="space-y-1">
                <span className="font-bold text-[#D5C4A4]">
                  Mining Reward ({APP_CONFIG.pointLabel})
                </span>
                <input
                  type="number"
                  min="0"
                  value={settings.mining_session_reward}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      mining_session_reward: Number(e.target.value),
                    })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-sm font-bold text-[#FFF4D9]"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-[#D5C4A4]">
                  Mining Duration (Hours)
                </span>
                <input
                  type="number"
                  min="1"
                  required
                  value={settings.mining_session_hours}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      mining_session_hours: Number(e.target.value),
                    })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-sm font-bold text-[#FFF4D9]"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-[#D5C4A4]">
                  Watch Ad 1 Reward
                </span>
                <input
                  type="number"
                  min="0"
                  value={settings.ad_reward_amount}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      ad_reward_amount: Number(e.target.value),
                    })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-sm font-bold text-[#FFF4D9]"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-[#D5C4A4]">
                  Watch Ad 1 Daily Limit
                </span>
                <input
                  type="number"
                  min="0"
                  value={settings.daily_ad_cap}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      daily_ad_cap: Number(e.target.value),
                    })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-sm font-bold text-[#FFF4D9]"
                />
              </label>

              <div className="sm:col-span-2 rounded-xl p-3 bg-black/20 space-y-2">
                <b>Verified ads • Zone 12468224</b>
                <p>
                  Save this private URL in the Impression postback field. Do not
                  share it.
                </p>
                <button
                  type="button"
                  className="text-yellow-300 underline"
                  onClick={async () => {
                    try {
                      const d = await api(
                        { admin: "postback" },
                        session.access_token,
                      );
                      try {
                        await navigator.clipboard.writeText(d.url);
                        showToast("Postback URL copied");
                      } catch {
                        setCallback(d.url);
                      }
                    } catch (e: any) {
                      showToast(e.message);
                    }
                  }}
                >
                  Copy postback URL
                </button>
                {callback && (
                  <textarea
                    readOnly
                    className="block w-full bg-black p-2"
                    value={callback}
                    onFocus={(e) => e.target.select()}
                    onBlur={() => setCallback("")}
                  />
                )}
              </div>
              <label className="space-y-1">
                <span className="font-bold text-[#D5C4A4]">
                  Watch Ad 2 Reward
                </span>
                <input
                  type="number"
                  min="0"
                  value={settings.direct_link_reward}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      direct_link_reward: Number(e.target.value),
                    })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-sm font-bold text-[#FFF4D9]"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-[#D5C4A4]">
                  Watch Ad 2 Daily Limit
                </span>
                <input
                  type="number"
                  min="0"
                  value={settings.daily_direct_link_cap}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      daily_direct_link_cap: Number(e.target.value),
                    })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-sm font-bold text-[#FFF4D9]"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-[#D5C4A4]">
                  Minimum Payout ({APP_CONFIG.pointLabel})
                </span>
                <input
                  type="number"
                  min="0"
                  value={settings.min_withdrawal_amount}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      min_withdrawal_amount: Number(e.target.value),
                    })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-sm font-bold text-[#FFF4D9]"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-[#D5C4A4]">
                  Required Ads for Payout
                </span>
                <input
                  type="number"
                  min="0"
                  value={settings.required_lifetime_ads_for_withdrawal}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      required_lifetime_ads_for_withdrawal: Number(
                        e.target.value,
                      ),
                    })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-sm font-bold text-[#FFF4D9]"
                />
              </label>
            </div>

            <button
              type="submit"
              className="min-h-[46px] px-6 rounded-xl bg-[#FFDF18] text-[#1A1208] font-black text-sm"
            >
              Save All Settings
            </button>
          </form>
        )}

        {/* TAB 2: REQUIRED CHANNELS (Mandatory Join Gate) */}
        {activeTab === "channels" && (
          <div className="space-y-4">
            <form
              onSubmit={handleAddChannel}
              className="rounded-2xl bg-[#281C10] border border-[#59401D] p-5 space-y-3"
            >
              <h2 className="text-base font-black text-[#FFF4D9]">
                Add Mandatory Telegram Channel (After 5s Splash)
              </h2>
              <p className="text-xs text-[#D5C4A4]">
                Note: Add your Telegram Bot as an <b>Administrator</b> in each
                channel so membership verification works accurately.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <input
                  type="text"
                  required
                  placeholder="Channel Name (e.g. Pepe News)"
                  value={newChannel.title}
                  onChange={(e) =>
                    setNewChannel({ ...newChannel, title: e.target.value })
                  }
                  className="min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-[#FFF4D9]"
                />
                <input
                  type="text"
                  required
                  placeholder="@channel or -100123456"
                  value={newChannel.chat_id}
                  onChange={(e) =>
                    setNewChannel({ ...newChannel, chat_id: e.target.value })
                  }
                  className="min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-[#FFF4D9]"
                />
                <input
                  type="url"
                  required
                  placeholder="https://t.me/channel"
                  value={newChannel.url}
                  onChange={(e) =>
                    setNewChannel({ ...newChannel, url: e.target.value })
                  }
                  className="min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-[#FFF4D9]"
                />
              </div>
              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl bg-[#FFDF18] text-[#1A1208] font-black text-xs flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Add Channel
              </button>
            </form>

            <div className="space-y-2.5">
              <p role="status" className="text-sm text-yellow-200">
                {checkMsg}
              </p>
              {channels.map((ch) => (
                <div
                  key={ch.id}
                  className="rounded-2xl bg-[#281C10] border border-[#59401D] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-black text-[#FFF4D9]">
                      {ch.title}
                    </div>
                    <div className="text-xs text-[#D5C4A4] truncate">
                      {ch.chat_id} · {ch.url}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      className="text-yellow-300 text-sm"
                      onClick={async () => {
                        try {
                          const d = await api(
                            {
                              admin: "channelTest",
                              chat: ch.chat_id,
                              url: ch.url,
                            },
                            session.access_token,
                          );
                          setCheckMsg(d.message);
                          showToast(d.message);
                        } catch (e: any) {
                          setCheckMsg(ch.title + " • " + e.message);
                          showToast(e.message);
                        }
                      }}
                    >
                      Test
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          if (!ch.is_active)
                            await api(
                              {
                                admin: "channelTest",
                                chat: ch.chat_id,
                                url: ch.url,
                              },
                              session.access_token,
                            );
                          const ok = await adminToggleChannel(
                            session.access_token,
                            ch.id,
                            !ch.is_active,
                          );
                          if (!ok)
                            throw Error(
                              "Unable to change this channel. Sign in again.",
                            );
                          setCheckMsg(
                            ch.is_active ? "Channel paused" : "Channel active",
                          );
                          await loadAllAdminData(session.access_token);
                        } catch (e: any) {
                          setCheckMsg(e.message);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black ${
                        ch.is_active
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-[#1A120A] text-[#D5C4A4]"
                      }`}
                    >
                      {ch.is_active ? "Active" : "Paused"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void adminDeleteChannel(
                          session.access_token,
                          ch.id,
                        ).then(
                          () => void loadAllAdminData(session.access_token),
                        )
                      }
                      className="p-2 rounded-lg bg-red-950/50 text-red-300"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: TASKS MANAGER */}
        {activeTab === "tasks" && (
          <div className="space-y-4">
            <form
              onSubmit={handleAddTask}
              className="rounded-2xl bg-[#281C10] border border-[#59401D] p-5 space-y-3"
            >
              <h2 className="text-base font-black text-[#FFF4D9]">
                Add New Task
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input
                  type="text"
                  required
                  placeholder="Task Title (e.g. Follow on X)"
                  value={newTask.title}
                  onChange={(e) =>
                    setNewTask({ ...newTask, title: e.target.value })
                  }
                  className="min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-[#FFF4D9]"
                />
                <select
                  value={newTask.task_type}
                  onChange={(e) =>
                    setNewTask({ ...newTask, task_type: e.target.value })
                  }
                  className="min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-[#FFF4D9]"
                >
                  <option value="social_follow">Social Media Follow</option>
                  <option value="telegram_join">Telegram Join</option>
                  <option value="sponsored_ad">Sponsored Ad</option>
                  <option value="link">Website / Custom Link</option>
                  <option value="ads_milestone">Ads Milestone</option>
                  <option value="mining_milestone">Mining Milestone</option>
                </select>
                <input
                  type="number"
                  min="0"
                  required
                  placeholder="Reward PEPE"
                  value={newTask.reward}
                  onChange={(e) =>
                    setNewTask({ ...newTask, reward: e.target.value })
                  }
                  className="min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-[#FFF4D9]"
                />
                {newTask.task_type === "ads_milestone" ||
                newTask.task_type === "mining_milestone" ? (
                  <input
                    type="number"
                    min="0"
                    placeholder="Target Count (e.g. 10)"
                    value={newTask.target_count}
                    onChange={(e) =>
                      setNewTask({ ...newTask, target_count: e.target.value })
                    }
                    className="min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-[#FFF4D9]"
                  />
                ) : (
                  <input
                    type="url"
                    placeholder="Task URL • ignored for verified ad tasks"
                    value={newTask.url}
                    onChange={(e) =>
                      setNewTask({ ...newTask, url: e.target.value })
                    }
                    className="min-h-[42px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-[#FFF4D9]"
                  />
                )}
              </div>
              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl bg-[#FFDF18] text-[#1A1208] font-black text-xs flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Publish Task
              </button>
            </form>

            <div className="space-y-2.5">
              {tasks.map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl bg-[#281C10] border border-[#59401D] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-black text-[#FFF4D9] truncate">
                      {t.title}
                    </div>
                    <div className="text-xs text-[#FFDF18]">
                      +{formatPoints(t.reward)} {APP_CONFIG.pointLabel} ·{" "}
                      <span className="text-[#D5C4A4]">{t.task_type}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void adminToggleTask(
                          session.access_token,
                          t.id,
                          !t.is_active,
                        ).then(
                          () => void loadAllAdminData(session.access_token),
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-black ${
                        t.is_active
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-[#1A120A] text-[#D5C4A4]"
                      }`}
                    >
                      {t.is_active ? "Active" : "Paused"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void adminDeleteTask(session.access_token, t.id).then(
                          () => void loadAllAdminData(session.access_token),
                        )
                      }
                      className="p-2 rounded-lg bg-red-950/50 text-red-300"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: WITHDRAWALS */}
        {activeTab === "withdrawals" && (
          <div className="space-y-3">
            {withdrawals.length === 0 ? (
              <div className="rounded-2xl bg-[#281C10] border border-[#59401D] p-6 text-center text-xs text-[#D5C4A4]">
                No withdrawal requests yet.
              </div>
            ) : (
              withdrawals.map((w) => {
                const addr = w.bep20_address || w.bep20Address || "";
                return (
                  <div
                    key={w.id}
                    className="rounded-2xl bg-[#281C10] border border-[#59401D] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-black text-[#FFF4D9]">
                          {w.user_name || w.userName} ({w.telegram_id})
                        </div>
                        <div className="text-xs font-black text-[#FFDF18]">
                          {formatPoints(w.amount)} {APP_CONFIG.pointLabel}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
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

                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#1A120A] p-2.5 text-xs font-mono">
                      <span className="truncate">{addr}</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(addr);
                          setCopiedId(w.id);
                          window.setTimeout(() => setCopiedId(null), 1500);
                        }}
                        className="px-2 py-1 rounded bg-[#281C10] text-[#FFDF18] flex items-center gap-1 shrink-0"
                      >
                        {copiedId === w.id ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        Copy
                      </button>
                    </div>

                    {w.status === "Pending" && (
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          placeholder="Required for Paid • TX hash (0x...)"
                          value={txHashes[w.id] || ""}
                          onChange={(e) =>
                            setTxHashes({ ...txHashes, [w.id]: e.target.value })
                          }
                          className="flex-1 min-w-[180px] min-h-[38px] rounded-xl bg-[#1A120A] border border-[#59401D] px-3 text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void handleWithdrawalAction(w.id, "Paid")
                          }
                          className="px-4 min-h-[38px] rounded-xl bg-emerald-500 text-[#092112] text-xs font-black"
                        >
                          Mark Paid
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleWithdrawalAction(w.id, "Rejected")
                          }
                          className="px-4 min-h-[38px] rounded-xl bg-red-600 text-white text-xs font-black"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 5: USERS */}
        {activeTab === "broadcast" && (
          <div className="space-y-3">
            <section
              id="compose"
              className="p-4 space-y-3 rounded-2xl border border-[#59401D] bg-[#281C10]"
            >
              <h2 className="font-bold text-[#FFDF18]">
                Broadcast to Telegram
              </h2>
              <p className="text-xs text-[#D5C4A4]">
                {ready
                  ? users.filter(eligible).length + " eligible recipients. "
                  : ""}
                All subscribed users, regardless of search. Blocked and
                opted-out users are excluded. Use /stop to unsubscribe.
              </p>
              <label htmlFor="broadcast-caption" className="block text-sm">
                Mini App button text
              </label>
              <input
                className="p-3 w-full bg-black/40 rounded-xl"
                id="broadcast-caption"
                placeholder="Button text"
                aria-label="Button text"
                maxLength={64}
                value={buttonLabel}
                onChange={(e) => labelButton(e.target.value)}
              />
              <input
                className="p-3 w-full bg-black/40 rounded-xl"
                placeholder="Optional photo HTTPS URL"
                value={photo}
                onChange={(e) => image(e.target.value)}
              />
              <textarea
                className="p-3 w-full bg-black/40 rounded-xl"
                rows={4}
                maxLength={1000}
                placeholder="Write your message"
                value={message}
                onChange={(e) => body(e.target.value)}
              />
              <div className="text-xs">
                Button • {buttonLabel} → Mini App. Keep this page open until
                finished.
              </div>
              <button
                disabled={sending || !message.trim()}
                className="py-2 px-4 bg-yellow-400 text-black rounded-xl font-bold disabled:opacity-50"
                onClick={send}
              >
                {sending ? "Sending…" : "Send to all active users"}
              </button>
              <div role="status">{progress}</div>
            </section>
          </div>
        )}
        {activeTab === "users" && (
          <div className="space-y-3">
            <input
              type="text"
              placeholder="Search by name or @username"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-[#281C10] border border-[#59401D] px-4 text-sm text-[#FFF4D9]"
            />

            <div className="space-y-2">
              {ready ? (
                <p className="text-xs text-[#D5C4A4]">
                  {!users.length
                    ? "No saved users yet. Send /start to the bot and refresh."
                    : !filteredUsers.length
                      ? "No users match this name."
                      : filteredUsers.length + " of " + users.length + " users"}
                </p>
              ) : (
                !directoryError && "Loading users…"
              )}
              {filteredUsers.map((u) => (
                <div
                  key={u.telegram_id}
                  className="rounded-2xl bg-[#281C10] border border-[#59401D] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <AdminPhoto user={u} token={session.access_token} />
                    <div className="min-w-0">
                      <div className="text-sm font-black text-[#FFF4D9] truncate">
                        {u.username}
                      </div>
                      <div className="text-[11px] text-[#D5C4A4]">
                        {u.tg_handle && (
                          <p className="truncate">@{u.tg_handle}</p>
                        )}
                        <p>
                          {u.is_miner ? "Mini App" : "Bot contact"} •{" "}
                          {u.blocked
                            ? "Blocked"
                            : u.subscribed
                              ? "Subscribed"
                              : "Needs /start"}
                        </p>
                        <p className="break-all">ID {u.telegram_id}</p>
                        <p className="text-[#FFDF18] font-bold break-all">
                          {amountOf(u).toLocaleString("en-US")} PEPE
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-black text-[#FFDF18] flex flex-col gap-2">
                      <button
                        disabled={sending}
                        className="text-red-300 text-xs rounded-lg border border-red-400/50 px-2 py-1"
                        onClick={() => {
                          const code = prompt(
                            "Permanently delete " +
                              u.username +
                              " including balance, withdrawals, ad and referral records? Type " +
                              u.telegram_id +
                              " to confirm.",
                          );
                          if (code === u.telegram_id)
                            void manage({
                              admin: "deleteUser",
                              id: u.telegram_id,
                              confirm: code,
                            });
                        }}
                      >
                        Delete
                      </button>
                      <button
                        disabled={sending}
                        className="text-xs rounded-lg border px-2 py-1"
                        onClick={() => {
                          if (
                            confirm(
                              (u.blocked ? "Unblock " : "Block ") +
                                u.username +
                                "?",
                            )
                          )
                            void manage({
                              admin: "block",
                              id: u.telegram_id,
                              blocked: !u.blocked,
                            });
                        }}
                      >
                        {u.blocked ? "Unblock" : "Block"}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
