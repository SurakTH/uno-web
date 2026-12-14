import { useEffect, useState } from 'react';
import type { CardColor } from '@uno/shared';
import { usePreferences } from '../lib/preferences.tsx';

interface ArenaBackdropProps {
  activeColor?: CardColor;
  darkSide?: boolean;
}

const ARENA_THEMES: Record<CardColor, { bg: string; shard: string; wave: string }> = {
  red: {
    bg: 'radial-gradient(circle at 50% 48%, #ffb74d 0%, #f04819 36%, #b3120b 72%, #520403 100%)',
    shard: '#ff8a47',
    wave: 'rgba(255, 138, 71, 0.55)',
  },
  blue: {
    bg: 'radial-gradient(circle at 50% 48%, #7ceeff 0%, #1d8cf8 36%, #0a3494 72%, #041038 100%)',
    shard: '#56ccf2',
    wave: 'rgba(86, 204, 242, 0.55)',
  },
  green: {
    bg: 'radial-gradient(circle at 50% 48%, #a6ff85 0%, #22c55e 36%, #0b662b 72%, #032610 100%)',
    shard: '#6ee7b7',
    wave: 'rgba(110, 231, 183, 0.55)',
  },
  yellow: {
    bg: 'radial-gradient(circle at 50% 48%, #fff9a6 0%, #f59e0b 38%, #a14403 74%, #471900 100%)',
    shard: '#fde047',
    wave: 'rgba(253, 224, 71, 0.55)',
  },
};

const ACCENT_RING: Record<CardColor, string> = {
  red: 'rgba(240, 72, 25, 0.28)',
  blue: 'rgba(29, 140, 248, 0.28)',
  green: 'rgba(34, 197, 94, 0.28)',
  yellow: 'rgba(245, 158, 11, 0.28)',
};

const DARK_ARENA_THEMES: Record<CardColor, { bg: string; shard: string; wave: string }> = {
  red: {
    bg: 'radial-gradient(circle at 50% 48%, #f472b6 0%, #9d174d 34%, #3b0a27 72%, #13030d 100%)',
    shard: '#f472b6',
    wave: 'rgba(244, 114, 182, 0.5)',
  },
  blue: {
    bg: 'radial-gradient(circle at 50% 48%, #5eead4 0%, #0f766e 34%, #042f2e 72%, #021212 100%)',
    shard: '#2dd4bf',
    wave: 'rgba(45, 212, 191, 0.5)',
  },
  green: {
    bg: 'radial-gradient(circle at 50% 48%, #c084fc 0%, #6d28d9 34%, #2e1065 72%, #0d041f 100%)',
    shard: '#c084fc',
    wave: 'rgba(192, 132, 252, 0.5)',
  },
  yellow: {
    bg: 'radial-gradient(circle at 50% 48%, #fb923c 0%, #c2410c 36%, #431407 74%, #170602 100%)',
    shard: '#fb923c',
    wave: 'rgba(251, 146, 60, 0.5)',
  },
};

