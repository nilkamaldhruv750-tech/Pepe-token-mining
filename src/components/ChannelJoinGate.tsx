import React, { useCallback, useEffect, useState } from "react";
import {
  ExternalLink,
  CheckCircle2,
  ShieldAlert,
  RefreshCw,
} from "lucide-react";
import {
  RequiredChannelItem,
  getTelegramUserProfile,
  openExternalUrl,
} from "../config/appConfig";
import { FrogMinerCoin } from "./FrogMinerCoin";

interface ChannelJoinGateProps {
  channels: RequiredChannelItem[];
  onVerifiedAll: (verifiedIds: string[]) => void;
}

export const ChannelJoinGate: React.FC<ChannelJoinGateProps> = ({
  channels,
  onVerifiedAll,
}) => {
  const [joinedMap, setJoinedMap] = useState<Record<string, boolean>>({});
  const [hasClickedJoin, setHasClickedJoin] = useState(false);
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const verifyMembership = useCallback(async () => {
    const profile = getTelegramUserProfile();
    if (!profile.isTelegram) {
      setErrorMsg(
        "Please open this Mini App inside your Telegram Bot to verify channel membership.",
      );
      return;
    }

    setChecking(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/verify-telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          initData: (window as any).Telegram.WebApp.initData,
          channels,
        }),
      });
      const data = await res.json();

      if (!data.ok) {
        setErrorMsg(
          data.message ||
            "Verification could not be completed. Please try again.",
        );
        setChecking(false);
        return;
      }

      const nextMap: Record<string, boolean> = {};
      const verifiedIds: string[] = [];
      if (Array.isArray(data.results)) {
        data.results.forEach((item: { id: string; joined: boolean }) => {
          nextMap[item.id] = Boolean(item.joined);
          if (item.joined) verifiedIds.push(item.id);
        });
      }
      setJoinedMap(nextMap);

      if (data.allJoined) {
        onVerifiedAll(channels.map((c) => c.id));
      } else {
        setErrorMsg(
          data.results?.some((r: any) => r.unavailable)
            ? "Channel check unavailable. Contact the app admin or retry later."
            : "Join all required channels and verify again.",
        );
      }
    } catch {
      setErrorMsg(
        "Network error while checking Telegram membership. Please try again.",
      );
    } finally {
      setChecking(false);
    }
  }, [channels, onVerifiedAll]);

  // Auto-verify when user returns from Telegram channel screen
  useEffect(() => {
    if (!hasClickedJoin) return;
    const handleReturn = () => {
      if (document.visibilityState === "visible") {
        void verifyMembership();
      }
    };
    window.addEventListener("focus", handleReturn);
    document.addEventListener("visibilitychange", handleReturn);
    return () => {
      window.removeEventListener("focus", handleReturn);
      document.removeEventListener("visibilitychange", handleReturn);
    };
  }, [hasClickedJoin, verifyMembership]);

  const handleOpenChannel = (channel: RequiredChannelItem) => {
    setHasClickedJoin(true);
    setErrorMsg(null);
    openExternalUrl(channel.url);
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#120D07] text-[#FFF4D9] flex justify-center px-4 py-8">
      <div className="w-full max-w-[410px] flex flex-col justify-between space-y-6">
        <div className="rounded-[26px] bg-[#281C10] border border-[#59401D] p-5 space-y-5 shadow-2xl">
          <div className="flex flex-col items-center text-center">
            <FrogMinerCoin size={96} animated />
            <h2
              className="mt-3 text-xl font-black text-[#FFF4D9]"
              style={{ fontFamily: "'Nunito', sans-serif" }}
            >
              Join Official Channels
            </h2>
            <p className="mt-1 text-xs text-[#D5C4A4]">
              Join all {channels.length} required Telegram{" "}
              {channels.length === 1 ? "channel" : "channels"} below to unlock
              mining.
            </p>
          </div>

          <div className="space-y-2.5">
            {channels.map((ch, idx) => {
              const isJoined = Boolean(joinedMap[ch.id] ?? ch.joined);
              return (
                <div
                  key={ch.id}
                  className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 ${
                    isJoined
                      ? "bg-emerald-950/30 border-emerald-500/40"
                      : "bg-[#1A120A] border-[#59401D]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-black text-[#FFF4D9] truncate">
                      {idx + 1}. {ch.title}
                    </div>
                    <div className="text-[11px] text-[#D5C4A4] truncate">
                      {ch.chat_id || ch.url}
                    </div>
                    {ch.unavailable && !isJoined && (
                      <p className="text-xs mt-1 text-amber-300">
                        Verification unavailable. Contact the channel admin.
                      </p>
                    )}
                  </div>

                  {isJoined ? (
                    <span className="px-3 py-2 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-black flex items-center gap-1 shrink-0">
                      <CheckCircle2 className="w-4 h-4" /> Joined
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleOpenChannel(ch)}
                      className="btn-gold-3d min-h-[40px] px-4 rounded-xl text-xs font-black flex items-center gap-1.5 shrink-0"
                    >
                      Join <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-red-950/50 border border-red-500/40 p-3 flex items-start gap-2 text-xs text-red-200">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="button"
            disabled={checking}
            onClick={() => void verifyMembership()}
            className="btn-gold-3d w-full min-h-[50px] rounded-2xl text-sm font-black flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <RefreshCw
              className={`w-4 h-4 ${checking ? "animate-spin" : ""}`}
            />
            {checking ? "Verifying Membership..." : "Verify & Unlock Home"}
          </button>
        </div>

        <p className="text-center text-[11px] text-[#D5C4A4]/75">
          Verification runs automatically after you join and return.
        </p>
      </div>
    </div>
  );
};
