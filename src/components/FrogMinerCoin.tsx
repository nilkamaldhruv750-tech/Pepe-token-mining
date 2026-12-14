import React, { useRef, useState } from 'react';

export const FrogMinerCoin: React.FC<{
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

      <circle cx="110" cy="110" r="104" fill={`url(#${uid}-rim)`} />
      <circle cx="110" cy="110" r="93" fill="#6E4100" />
      <circle cx="110" cy="110" r="90" fill={`url(#${uid}-face)`} />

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

      <path
        d="M 46 62 A 80 80 0 0 1 164 52"
        stroke="#FFFBE0"
        strokeWidth="4"
        strokeLinecap="round"
        opacity="0.68"
      />

      <circle cx="52" cy="138" r="5" fill="#B87004" opacity="0.45" />
      <circle cx="168" cy="132" r="6" fill="#B87004" opacity="0.45" />
      <circle cx="154" cy="162" r="3.5" fill="#B87004" opacity="0.4" />

      <ellipse cx="110" cy="165" rx="46" ry="11" fill="#7A4500" opacity="0.45" />

      <path
        d="M 60 124 C 60 94, 82 82, 110 82 C 138 82, 160 94, 160 124 C 160 148, 139 160, 110 160 C 81 160, 60 148, 60 124 Z"
        fill={`url(#${uid}-frog)`}
        stroke="#154D22"
        strokeWidth="3.5"
      />

      <path
        d="M 76 135 C 86 151, 134 151, 144 135 C 134 143, 86 143, 76 135 Z"
        fill="#A7F29B"
        opacity="0.72"
      />

      <circle cx="83" cy="86" r="18" fill={`url(#${uid}-frog)`} stroke="#154D22" strokeWidth="3.5" />
      <circle cx="137" cy="86" r="18" fill={`url(#${uid}-frog)`} stroke="#154D22" strokeWidth="3.5" />

      <circle cx="83" cy="86" r="11.2" fill="#FFFDF5" />
      <circle cx="137" cy="86" r="11.2" fill="#FFFDF5" />

      <g>
        <circle cx="85" cy="86" r="5.8" fill="#1A1208" />
        <circle cx="135" cy="86" r="5.8" fill="#1A1208" />
        <circle cx="87" cy="83.5" r="2.2" fill="#FFFFFF" />
        <circle cx="137" cy="83.5" r="2.2" fill="#FFFFFF" />
      </g>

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

      <ellipse cx="73" cy="123" rx="8" ry="4.5" fill="#FF7E67" opacity="0.68" />
      <ellipse cx="147" cy="123" rx="8" ry="4.5" fill="#FF7E67" opacity="0.68" />

      <path
        d="M 92 126 Q 110 138 128 126"
        stroke="#133D1B"
        strokeWidth="3.8"
        strokeLinecap="round"
        fill="none"
      />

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
        <circle cx="110" cy="62.5" r="11" fill="#FFF59D" opacity="0.35" className="frog-lamp-glow" />
      )}
      <circle cx="110" cy="62.5" r="5.5" fill={`url(#${uid}-lamp)`} />
    </svg>
  );
};

export const UserAvatar: React.FC<{
  photoUrl?: string | null;
  name?: string;
  size?: number;
  className?: string;
}> = ({ photoUrl, name = 'Miner', size = 40, className = '' }) => {
  const [imgError, setImgError] = useState(false);

  if (photoUrl && !imgError) {
    return (
      <img
        src={photoUrl}
        alt={name}
        width={size}
        height={size}
        onError={() => setImgError(true)}
        style={{ width: size, height: size }}
        className={`rounded-full object-cover shrink-0 ${className}`}
      />
    );
  }

  return <FrogMinerCoin size={size} className={className} />;
};
