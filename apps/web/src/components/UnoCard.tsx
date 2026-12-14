import { Lock } from 'lucide-react';
import type { Card, CardBackSkin, CardColor } from '@uno/shared';
import { usePreferences } from '../lib/preferences.tsx';

interface UnoCardProps {
  card?: Card;
  faceDown?: boolean;
  cardBack?: CardBackSkin;
  darkSide?: boolean;
  locked?: boolean;
  size?: 'xs' | 'sm' | 'hand' | 'md' | 'lg';
  playable?: boolean;
  disabled?: boolean;
  stackDepth?: boolean;
  onClick?: () => void;
  className?: string;
}

const BACK_SKINS: Record<
  CardBackSkin,
  { shell: string; oval: string; text: string }
> = {
  classic: {
    shell: 'bg-[#101218]',
    oval: 'bg-gradient-to-br from-[#ff3b30] to-[#b91c1c]',
    text: 'text-[#ffd426]',
  },
  gold: {
    shell: 'bg-gradient-to-br from-[#1f1708] to-[#0f0b03]',
    oval: 'bg-gradient-to-br from-[#fde047] via-[#f59e0b] to-[#b45309]',
    text: 'text-[#ffffff]',
  },
  cyber: {
    shell: 'bg-gradient-to-br from-[#090d24] to-[#050614]',
    oval: 'bg-gradient-to-br from-[#22d3ee] via-[#0284c7] to-[#6366f1]',
    text: 'text-[#fef08a]',
  },
  sakura: {
    shell: 'bg-gradient-to-br from-[#2d0c24] to-[#170612]',
    oval: 'bg-gradient-to-br from-[#f9a8d4] via-[#ec4899] to-[#be185d]',
    text: 'text-[#ffffff]',
  },
  galaxy: {
    shell: 'bg-gradient-to-br from-[#1b0b38] via-[#0b061d] to-[#05030e]',
    oval: 'bg-gradient-to-br from-[#a855f7] via-[#6d28d9] to-[#2563eb]',
    text: 'text-[#fde047]',
  },
  prism: {
    shell: 'bg-gradient-to-br from-[#0f172a] via-[#1e1b4b] to-[#312e81]',
    oval: 'bg-gradient-to-r from-[#ec4899] via-[#f59e0b] to-[#06b6d4]',
    text: 'text-[#ffffff]',
  },
  obsidian: {
    shell: 'bg-gradient-to-br from-[#09090b] via-[#18181b] to-[#000000]',
    oval: 'bg-gradient-to-br from-[#fbbf24] via-[#d97706] to-[#78350f]',
    text: 'text-[#fef3c7]',
  },
};

const COLOR_STYLES: Record<CardColor | 'wild', { bg: string; shape: string; code: string }> = {
  red: { bg: 'bg-gradient-to-br from-[#ff3b30] via-[#e52521] to-[#a80f0c]', shape: '◆', code: 'R' },
  blue: { bg: 'bg-gradient-to-br from-[#38a3ff] via-[#0074e4] to-[#00449e]', shape: '■', code: 'B' },
  green: { bg: 'bg-gradient-to-br from-[#5de04c] via-[#2fb327] to-[#117311]', shape: '▲', code: 'G' },
  yellow: { bg: 'bg-gradient-to-br from-[#ffe23b] via-[#f7b900] to-[#c98400]', shape: '★', code: 'Y' },
  wild: { bg: 'bg-gradient-to-br from-[#27272f] via-[#12131a] to-[#07070a]', shape: '✦', code: 'W' },
};

const DARK_COLOR_STYLES: Record<
  CardColor | 'wild',
  { bg: string; ovalBorder: string; shape: string; code: string }
