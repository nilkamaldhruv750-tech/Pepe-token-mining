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
  getTelegramUserProfile,
} from "../config/appConfig";

const { url, anonKey } = APP_CONFIG.supabase;

function baseHeaders(authToken?: string): Record<string, string> {
  return {
    apikey: anonKey,
    ...(authToken ? { Authorization: "Bearer " + authToken } : {}),
    "Content-Type": "application/json",
  };
}

// ============================================================================
// PUBLIC / USER APP QUERIES
// ============================================================================
export async function fetchAppSettings(): Promise<AppSettings> {
  try {
    const res = await fetch(`${url}/rest/v1/app_settings?id=eq.1&select=*`, {
      headers: baseHeaders(),
    });
    if (!res.ok) return DEFAULT_APP_SETTINGS;
    const rows = await res.json();
    if (Array.isArray(rows) && rows[0]) {
      return { ...DEFAULT_APP_SETTINGS, ...rows[0] };
    }
  } catch {
    // Fallback to defaults
  }
  return DEFAULT_APP_SETTINGS;
}

export async function fetchActiveTasksFromSupabase(): Promise<
  SupabaseTaskItem[]
> {
  try {
    const res = await fetch(
      `${url}/rest/v1/tasks?select=*&is_active=eq.true&order=created_at.asc`,
      { headers: baseHeaders() },
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as SupabaseTaskItem[]) : [];
  } catch {
    return [];
  }
}

export async function api(body: Record<string, unknown>, token?: string) {
  const r = await fetch("/api/verify-telegram", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(
      token
        ? body
        : { ...body, initData: (window as any).Telegram?.WebApp?.initData },
    ),
  });
  const d = await r.json();
  if (!r.ok || !d.ok)
    throw Object.assign(new Error(d.message || "Request failed"), {
      code: r.status,
    });
  return d;
}
export interface AdminSession {
  access_token: string;
  email: string;
}

export async function adminSignIn(
  email: string,
  password: string,
): Promise<{ session: AdminSession | null; error?: string }> {
  try {
    const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
      return {
        session: null,
        error:
          data.error_description || data.msg || "Invalid email or password",
      };
    }
    const check = await fetch(url + "/rest/v1/pepe_admins?select=uid", {
      headers: baseHeaders(data.access_token),
    });
    if (!check.ok || !(await check.json()).length)
      return { session: null, error: "Admin UID not approved" };
    return {
      session: {
        access_token: data.access_token,
        email: data.user?.email || email.trim(),
      },
    };
  } catch {
    return { session: null, error: "Network error during login" };
  }
}

export async function adminUpdateSettings(
  token: string,
  settings: AppSettings,
): Promise<boolean> {
  const res = await fetch(`${url}/rest/v1/app_settings?id=eq.1`, {
    method: "PATCH",
    headers: baseHeaders(token),
    body: JSON.stringify(settings),
  });
  return res.ok;
}

export async function adminFetchAllChannels(
  token: string,
): Promise<RequiredChannelItem[]> {
  const res = await fetch(
    `${url}/rest/v1/required_channels?select=*&order=created_at.asc`,
    {
      headers: baseHeaders(token),
    },
  );
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function adminCreateChannel(
  token: string,
  payload: Omit<RequiredChannelItem, "id">,
): Promise<boolean> {
  const res = await fetch(`${url}/rest/v1/required_channels`, {
    method: "POST",
    headers: baseHeaders(token),
    body: JSON.stringify(payload),
  });
  return res.ok;
}

export async function adminToggleChannel(
  token: string,
  id: string,
  is_active: boolean,
): Promise<boolean> {
  const res = await fetch(
    `${url}/rest/v1/required_channels?id=eq.${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: baseHeaders(token),
      body: JSON.stringify({ is_active }),
    },
  );
  return res.ok;
}

export async function adminDeleteChannel(
  token: string,
  id: string,
): Promise<boolean> {
  const res = await fetch(
    `${url}/rest/v1/required_channels?id=eq.${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: baseHeaders(token),
    },
  );
  return res.ok;
}

export async function adminFetchAllTasks(
  token: string,
): Promise<SupabaseTaskItem[]> {
  const res = await fetch(
    `${url}/rest/v1/tasks?select=*&order=created_at.desc`,
    {
      headers: baseHeaders(token),
    },
  );
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function adminCreateTask(
  token: string,
  payload: Omit<SupabaseTaskItem, "id">,
): Promise<boolean> {
  const res = await fetch(`${url}/rest/v1/tasks`, {
    method: "POST",
    headers: baseHeaders(token),
    body: JSON.stringify(payload),
  });
  return res.ok;
}

export async function adminToggleTask(
  token: string,
  id: string,
  is_active: boolean,
): Promise<boolean> {
  const res = await fetch(
    `${url}/rest/v1/tasks?id=eq.${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: baseHeaders(token),
      body: JSON.stringify({ is_active }),
    },
  );
  return res.ok;
}

export async function adminDeleteTask(
  token: string,
  id: string,
): Promise<boolean> {
  const res = await fetch(
    `${url}/rest/v1/tasks?id=eq.${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: baseHeaders(token),
    },
  );
  return res.ok;
}

export async function adminFetchAllWithdrawals(
  token: string,
): Promise<WithdrawalEntry[]> {
  const res = await fetch(
    `${url}/rest/v1/withdrawals?select=*&order=created_at.desc&limit=200`,
    {
      headers: baseHeaders(token),
    },
  );
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function adminFetchAllUsers(
  token: string,
): Promise<LeaderboardUserRow[]> {
  const users: LeaderboardUserRow[] = [];
  let after = "";
  for (;;) {
    const { rows } = await api({ admin: "directory", after }, token);
    if (!Array.isArray(rows))
      throw new Error("Invalid user list. Check the API deployment.");
    if (!rows.length) return users;
    const next = String(rows[rows.length - 1].telegram_id);
    if (!/^[1-9][0-9]{0,15}$/.test(next) || next === after)
      throw new Error("Invalid user list page.");
    users.push(...rows);
    after = next;
  }
}