export function ArenaBackdrop({
  activeColor = 'red',
  darkSide = false,
}: ArenaBackdropProps) {
  const { arenaTheme } = usePreferences();
  const palette = darkSide ? DARK_ARENA_THEMES : ARENA_THEMES;
  const theme = palette[activeColor] ?? palette.red;
  const [waveKey, setWaveKey] = useState(0);

  useEffect(() => {
    setWaveKey((k) => k + 1);
  }, [activeColor]);

  useEffect(() => {
    let edgeHex = '#520403';
    if (arenaTheme === 'velvet') edgeHex = '#0a060f';
    else if (arenaTheme === 'emerald') edgeHex = '#03150c';
    else if (arenaTheme === 'midnight') edgeHex = '#05070e';
    else if (darkSide) {
      edgeHex =
        activeColor === 'blue'
          ? '#021212'
          : activeColor === 'green'
            ? '#0d041f'
            : activeColor === 'yellow'
              ? '#170602'
              : '#13030d';
    } else {
      edgeHex =
        activeColor === 'blue'
          ? '#041038'
          : activeColor === 'green'
            ? '#032610'
            : activeColor === 'yellow'
              ? '#471900'
              : '#520403';
    }
    document.documentElement.style.backgroundColor = edgeHex;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', edgeHex);
    return () => {
      document.documentElement.style.backgroundColor = '#520403';
    };
  }, [arenaTheme, activeColor, darkSide]);

  if (arenaTheme === 'velvet') {
    return (
      <div
        className="full-bleed-backdrop pointer-events-none -z-10 overflow-hidden bg-[#0a060f]"
        aria-hidden="true"
      >
        <div
          className="absolute inset-0 transition-[background] duration-500"
          style={{
            background:
              'radial-gradient(ellipse 92% 72% at 50% 42%, #4a152c 0%, #240c1b 44%, #100814 78%, #0a060f 100%)',
          }}
        />
        <div
          className="absolute inset-0 transition-[background] duration-500"
          style={{
            background:
              'radial-gradient(ellipse 68% 42% at 50% 6%, rgba(255, 200, 92, 0.22) 0%, rgba(217, 119, 6, 0.08) 42%, transparent 74%)',
          }}
        />
        <div
          className="absolute inset-0 transition-[background] duration-500"
          style={{
            background: `radial-gradient(circle at 50% 48%, ${ACCENT_RING[activeColor]} 0%, transparent 54%)`,
          }}
        />
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full opacity-25 mix-blend-screen"
        >
          <g fill="#f5c451">
            <polygon points="720,440 160,0 440,0" fillOpacity="0.12" />
            <polygon points="720,440 620,0 820,0" fillOpacity="0.16" />
            <polygon points="720,440 1000,0 1280,0" fillOpacity="0.12" />
            <polygon points="720,440 1440,180 1440,520" fillOpacity="0.08" />
            <polygon points="720,440 1060,900 1380,900" fillOpacity="0.1" />
            <polygon points="720,440 60,900 380,900" fillOpacity="0.1" />
            <polygon points="720,440 0,520 0,180" fillOpacity="0.08" />
          </g>
          <g stroke="#f5c451" strokeOpacity="0.14" strokeWidth="1.25" fill="none">
            <circle cx="720" cy="440" r="240" />
            <circle cx="720" cy="440" r="390" />
            <polygon points="720,120 1040,440 720,760 400,440" />
          </g>
        </svg>
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, transparent 52%, rgba(0, 0, 0, 0.52) 100%)',
          }}
        />
      </div>
    );
  }

  if (arenaTheme === 'emerald') {
    return (
      <div
        className="full-bleed-backdrop pointer-events-none -z-10 overflow-hidden transition-colors duration-500"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, #196b42 0%, #0e4a2d 48%, #072919 85%, #03150c 100%)',
        }}
        aria-hidden="true"
      >
        <div
          className="absolute inset-0 opacity-70 transition-[background] duration-500"
          style={{
            background: `radial-gradient(circle at 50% 48%, ${ACCENT_RING[activeColor]} 0%, transparent 56%)`,
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, transparent 52%, rgba(0, 0, 0, 0.55) 100%)',
          }}
        />
      </div>
    );
  }

  if (arenaTheme === 'midnight') {
    return (
      <div
        className="full-bleed-backdrop pointer-events-none -z-10 overflow-hidden transition-colors duration-500"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, #161d36 0%, #0c1020 55%, #05070e 100%)',
        }}
        aria-hidden="true"
      >
        <div
          className="absolute inset-0 transition-[background] duration-500"
          style={{
            background: `radial-gradient(circle at 50% 48%, ${ACCENT_RING[activeColor]} 0%, transparent 52%)`,
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, transparent 55%, rgba(0, 0, 0, 0.65) 100%)',
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="full-bleed-backdrop pointer-events-none -z-10 overflow-hidden transition-[background] duration-500 ease-out"
      style={{ background: theme.bg }}
      aria-hidden="true"
    >
      {/* Color-shift radial pulse wave */}
      {waveKey > 1 && (
        <div
          key={waveKey}
          className="animate-color-wave absolute top-1/2 left-1/2 h-[65vmax] w-[65vmax] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            background: `radial-gradient(circle, ${theme.wave} 0%, transparent 70%)`,
          }}
        />
      )}

      {/* Faceted Low-Poly Crystal Rays */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full opacity-35 mix-blend-overlay"
      >
        <g fill="white">
          <polygon points="720,440 0,0 280,0" fillOpacity="0.16" />
          <polygon points="720,440 280,0 590,0" fillOpacity="0.06" />
          <polygon points="720,440 590,0 860,0" fillOpacity="0.22" />
          <polygon points="720,440 860,0 1180,0" fillOpacity="0.08" />
          <polygon points="720,440 1180,0 1440,0" fillOpacity="0.18" />
          <polygon points="720,440 1440,0 1440,340" fillOpacity="0.1" />
          <polygon points="720,440 1440,340 1440,680" fillOpacity="0.2" />
          <polygon points="720,440 1440,680 1440,900" fillOpacity="0.07" />
          <polygon points="720,440 1440,900 1040,900" fillOpacity="0.17" />
          <polygon points="720,440 1040,900 680,900" fillOpacity="0.06" />
          <polygon points="720,440 680,900 320,900" fillOpacity="0.18" />
          <polygon points="720,440 320,900 0,900" fillOpacity="0.09" />
          <polygon points="720,440 0,900 0,540" fillOpacity="0.19" />
          <polygon points="720,440 0,540 0,210" fillOpacity="0.07" />
          <polygon points="720,440 0,210 0,0" fillOpacity="0.13" />
        </g>

        {/* Ambient drifting geometric crystal shards */}
        <g fill={theme.shard} fillOpacity="0.28" className="animate-shard-a">
          <polygon points="90,140 160,95 190,175 110,205" />
          <polygon points="1260,725 1355,695 1385,790 1285,815" />
        </g>
        <g fill={theme.shard} fillOpacity="0.24" className="animate-shard-b">
          <polygon points="1290,120 1370,155 1335,235 1245,190" />
          <polygon points="145,730 225,705 210,795 120,785" />
        </g>
      </svg>

      {/* Soft dark vignette at outer screen perimeter */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, transparent 50%, rgba(0, 0, 0, 0.48) 100%)',
        }}
      />
    </div>
  );
}