> = {
  red: {
    bg: 'bg-gradient-to-br from-[#3b0a27] via-[#9d174d] to-[#db2777]',
    ovalBorder: 'border-[#f472b6]',
    shape: '♥',
    code: 'P',
  },
  blue: {
    bg: 'bg-gradient-to-br from-[#042f2e] via-[#0f766e] to-[#14b8a6]',
    ovalBorder: 'border-[#5eead4]',
    shape: '◈',
    code: 'T',
  },
  green: {
    bg: 'bg-gradient-to-br from-[#2e1065] via-[#6d28d9] to-[#9333ea]',
    ovalBorder: 'border-[#c084fc]',
    shape: '⬡',
    code: 'U',
  },
  yellow: {
    bg: 'bg-gradient-to-br from-[#431407] via-[#c2410c] to-[#f97316]',
    ovalBorder: 'border-[#fdba74]',
    shape: '☀',
    code: 'O',
  },
  wild: {
    bg: 'bg-gradient-to-br from-[#09090b] via-[#18181b] to-[#000000]',
    ovalBorder: 'border-[#f472b6]',
    shape: '✦',
    code: 'W',
  },
};

const SIZE_CLASSES = {
  xs: 'h-12 w-9 rounded-md text-xs sm:h-14 sm:w-10',
  sm: 'h-20 w-14 rounded-lg text-lg',
  hand: 'h-[104px] w-[72px] rounded-xl text-2xl sm:h-32 sm:w-[88px] sm:text-4xl',
  md: 'h-24 w-[68px] rounded-xl text-2xl sm:h-32 sm:w-[88px] sm:text-4xl',
  lg: 'h-32 w-[88px] rounded-xl text-4xl sm:h-36 sm:w-24 sm:text-4xl',
};

function pipLabel(value: Card['value']): string {
  switch (value) {
    case 'skip':
      return '⊘';
    case 'skip_all':
      return '⊘⊘';
    case 'flip':
      return '🌓';
    case 'reverse':
      return '⇄';
    case 'draw2':
      return '+2';
    case 'draw5':
      return '+5';
    case 'discard_all':
      return 'ALL';
    case 'wild':
      return 'W';
    case 'wild4':
      return '+4';
    case 'wild5':
      return '+5';
    case 'wild6':
      return '+6';
    case 'wild10':
      return '+10';
    case 'wild_target4':
      return '🎯+4';
    default:
      return value;
  }
}

