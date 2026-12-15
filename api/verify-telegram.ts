import { createHmac, timingSafeEqual } from "node:crypto";
const bot = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
const secret = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const url =
  process.env.SUPABASE_URL?.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "") || "https://wgbokfqhjnrpsmvgesxa.supabase.co";
const domain =
  process.env.VERCEL_PROJECT_PRODUCTION_URL || "pepe-token-mining.vercel.app";
const endpoint = "https://" + domain + "/api/verify-telegram";
const link = "https://t.me/Pepetokenmining_bot/Pepemining";
const hook = createHmac("sha256", bot).update("pepe-webhook-v1").digest("hex");
function equal(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function identity(raw: string) {
  const data = new URLSearchParams(raw);
  const hash = data.get("hash") || "";
  data.delete("hash");
  data.sort();
  const check = Array.from(data, ([k, v]) => k + "=" + v).join("\n");
  const k = createHmac("sha256", "WebAppData").update(bot).digest();
  const age = Date.now() / 1000 - Number(data.get("auth_date"));
  if (
    !bot ||
    !equal(hash, createHmac("sha256", k).update(check).digest("hex")) ||
    !Number.isFinite(age) ||
    age < -60 ||
    age > 86400
  )
    return;
  const user = JSON.parse(data.get("user") || "{}");
  if (!Number.isSafeInteger(user.id) || user.id <= 0) return;
  return {
    id: String(user.id),
    name:
      [user.first_name, user.last_name].filter(Boolean).join(" ") ||
      user.username ||
      "Miner",
    photo: user.photo_url || null,
    ref: data.get("start_param")?.match(/^ref_(\d+)$/)?.[1],
  };
}
class ServiceError extends Error {}
async function db(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
  access = "",
) {
  const headers: Record<string, string> = {
    apikey: secret,
    "Content-Type": "application/json",
  };
  if (access || secret.startsWith("ey"))
    headers.Authorization = "Bearer " + (access || secret);
  const table = path.split("?")[0].split("/").pop() || "database";
  const step = table === "pepe_action" ? "rpc-" + (body as any).op : table;
  if (!/^https:\/\/[a-zA-Z0-9.-]+$/.test(url))
    throw new ServiceError("DB-URL: Check SUPABASE_URL in Vercel.");
  if (/^sb_publishable_/.test(secret))
    throw new ServiceError("DB-KEY: Use the Supabase server secret in Vercel.");
  let r: Response;
  try {
    r = await fetch(url + path, {
      method, headers, redirect:"error",
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(9000),
    });
  } catch {
    throw new ServiceError("DB-NET / "+step+": Check project URL and availability.");
  }
  if (!r.ok) {
    const data=await r.json().catch(()=>null);
    const code=typeof data?.code==="string" && /^(PGRST[0-9]{3}|[A-Z0-9]{5})$/.test(data.code)?data.code:"HTTP";
    let hint="Check the database request.";
    if (r.status===401) hint=access?"Sign in again.":"Check the server key and project URL.";
    else if(code==="42501"||r.status===403) hint="Check database role and grants.";
    else if(["42703","42P01","PGRST202","PGRST204","PGRST205","42883"].includes(code))hint="Check the updated SQL schema and API cache.";
    else if(code==="P0002")hint="Required record missing. Check settings and account.";
    else if(code==="P0001")hint="Action unavailable. Refresh before retrying.";
    throw new ServiceError("DB-"+r.status+" / "+step+" / "+code+". "+hint);
  }
  if(r.status===204)return null;
  return r.json().catch(()=>{throw new ServiceError("DB-RESPONSE / "+step)});
}
const read = (q: string) => db("/rest/v1/" + q);
async function tg(method: string, params: object) {
  try {
  const r = await fetch("https://api.telegram.org/bot" + bot + "/" + method, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(7000),
  });
  const result=await r.json();
  if (!result.ok) console.warn("[PEPE] Telegram", method, result.error_code || r.status);

  if(method==="getChatMember"&&!result.ok)
    throw new ServiceError("TG-MEMBER / "+r.status+": Check bot access and channel ID.");
  return result;
  } catch(e) {
    if(e instanceof ServiceError)throw e;
    throw new ServiceError("TG-NET: Telegram request failed.");
  }
}
async function send(chat_id: string, text: string, photo?: string, launchUrl = link) {
  const base = {
    chat_id,
    reply_markup: {
      inline_keyboard: [[{ text: "🐸 Open PEPE Mining", url: launchUrl }]],
    },
  };
  try {
    if (photo && text.length <= 1024 && /^https:\/\//i.test(photo)) {
      const result = await tg("sendPhoto", { ...base, photo, caption: text });
      if (result.ok) return "photo";
      if (result.error_code !== 400) return "failed";
    }
    return (await tg("sendMessage", { ...base, text })).ok ? "text" : "failed";
  } catch {
    return "failed";
  }
}
async function joined(id: string, chat: string) {
  const match = chat
    .trim()
    .match(/^(?:https?:\/\/t\.me\/|@)?([a-zA-Z0-9_]+)\/?$/);
  const chat_id = /^-?\d+$/.test(chat) ? chat : match ? "@" + match[1] : "";
  if (!chat_id) return false;
  const r = await tg("getChatMember", { chat_id, user_id: id });
  return (
    !!r.ok &&
    (["member", "administrator", "creator"].includes(r.result.status) ||
      (r.result.status === "restricted" && r.result.is_member === true))
  );
}
export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");
  const fail = (message: string, code = 400) =>
    res.status(code).json({ ok: false, message });
  if (req.method !== "POST") return fail("POST required", 405);
  if (!bot || !secret)
    return fail(
      "Set TELEGRAM_BOT_TOKEN and SUPABASE_SERVICE_ROLE_KEY in Vercel.",
      503,
    );
  try {
    const b = req.body || {};
    const rpc = (who: string, op: string, arg: object) =>
      db("/rest/v1/rpc/pepe_action", { who, op, arg });
    const refFlow = (who:string,step:string,payload:object) =>
      db("/rest/v1/rpc/pepe_ref_flow",{who,step,payload});
    const settings = async () => (await read("app_settings?id=eq.1"))[0];
    const welcome = async (id: string, ref?: string) => {
      const s = (await settings()) || {};
      return send(
        id,
        s.welcome_text?.trim() || "🐸 Welcome to PEPE Mining! Tap below to open the Mini App.",
        s.welcome_photo || "https://" + domain + "/welcome.png",
        ref && ref !== id ? link + "?startapp=ref_" + ref : link,
      );
    };
    if (req.headers["x-telegram-bot-api-secret-token"]) {
      if (!equal(req.headers["x-telegram-bot-api-secret-token"], hook))
        return fail("Unauthorized", 403);
      const m = b.message;
      if (
        m?.chat?.type === "private" &&
        /^\/start(?:@\w+)?(?:\s|$)/.test(m.text || "")
      ) {
        const id = String(m.chat.id);
        if (!(await read("users?select=blocked&telegram_id=eq." + id))[0]?.blocked) {
          const ref = m.text.trim().match(/^\/start(?:@\w+)?\s+ref_([1-9]\d{0,15})$/)?.[1];
          if(ref && ref!==id) {
            try { await refFlow(id,"start",{ref}); }
            catch { console.warn("[PEPE] Referral capture failed. Check Referral.sql"); }
          }
          const delivered = await welcome(id, ref);
          console.info("[PEPE] Welcome",delivered);
        }
      }
      return res.json({ ok: true });
    }
    if (b.admin) {
      const token = String(req.headers.authorization || "").replace(
        /^Bearer /,
        "",
      );
      if (!token) return fail("Login required", 401);
      const me = await db("/auth/v1/user", undefined, "GET", token);
      if (!me.id || !(await read("pepe_admins?uid=eq." + me.id)).length)
        return fail("Admin access required", 403);
      if (b.admin==="checkReferral"){
        const target=String(b.id||"").trim();
        if(!/^[1-9]\\d{0,15}$/.test(target))return fail("Enter the friend's numeric Telegram ID.");
        const [u,e,a]=await Promise.all([
          read("users?select=sponsor,created_at,blocked&telegram_id=eq."+target),
          read("pepe_ref_events?invitee=eq."+target),
          read("activity_history?select=telegram_id,amount,created_at&category=eq.referral&id=eq.ref-"+target)
        ]);
        const details=[
          u[0]?"Account created: "+u[0].created_at:"No verified account yet.",
          e[0]?"Invite from: "+e[0].inviter:"No saved start record (older invitations have no start log).",
          a[0]?"Credited: "+a[0].amount+" PEPE to "+a[0].telegram_id:"No referral credit found.",
          "Delivery: "+(e[0]?.delivery==="text"?"Telegram accepted":e[0]?.delivery||"No delivery log")
        ];
        if(u[0]&&!u[0].sponsor&&!a[0])details.push("Account exists without a sponsor. Reopening will not award a referral.");
        return res.json({ok:true,message:details.join("\\n")});
      }
      if (["checkBot","connect","testWelcome"].includes(b.admin)) {
        const account = await tg("getMe",{});
        if (!account.ok) return fail("Telegram getMe failed (" + account.error_code + "). Check TELEGRAM_BOT_TOKEN in Production and redeploy.");
        if (account.result?.username?.toLowerCase() !== "pepetokenmining_bot")
          return fail("Wrong bot token. Expected @Pepetokenmining_bot. Check Vercel Production.");
        if (b.admin === "checkBot") {
          const info = await tg("getWebhookInfo",{});
          if (!info.ok) return fail("Cannot read Telegram webhook (" + info.error_code + ").");
          const h = info.result;
          const state = !h.url ? "Not connected" : h.url !== endpoint ? "Different webhook" :
            h.allowed_updates?.length && !h.allowed_updates.includes("message") ? "Messages disabled" : "URL matches";
          const lines = ["@Pepetokenmining_bot • Token OK", "Webhook: "+state,
            "Expected: "+endpoint,"Pending: "+(h.pending_update_count||0)];
          if (state !== "URL matches") lines.push("Use Connect Telegram /start only if this project should handle the bot.");
          if (h.last_error_date) {
            const reason=String(h.last_error_message||"");
            const code=reason.match(/\b[45]\d{2}\b/)?.[0];
            const hint=code==="403"?"Check webhook secret or deployment protection.":code==="401"?"Check Vercel deployment protection.":code==="404"?"Check the API file and deployment.":code==="409"?"Check Vercel logs for a database error.":/timeout|timed out/i.test(reason)?"Connection timeout.":"Check Vercel function logs.";
            lines.push("Last error (may be old): "+new Date(h.last_error_date*1000).toISOString()+" "+(code||"")+" "+hint);
          }
          return res.json({ok:true,message:lines.join("\n")});
        }
        if (b.admin === "testWelcome") {
          const id=String(b.id||"").trim();
          if (!/^[1-9]\d{0,15}$/.test(id))return fail("Enter your numeric Telegram user ID.");
          if ((await read("users?select=blocked&telegram_id=eq."+id))[0]?.blocked)return fail("This account is blocked in Users.");
          const result=await welcome(id);
          return res.json({ok:true,message: result==="photo"?"Test welcome sent with photo.":result==="text"?"Text and button sent. Check the photo URL.":"Send failed. Check the user ID, unblock the bot and send /start. See Telegram error code in Vercel logs."});
        }

        const r = await tg("setWebhook", {
          url: endpoint,
          secret_token: hook,
          allowed_updates: ["message"],
        });
        return r.ok
          ? res.json({
              ok: true,
              message: "Bot connected. Send /start in Telegram.",
            })
          : fail("Webhook rejected by Telegram ("+r.error_code+"). Check Production domain.");
      }
      if (b.admin === "settle") {
        const a = await rpc("", "settle", {
          key: b.id,
          status: b.status,
          hash: b.hash,
        });
        const result = a.notice
          ? await send(a.notice.id, a.notice.text)
          : "refund";
        return res.json({
          ok: true,
          message:
            result === "refund"
              ? "Rejected and refunded"
              : result === "failed"
                ? "Paid saved. Bot message failed."
                : "Paid saved. Message sent.",
        });
      }
      if (
        b.admin === "block" &&
        /^\d+$/.test(b.id) &&
        typeof b.blocked === "boolean"
      ) {
        await db(
          "/rest/v1/users?telegram_id=eq." + b.id,
          { blocked: b.blocked, verified_until: null },
          "PATCH",
        );
        return res.json({
          ok: true,
          message: b.blocked ? "User blocked" : "User unblocked",
        });
      }
      if (
        b.admin === "send" &&
        typeof b.text === "string" &&
        b.text.trim() &&
        b.text.length <= 1000
      ) {
        const ids = Array.isArray(b.ids)
          ? b.ids.filter((id: any) => /^\d+$/.test(id)).slice(0, 10)
          : [];
        if (!ids.length) return fail("Select recipients");
        const users = await read(
          "users?select=telegram_id&blocked=eq.false&telegram_id=in.(" +
            ids.join(",") +
            ")",
        );
        const results = await Promise.all(
          users.map((u: any) => send(u.telegram_id, b.text, b.photo)),
        );
        return res.json({
          ok: true,
          sent: results.filter((x) => x !== "failed").length,
          photos: results.filter((x) => x === "photo").length,
        });
      }
      return fail("Invalid admin request");
    }
    const user = identity(b.initData);
    if (!user) return fail("Open this Mini App again from Telegram.", 401);
    const { id } = user;
    const op = String(b.op || "open");
    const key = String(b.key ?? "");
    if (
      ![
        "open",
        "state",
        "top",
        "wallet",
        "withdraw",
        "mining",
        "ad",
        "direct_link",
        "task",
        "start",
        "ticket",
      ].includes(op)
    )
      return fail("Unknown action");
    const current = (
      await read("users?select=blocked,verified_until&telegram_id=eq." + id)
    )[0];
    if (current?.blocked)
      return fail("Your account is blocked. Contact the admin.", 403);
    if (
      !current?.verified_until ||
      Date.parse(current.verified_until) < Date.now() ||
      op === "open"
    ) {
      const channels = await read("required_channels?is_active=eq.true");
      const results = await Promise.all(
        channels.map(async (c: any) => ({
          id: c.id,
          joined: await joined(id, c.chat_id || c.url),
        })),
      );
      if (results.some((c) => !c.joined))
        return res.json({ ok: true, allJoined: false, channels, results });
      const a = await refFlow(id,"open",user);
      if (a.notice) {
        const status=await send(a.notice.id,a.notice.text);
        console.info("[PEPE] Referral",status);
        try {await refFlow(id,"delivery",{status});}
        catch {console.warn("[PEPE] Referral status unavailable");}
      }
    }
    if (op === "top") {
      const rows = await read(
        "users?select=username,telegram_id,photo_url,total_earned&blocked=eq.false&telegram_id=match.^(%5B0-9%5D%2B)$&order=total_earned.desc,created_at.asc,telegram_id.asc&limit=100",
      );
      return res.json({
        ok: true,
        rows: rows.map((r: any) => ({
          ...r,
          telegram_id:
            r.telegram_id === id
              ? id
              : createHmac("sha256", bot)
                  .update(r.telegram_id)
                  .digest("hex")
                  .slice(0, 16),
        })),
      });
    }
    if (op === "task") {
      if (!/^[0-9a-f-]{36}$/.test(key)) return fail("Invalid task");
      const t = (await read("tasks?id=eq." + key + "&is_active=eq.true"))[0];
      if (
        !t ||
        (t.task_type === "telegram_join" && !(await joined(id, t.url || "")))
      )
        return fail("Join the channel first.");
    }
    const a = await rpc(id, op === "open" ? "state" : op, { key });
    if (a.blocked || a.expired) return fail("Reopen the app in Telegram.", 403);
    const extra: any = {};
    if (["open", "state", "withdraw"].includes(op)) {
      [extra.settings, extra.history, extra.withdrawals] = await Promise.all([
        settings(),
        read(
          "activity_history?telegram_id=eq." +
            id +
            "&order=created_at.desc&limit=60",
        ),
        read(
          "withdrawals?telegram_id=eq." +
            id +
            "&order=created_at.desc&limit=100",
        ),
      ]);
    }
    return res.json({
      ok: true,
      allJoined: true,
      user: a.user,
      change: a.change,
      ...extra,
    });
  } catch (error) {
    const message=error instanceof ServiceError?error.message:"APP-RESPONSE: Unexpected response. Reopen Telegram.";
    console.error("[PEPE]",message);
    return fail(message,409);
  }
}
