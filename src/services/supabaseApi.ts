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
  getTelegramUserProfile
} from '../config/appConfig';

const { url, anonKey } = APP_CONFIG.supabase;

function baseHeaders(authToken?: string): Record<string, string> {
  return {
    apikey: anonKey,
    Authorization: `Bearer ${authToken || anonKey}`,
    'Content-Type': 'application/json'
  };
}

// ============================================================================
// PUBLIC / USER APP QUERIES
// ============================================================================
export async function fetchAppSettings(): Promise<AppSettings> {
  try {
    const res = await fetch(`${url}/rest/v1/app_settings?id=eq.1&select=*`, {
      headers: baseHeaders()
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

export async function fetchRequiredChannels(): Promise<RequiredChannelItem[]> {
  try {
    const res = await fetch(
      `${url}/rest/v1/required_channels?select=*&is_active=eq.true&order=created_at.asc`,
      { headers: baseHeaders() }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as RequiredChannelItem[]) : [];
  } catch {
    return [];
  }
}

export async function syncUserToSupabase(state: UserMiningState): Promise<void> {
  const tgUser = getTelegramUserProfile();
  try {
    await fetch(`${url}/rest/v1/users?on_conflict=telegram_id`, {
      method: 'POST',
      headers: {
        ...baseHeaders(),
        Prefer: 'resolution=merge-duplicates'
      },
      body: JSON.stringify({
        telegram_id: tgUser.id,
        username: state.userName || tgUser.name,
        photo_url: state.photoUrl || tgUser.photoUrl || null,
        balance: state.balance,
        today_earnings: state.todayEarnings,
        today_ads: state.todayAds,
        lifetime_ads: state.lifetimeAds,
        today_direct_link_visits: state.todayDirectLinkVisits,
        lifetime_direct_link_visits: state.lifetimeDirectLinkVisits,
        task_rewards_total: state.taskRewardsTotal,
        bep20_address: state.savedBep20Address || null,
        updated_at: new Date().toISOString()
      })
    });
  } catch {
    // Keep offline fallback smooth
  }
}

export async function fetchActiveTasksFromSupabase(): Promise<SupabaseTaskItem[]> {
  try {
    const res = await fetch(
      `${url}/rest/v1/tasks?select=*&is_active=eq.true&order=created_at.asc`,
      { headers: baseHeaders() }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as SupabaseTaskItem[]) : [];
  } catch {
    return [];
  }
}

export async function fetchLeaderboardFromSupabase(): Promise<LeaderboardUserRow[]> {
  try {
    const res = await fetch(
      `${url}/rest/v1/users?select=telegram_id,username,photo_url,balance&order=balance.desc&limit=50`,
      { headers: baseHeaders() }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as LeaderboardUserRow[]) : [];
  } catch {
    return [];
  }
}

export async function insertWithdrawalToSupabase(entry: WithdrawalEntry): Promise<void> {
  const tgUser = getTelegramUserProfile();
  try {
    await fetch(`${url}/rest/v1/withdrawals`, {
      method: 'POST',
      headers: baseHeaders(),
      body: JSON.stringify({
        id: entry.id,
        telegram_id: tgUser.id,
        user_name: entry.userName || entry.user_name,
        amount: entry.amount,
        bep20_address: entry.bep20Address || entry.bep20_address,
        status: entry.status
      })
    });
  } catch {
    // Local record remains intact
  }
}

export async function fetchUserWithdrawalsFromSupabase(telegramId: string): Promise<WithdrawalEntry[]> {
  try {
    const res = await fetch(
      `${url}/rest/v1/withdrawals?telegram_id=eq.${encodeURIComponent(
        telegramId
      )}&select=*&order=created_at.desc&limit=50`,
      { headers: baseHeaders() }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as WithdrawalEntry[]) : [];
  } catch {
    return [];
  }
}

export async function insertActivityToSupabase(entry: ActivityEntry): Promise<void> {
  const tgUser = getTelegramUserProfile();
  try {
    await fetch(`${url}/rest/v1/activity_history`, {
      method: 'POST',
      headers: baseHeaders(),
      body: JSON.stringify({
        id: entry.id,
        telegram_id: tgUser.id,
        title: entry.title,
        category: entry.category,
        amount: entry.amount,
        created_at: entry.created_at
      })
    });
  } catch {
    // Keep local history intact
  }
}

export async function fetchUserActivityFromSupabase(telegramId: string): Promise<ActivityEntry[]> {
  try {
    const res = await fetch(
      `${url}/rest/v1/activity_history?telegram_id=eq.${encodeURIComponent(
        telegramId
      )}&select=*&order=created_at.desc&limit=50`,
      { headers: baseHeaders() }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as ActivityEntry[]) : [];
  } catch {
    return [];
  }
}

// ============================================================================
// ADMIN AUTHENTICATION & MANAGEMENT APIs (Supabase Auth Email + Password)
// ============================================================================
export interface AdminSession {
  access_token: string;
  email: string;
}

export async function adminSignIn(
  email: string,
  password: string
): Promise<{ session: AdminSession | null; error?: string }> {
  try {
    const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email: email.trim(), password })
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
      return { session: null, error: data.error_description || data.msg || 'Invalid email or password' };
    }
    return {
      session: {
        access_token: data.access_token,
        email: data.user?.email || email.trim()
      }
    };
  } catch {
    return { session: null, error: 'Network error during login' };
  }
}

export async function adminUpdateSettings(
  token: string,
  settings: AppSettings
): Promise<boolean> {
  const res = await fetch(`${url}/rest/v1/app_settings?id=eq.1`, {
    method: 'PATCH',
    headers: baseHeaders(token),
    body: JSON.stringify(settings)
  });
  return res.ok;
}

export async function adminFetchAllChannels(token: string): Promise<RequiredChannelItem[]> {
  const res = await fetch(`${url}/rest/v1/required_channels?select=*&order=created_at.asc`, {
    headers: baseHeaders(token)
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function adminCreateChannel(
  token: string,
  payload: Omit<RequiredChannelItem, 'id'>
): Promise<boolean> {
  const res = await fetch(`${url}/rest/v1/required_channels`, {
    method: 'POST',
    headers: baseHeaders(token),
    body: JSON.stringify(payload)
  });
  return res.ok;
}

export async function adminToggleChannel(
  token: string,
  id: string,
  is_active: boolean
): Promise<boolean> {
  const res = await fetch(`${url}/rest/v1/required_channels?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: baseHeaders(token),
    body: JSON.stringify({ is_active })
  });
  return res.ok;
}

export async function adminDeleteChannel(token: string, id: string): Promise<boolean> {
  const res = await fetch(`${url}/rest/v1/required_channels?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: baseHeaders(token)
  });
  return res.ok;
}

export async function adminFetchAllTasks(token: string): Promise<SupabaseTaskItem[]> {
  const res = await fetch(`${url}/rest/v1/tasks?select=*&order=created_at.desc`, {
    headers: baseHeaders(token)
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function adminCreateTask(
  token: string,
  payload: Omit<SupabaseTaskItem, 'id'>
): Promise<boolean> {
  const res = await fetch(`${url}/rest/v1/tasks`, {
    method: 'POST',
    headers: baseHeaders(token),
    body: JSON.stringify(payload)
  });
  return res.ok;
}

export async function adminToggleTask(
  token: string,
  id: string,
  is_active: boolean
): Promise<boolean> {
  const res = await fetch(`${url}/rest/v1/tasks?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: baseHeaders(token),
    body: JSON.stringify({ is_active })
  });
  return res.ok;
}

export async function adminDeleteTask(token: string, id: string): Promise<boolean> {
  const res = await fetch(`${url}/rest/v1/tasks?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: baseHeaders(token)
  });
  return res.ok;
}

export async function adminFetchAllWithdrawals(token: string): Promise<WithdrawalEntry[]> {
  const res = await fetch(`${url}/rest/v1/withdrawals?select=*&order=created_at.desc&limit=200`, {
    headers: baseHeaders(token)
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function adminUpdateWithdrawalStatus(
  token: string,
  id: string,
  status: 'Paid' | 'Rejected',
  tx_hash?: string
): Promise<boolean> {
  const res = await fetch(`${url}/rest/v1/withdrawals?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: baseHeaders(token),
    body: JSON.stringify({ status, tx_hash: tx_hash || null })
  });
  return res.ok;
}

export async function adminFetchAllUsers(token: string): Promise<LeaderboardUserRow[]> {
  const res = await fetch(`${url}/rest/v1/users?select=*&order=balance.desc&limit=200`, {
    headers: baseHeaders(token)
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}
