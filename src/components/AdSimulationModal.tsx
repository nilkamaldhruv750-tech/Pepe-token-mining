import React, { useEffect, useState } from 'react';
import { X, ExternalLink, Sparkles } from 'lucide-react';
import {
  APP_CONFIG,
  getTelegramUserProfile,
  openExternalUrl,
  triggerMonetagHighEcpmAd
} from '../config/appConfig';
import { FrogMinerCoin } from './FrogMinerCoin';

export type AdModalMode = 'watch_ad_1' | 'watch_ad_2';

interface AdModalProps {
  isOpen: boolean;
  mode: AdModalMode;
  adRewardAmount: number;
  directLinkUrl: string;
  directLinkReward: number;
  onClose: () => void;
  onSuccessAd1: () => void;
  onSuccessAd2: () => void;
}

export const AdSimulationModal: React.FC<AdModalProps> = ({
  isOpen,
  mode,
  adRewardAmount,
  directLinkUrl,
  directLinkReward,
  onClose,
  onSuccessAd1,
  onSuccessAd2
}) => {
  const [status, setStatus] = useState<'idle' | 'loading' | 'countdown' | 'ready' | 'failed'>('idle');
  const [secondsLeft, setSecondsLeft] = useState<number>(APP_CONFIG.directLinkVerifySeconds);
  const [failMessage, setFailMessage] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setStatus('idle');
      setFailMessage('');
      setSecondsLeft(APP_CONFIG.directLinkVerifySeconds);
      return;
    }

    const userId = getTelegramUserProfile().id;

    if (mode === 'watch_ad_1') {
      setStatus('loading');
      void triggerMonetagHighEcpmAd(userId, 'watch_ad_1', 'interstitial').then((res) => {
        if (res.shown) {
          setStatus('ready');
        } else {
          setFailMessage(
            res.viaSdk
              ? 'Ad feed is temporarily empty or blocked. Please disable adblock and try again.'
              : 'Monetag SDK is still loading. Please try again in a moment.'
          );
          setStatus('failed');
        }
      });
    } else {
      // Watch Ad 2: Monetag Direct Link (Admin configured) or Monetag Pop fallback
      if (directLinkUrl && directLinkUrl.trim()) {
        openExternalUrl(directLinkUrl.trim());
        setSecondsLeft(APP_CONFIG.directLinkVerifySeconds);
        setStatus('countdown');
      } else {
        setStatus('loading');
        void triggerMonetagHighEcpmAd(userId, 'watch_ad_2_pop', 'pop').then((res) => {
          if (res.shown) {
            setStatus('ready');
          } else {
            setFailMessage('Popup ad could not open. Please allow popups and try again.');
            setStatus('failed');
          }
        });
      }
    }
  }, [isOpen, mode, directLinkUrl]);

  useEffect(() => {
    if (status !== 'countdown') return;
    if (secondsLeft <= 0) {
      setStatus('ready');
      return;
    }
    const timer = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [status, secondsLeft]);

  if (!isOpen) return null;

  const rewardAmt = mode === 'watch_ad_1' ? adRewardAmount : directLinkReward;

  const handleCollect = () => {
    if (mode === 'watch_ad_1') {
      onSuccessAd1();
    } else {
      onSuccessAd2();
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 modal-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-[360px] rounded-[24px] bg-[#281C10] border border-[#59401D] shadow-2xl p-5 text-[#FFF4D9] text-center space-y-4">
        <div className="flex items-center justify-between">
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#1A120A] border border-[#59401D] text-[#FFDF18]">
            {mode === 'watch_ad_1' ? 'Monetag Rewarded Ad' : 'Sponsored Visit'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#D5C4A4] hover:text-[#FFF4D9]"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-2 flex flex-col items-center">
          <FrogMinerCoin size={96} animated />
          <h3
            className="text-lg font-black text-[#FFF4D9] mt-3"
            style={{ fontFamily: "'Nunito', sans-serif" }}
          >
            {status === 'loading'
              ? 'Loading Sponsor Ad...'
              : status === 'countdown'
              ? 'Verifying Visit...'
              : status === 'ready'
              ? 'Reward Unlocked!'
              : 'Ad Unavailable'}
          </h3>
          <p className="text-xs text-[#D5C4A4] mt-1 max-w-[260px]">
            {status === 'loading'
              ? 'Complete the sponsor ad to earn your PEPE reward.'
              : status === 'countdown'
              ? `Keep the sponsor page open for a few seconds to unlock +${rewardAmt} ${APP_CONFIG.pointLabel}.`
              : status === 'ready'
              ? `Tap below to collect +${rewardAmt} ${APP_CONFIG.pointLabel}.`
              : failMessage}
          </p>
        </div>

        {status === 'loading' && (
          <div className="rounded-2xl bg-[#1A120A] border border-[#59401D] py-3 px-4 text-xs font-bold text-[#FFDF18] animate-pulse">
            Connecting to ad network...
          </div>
        )}

        {status === 'countdown' && (
          <div className="space-y-2.5">
            <div className="rounded-2xl bg-[#1A120A] border border-[#59401D] py-3 px-4 text-sm font-black text-[#FFDF18] tabular-nums">
              Unlocks in {secondsLeft}s...
            </div>
            {directLinkUrl && (
              <button
                type="button"
                onClick={() => openExternalUrl(directLinkUrl)}
                className="w-full py-2 text-xs font-bold text-[#D5C4A4] flex items-center justify-center gap-1 hover:text-[#FFDF18]"
              >
                Re-open sponsor link <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {status === 'ready' && (
          <button
            type="button"
            onClick={handleCollect}
            className="btn-gold-3d w-full min-h-[48px] rounded-2xl text-sm font-black flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            Collect +{rewardAmt} {APP_CONFIG.pointLabel}
          </button>
        )}

        {status === 'failed' && (
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] rounded-2xl bg-[#1A120A] border border-[#59401D] text-xs font-black text-[#FFF4D9]"
          >
            Close & Try Again
          </button>
        )}
      </div>
    </div>
  );
};