function CenterArt({ value }: { value: Card['value'] }) {
  if (value === 'wild') {
    return (
      <div className="h-10 w-8 -rotate-12 overflow-hidden rounded-full border-2 border-white shadow-md sm:h-14 sm:w-11">
        <div className="grid h-full w-full grid-cols-2 grid-rows-2">
          <div className="bg-[#e52521]" />
          <div className="bg-[#0074e4]" />
          <div className="bg-[#f7b900]" />
          <div className="bg-[#2fb327]" />
        </div>
      </div>
    );
  }

  if (value === 'wild4') {
    return (
      <div className="relative h-10 w-10 sm:h-12 sm:w-12">
        <div className="absolute top-1.5 left-1 h-6 w-4 -rotate-12 rounded border border-white bg-[#0074e4] shadow sm:h-7 sm:w-5" />
        <div className="absolute top-0 left-3 h-6 w-4 -rotate-3 rounded border border-white bg-[#2fb327] shadow sm:h-7 sm:w-5" />
        <div className="absolute top-2 left-4.5 h-6 w-4 rotate-6 rounded border border-white bg-[#e52521] shadow sm:h-7 sm:w-5" />
        <div className="absolute top-3.5 left-2 h-6 w-4 rotate-12 rounded border border-white bg-[#f7b900] shadow sm:h-7 sm:w-5" />
      </div>
    );
  }

  if (value === 'wild_target4') {
    return (
      <div className="flex flex-col items-center justify-center leading-none">
        <span className="text-base sm:text-lg">🎯</span>
        <span className="uno-card-text font-display text-lg font-black text-[#ffbe3d] sm:text-xl">
          +4
        </span>
      </div>
    );
  }

  if (value === 'wild5' || value === 'wild6' || value === 'wild10') {
    return (
      <span className="uno-card-text font-display text-xl font-black leading-none text-[#ffbe3d] sm:text-2xl">
        {value === 'wild5' ? '+5' : value === 'wild6' ? '+6' : '+10'}
      </span>
    );
  }

  if (value === 'draw5') {
    return (
      <span className="uno-card-text font-display text-2xl font-black leading-none text-white sm:text-3xl">
        +5
      </span>
    );
  }

  if (value === 'flip') {
    return (
      <div className="flex flex-col items-center">
        <span className="text-xl leading-none drop-shadow sm:text-2xl">🌓</span>
        <span className="uno-card-pip mt-0.5 font-display text-[9px] font-black tracking-wider text-white">
          FLIP
        </span>
      </div>
    );
  }

  if (value === 'skip_all') {
    return (
      <div className="flex flex-col items-center">
        <span className="uno-card-text font-display text-xl font-black leading-none text-white sm:text-2xl">
          ⊘⊘
        </span>
        <span className="uno-card-pip font-display text-[8px] font-black tracking-tight text-[#ffbe3d]">
          ALL
        </span>
      </div>
    );
  }

  if (value === 'discard_all') {
    return (
      <div className="flex flex-col items-center">
        <div className="relative h-7 w-7 sm:h-8 sm:w-8">
          <div className="absolute top-2 left-0 h-5 w-4 -rotate-12 rounded border-2 border-[#0b0d12] bg-white shadow" />
          <div className="absolute top-1 left-1.5 h-5 w-4 rounded border-2 border-[#0b0d12] bg-white shadow" />
          <div className="absolute top-0 left-3 h-5 w-4 rotate-12 rounded border-2 border-[#0b0d12] bg-white shadow" />
        </div>
        <span className="uno-card-pip font-display text-[9px] font-black tracking-tight text-white">
          ALL
        </span>
      </div>
    );
  }

  if (value === 'draw2') {
    return (
      <div className="relative h-10 w-9 sm:h-12 sm:w-11">
        <div className="absolute top-2.5 left-1 h-6 w-4 -rotate-12 rounded border-2 border-[#0b0d12] bg-white shadow-md sm:h-7 sm:w-5" />
        <div className="absolute top-0.5 left-3.5 h-6 w-4 rotate-12 rounded border-2 border-[#0b0d12] bg-white shadow-md sm:h-7 sm:w-5" />
      </div>
    );
  }

  if (value === 'skip') {
    return (
      <svg viewBox="0 0 40 40" className="h-9 w-9 drop-shadow-[0_2px_0_#0b0d12] sm:h-11 sm:w-11">
        <circle cx="20" cy="20" r="13" fill="none" stroke="#0b0d12" strokeWidth="7" />
        <line x1="11" y1="29" x2="29" y2="11" stroke="#0b0d12" strokeWidth="7" strokeLinecap="round" />
        <circle cx="20" cy="20" r="13" fill="none" stroke="#ffffff" strokeWidth="4.2" />
        <line x1="11" y1="29" x2="29" y2="11" stroke="#ffffff" strokeWidth="4.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (value === 'reverse') {
    return (
      <svg viewBox="0 0 44 44" className="h-9 w-9 drop-shadow-[0_2px_0_#0b0d12] sm:h-11 sm:w-11">
        <path
          d="M12 19 L27 7 L27 14 C33 14 36 18 35 24 L29 22 C30 19 28 18 27 18 L27 24 Z"
          fill="#ffffff"
          stroke="#0b0d12"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M32 25 L17 37 L17 30 C11 30 8 26 9 20 L15 22 C14 25 16 26 17 26 L17 20 Z"
          fill="#ffffff"
          stroke="#0b0d12"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  const needsUnderline = value === '6' || value === '9';
  return (
    <span
      className={`uno-card-text font-display font-black leading-none text-white ${
        needsUnderline ? 'underline decoration-[3px] underline-offset-4' : ''
      }`}
    >
      {value}
    </span>
  );
}

export function UnoCard({
  card,
  faceDown = false,
  cardBack = 'classic',
  darkSide = false,
  locked = false,
  size = 'md',
  playable = false,
  disabled = false,
  stackDepth = false,
  onClick,
  className = '',
}: UnoCardProps) {
  const { colorblindMode } = usePreferences();
  const sizeCls = SIZE_CLASSES[size];
  const stackShadow = stackDepth
    ? 'shadow-[2px_3px_0_#e5e7eb,4px_6px_0_#cbd5e1,6px_9px_0_#94a3b8,0_16px_28px_rgba(0,0,0,0.65)]'
    : 'shadow-[0_10px_22px_rgba(0,0,0,0.48)]';

  if (faceDown || !card) {
    const skin = BACK_SKINS[cardBack] ?? BACK_SKINS.classic;
    const inner = (
      <div className={`flex h-[68%] w-[86%] -rotate-[22deg] items-center justify-center rounded-[50%] shadow-inner ${skin.oval}`}>
        <span
          className={`uno-back-logo font-display font-black tracking-tight ${skin.text} ${
            size === 'xs'
              ? 'text-[9px] sm:text-[10px]'
              : size === 'sm'
                ? 'text-sm'
                : 'text-lg sm:text-2xl'
          }`}
        >
          UNO
        </span>
      </div>
    );
    const sharedCls = `relative flex select-none items-center justify-center overflow-hidden border-[3px] border-white transition-transform duration-150 ${skin.shell} ${sizeCls} ${stackShadow} ${
      onClick && !disabled
        ? 'cursor-pointer hover:-translate-y-1.5 hover:ring-2 hover:ring-[#ffbe3d]'
        : 'cursor-default'
    } ${className}`;

    if (!onClick) {
      return (
        <div aria-hidden="true" className={sharedCls}>
          {inner}
        </div>
      );
    }

    return (
      <button type="button" onClick={onClick} disabled={disabled} className={sharedCls}>
        {inner}
      </button>
    );
  }

  const style = darkSide ? DARK_COLOR_STYLES[card.color] : COLOR_STYLES[card.color];
  const ovalBorder = darkSide ? DARK_COLOR_STYLES[card.color].ovalBorder : 'border-white/95';
  const cardBorder = darkSide ? 'border-[#18181b] ring-1 ring-white/60' : 'border-white';
  const pip = pipLabel(card.value);

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick || disabled}
      aria-label={`${card.color} ${card.value}`}
      className={`relative flex select-none flex-col items-center justify-center overflow-hidden border-[3px] sm:border-[4px] ${cardBorder} transition-all duration-150 ease-out ${sizeCls} ${style.bg} ${stackShadow} ${
        playable
          ? 'cursor-pointer brightness-105 ring-2 ring-[#fff6a9] shadow-[0_0_20px_rgba(255,230,120,0.55)]'
          : onClick && !disabled
            ? 'cursor-pointer'
            : 'cursor-default'
      } ${disabled && !playable ? 'brightness-75 opacity-80 saturate-75' : ''} ${className}`}
    >
      {/* Glossy diagonal sheen */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(135deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.06) 42%, transparent 45%)',
        }}
      />

      {/* Playable card animated shimmer */}
      {playable && (
        <div
          className="animate-card-shimmer pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent"
          aria-hidden="true"
        />
      )}

      {/* Top-left corner pip */}
      <span className="uno-card-pip absolute top-1 left-1.5 font-display text-xs font-black leading-none text-white sm:text-sm">
        {pip}
      </span>

      {/* High-Contrast Colorblind Pill */}
      {colorblindMode && size !== 'xs' && (
        <span className="absolute top-1 right-1 rounded bg-black/80 px-1 py-0.5 font-display text-[9px] font-black leading-none text-white ring-1 ring-white/80">
          {style.code}
          {style.shape}
        </span>
      )}

      {/* Tilted oval border */}
      <div className={`flex h-[70%] w-[84%] -rotate-[22deg] items-center justify-center rounded-[50%] border-[2.5px] ${ovalBorder} bg-black/15 shadow-inner`}>
        <div className="rotate-[22deg]">
          <CenterArt value={card.value} />
        </div>
      </div>

      {/* Bottom-right rotated corner pip + colorblind indicator */}
      <span className="uno-card-pip absolute right-1.5 bottom-1 flex rotate-180 items-center gap-0.5 font-display text-xs font-black leading-none text-white sm:text-sm">
        <span>{pip}</span>
        <span className="text-[9px] opacity-85">{style.shape}</span>
      </span>

      {/* Banned Color Padlock Overlay (Chaos Mode) */}
      {locked && (
        <div className="pointer-events-none absolute inset-0 flex items-start justify-end bg-black/35 p-1">
          <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#10131e] text-[#ffbe3d] shadow-md">
            <Lock className="h-3.5 w-3.5" />
          </div>
        </div>
      )}
    </button>
  );
}
