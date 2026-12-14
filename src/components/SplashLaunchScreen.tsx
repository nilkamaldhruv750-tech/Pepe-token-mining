import React, { useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import { FrogMinerCoin } from './FrogMinerCoin';

export const SplashLaunchScreen: React.FC<{ onFinish: () => void }> = ({ onFinish }) => {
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
      : 'Checking Telegram Membership...';

  return (
    <div className="min-h-[100dvh] w-full bg-[#120D07] text-[#FFF4D9] flex flex-col items-center justify-between px-6 py-12 relative overflow-hidden">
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
