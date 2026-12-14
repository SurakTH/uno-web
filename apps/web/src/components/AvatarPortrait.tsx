import type { AvatarFrameId } from '@uno/shared';
import { isCustomAvatar } from '../lib/avatarImage.ts';

interface AvatarPortraitProps {
  avatar: string;
  frame?: AvatarFrameId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const FRAME_CLASSES: Record<AvatarFrameId, string> = {
  none: 'border-white',
  emerald: 'border-emerald-400 ring-2 ring-emerald-400/50 shadow-[0_0_14px_rgba(52,211,153,0.55)]',
  gold: 'border-[#ffbe3d] ring-2 ring-[#ffbe3d]/60 shadow-[0_0_16px_rgba(255,190,61,0.65)]',
  neon: 'border-[#28d4f0] ring-2 ring-[#28d4f0]/60 shadow-[0_0_16px_rgba(40,212,240,0.7)]',
  flame: 'border-orange-500 ring-2 ring-red-500/70 shadow-[0_0_18px_rgba(249,115,22,0.75)]',
  cosmic: 'border-fuchsia-400 ring-2 ring-purple-400/70 shadow-[0_0_20px_rgba(217,70,239,0.75)]',
};

const SIZE_MAP = {
  xs: 'h-7 w-7 rounded-lg',
  sm: 'h-10 w-10 rounded-xl',
  md: 'h-14 w-14 rounded-xl',
  lg: 'h-16 w-16 rounded-2xl',
};

function renderPortraitSvg(avatar: string) {
  switch (avatar) {
    case '🦊':
      // Cool Dog/Fox with shades (Dany vibe)
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full">
          <rect width="64" height="64" fill="#d9f99d" />
          <circle cx="32" cy="36" r="20" fill="#fbbf24" />
          <polygon points="14,26 18,10 28,22" fill="#f59e0b" />
          <polygon points="50,26 46,10 36,22" fill="#f59e0b" />
          <ellipse cx="32" cy="42" rx="11" ry="9" fill="#fef3c7" />
          {/* Cool sunglasses */}
          <rect x="15" y="26" width="15" height="9" rx="3" fill="#111827" />
          <rect x="34" y="26" width="15" height="9" rx="3" fill="#111827" />
          <rect x="29" y="29" width="6" height="3" fill="#111827" />
          <line x1="18" y1="29" x2="22" y2="33" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
          <line x1="37" y1="29" x2="41" y2="33" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="32" cy="40" rx="4" ry="3" fill="#1f2937" />
          <path d="M27 46 Q32 51 37 46" fill="none" stroke="#1f2937" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M29 48 Q32 54 35 48" fill="#fb7185" />
        </svg>
      );
    case '🐼':
      // Bamboo Panda (Alex vibe)
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full">
          <rect width="64" height="64" fill="#bae6fd" />
          <line x1="10" y1="64" x2="18" y2="6" stroke="#22c55e" strokeWidth="5" strokeLinecap="round" />
          <circle cx="16" cy="18" r="8" fill="#18181b" />
          <circle cx="48" cy="18" r="8" fill="#18181b" />
          <circle cx="32" cy="36" r="20" fill="#ffffff" stroke="#18181b" strokeWidth="2" />
          <ellipse cx="23" cy="33" rx="6" ry="7" transform="rotate(-15 23 33)" fill="#18181b" />
          <ellipse cx="41" cy="33" rx="6" ry="7" transform="rotate(15 41 33)" fill="#18181b" />
          <circle cx="24" cy="32" r="2.2" fill="#ffffff" />
          <circle cx="40" cy="32" r="2.2" fill="#ffffff" />
          <ellipse cx="32" cy="41" rx="3.5" ry="2.5" fill="#18181b" />
          <path d="M26 47 Q32 51 38 47" fill="none" stroke="#18181b" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case '🦄':
      // Rainbow Unicorn (Ash vibe)
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full">
          <rect width="64" height="64" fill="#fbcfe8" />
          <path d="M16 14 Q28 4 46 18 L48 44 L14 44 Z" fill="#f472b6" />
          <polygon points="32,4 27,20 37,20" fill="#fde047" stroke="#ca8a04" strokeWidth="1.5" />
          <ellipse cx="32" cy="38" rx="16" ry="17" fill="#fff1f2" />
          <circle cx="25" cy="34" r="3.2" fill="#1e1b4b" />
          <circle cx="39" cy="34" r="3.2" fill="#1e1b4b" />
          <circle cx="26" cy="33" r="1.2" fill="#ffffff" />
          <circle cx="40" cy="33" r="1.2" fill="#ffffff" />
          <ellipse cx="32" cy="44" rx="8" ry="6" fill="#fda4af" />
          <circle cx="29" cy="43" r="1.3" fill="#9f1239" />
          <circle cx="35" cy="43" r="1.3" fill="#9f1239" />
        </svg>
      );
    case '👾':
    case '🐸':
      // Happy Cyclops / Arcade Monster (Jude vibe)
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full">
          <rect width="64" height="64" fill="#fef08a" />
          <rect x="20" y="6" width="5" height="10" rx="2.5" fill="#4ade80" />
          <rect x="39" y="6" width="5" height="10" rx="2.5" fill="#4ade80" />
          <circle cx="32" cy="36" r="20" fill="#22c55e" stroke="#14532d" strokeWidth="2" />
          <circle cx="32" cy="28" r="10" fill="#ffffff" stroke="#14532d" strokeWidth="2" />
          <circle cx="32" cy="28" r="5" fill="#0ea5e9" />
          <circle cx="32" cy="28" r="2.5" fill="#09090b" />
          <circle cx="34" cy="26" r="1.2" fill="#ffffff" />
          <path d="M21 43 Q32 54 43 43 Z" fill="#881337" />
          <rect x="26" y="43" width="4" height="4" rx="1" fill="#ffffff" />
          <rect x="34" y="43" width="4" height="4" rx="1" fill="#ffffff" />
        </svg>
      );
    case '🐯':
    case '🦁':
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full">
          <rect width="64" height="64" fill="#fed7aa" />
          <circle cx="15" cy="18" r="7" fill="#ea580c" />
          <circle cx="49" cy="18" r="7" fill="#ea580c" />
          <circle cx="32" cy="36" r="20" fill="#f97316" />
          <ellipse cx="32" cy="43" rx="11" ry="9" fill="#ffedd5" />
          <circle cx="24" cy="32" r="3" fill="#18181b" />
          <circle cx="40" cy="32" r="3" fill="#18181b" />
          <polygon points="32,38 28,42 36,42" fill="#18181b" />
          <path d="M27 46 Q32 50 37 46" fill="none" stroke="#18181b" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case '🤖':
    case '🦾':
    case '🧠':
    case '⚡':
    case '🎯':
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full">
          <rect width="64" height="64" fill="#c7d2fe" />
          <rect x="30" y="6" width="4" height="8" fill="#475569" />
          <circle cx="32" cy="6" r="3.5" fill="#ef4444" />
          <rect x="13" y="14" width="38" height="38" rx="10" fill="#334155" stroke="#0f172a" strokeWidth="2" />
          <rect x="19" y="24" width="26" height="12" rx="6" fill="#0f172a" />
          <circle cx="26" cy="30" r="3.5" fill="#22d3ee" />
          <circle cx="38" cy="30" r="3.5" fill="#22d3ee" />
          <rect x="23" y="42" width="18" height="4" rx="2" fill="#94a3b8" />
        </svg>
      );
    default:
      return (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#38bdf8] to-[#6366f1] text-2xl">
          {avatar}
        </div>
      );
  }
}

export function AvatarPortrait({
  avatar,
  frame = 'none',
  size = 'md',
  className = '',
}: AvatarPortraitProps) {
  const frameCls = FRAME_CLASSES[frame] ?? FRAME_CLASSES.none;
  return (
    <div
      className={`relative shrink-0 overflow-hidden border-2 bg-slate-900 shadow-lg ${frameCls} ${SIZE_MAP[size]} ${className}`}
    >
      {isCustomAvatar(avatar) ? (
        <img src={avatar} alt="" className="h-full w-full object-cover" />
      ) : (
        renderPortraitSvg(avatar)
      )}
    </div>
  );
}
