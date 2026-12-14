import { useState } from 'react';
import type { HandHistoryPoint, MatchTimelineEvent, SanitizedPlayerSeat } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';

interface MatchReplayChartProps {
  players: SanitizedPlayerSeat[];
  handHistory?: HandHistoryPoint[];
  timelineEvents?: MatchTimelineEvent[];
}

const LINE_COLORS = [
  '#ffbe3d',
  '#28d4f0',
  '#5de04c',
  '#f472b6',
  '#a78bfa',
  '#fb7185',
  '#fb923c',
  '#34d399',
];

export function MatchReplayChart({
  players,
  handHistory = [],
  timelineEvents = [],
}: MatchReplayChartProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<'chart' | 'timeline'>(() =>
    handHistory.length >= 2 ? 'chart' : 'timeline',
  );

  if (handHistory.length < 2 && timelineEvents.length === 0) return null;

  const w = 340;
  const h = 115;
  const padX = 24;
  const padY = 12;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  let maxCards = 7;
  for (const pt of handHistory) {
    for (const p of players) {
      const c = pt.counts[p.id] ?? 0;
      if (c > maxCards) maxCards = c;
    }
  }
  const nPts = Math.max(1, handHistory.length - 1);

  return (
    <div className="mt-4 rounded-2xl border border-white/15 bg-black/35 p-3 text-left">
      <div className="mb-2.5 grid grid-cols-2 gap-1 rounded-xl bg-black/50 p-1 text-xs font-bold">
        <button
          type="button"
          onClick={() => setTab('chart')}
          className={`rounded-lg py-1.5 transition-colors ${
            tab === 'chart' ? 'bg-[#28d4f0] text-[#0b0d12]' : 'text-slate-300'
          }`}
        >
          {t('replayTabChart')}
        </button>
        <button
          type="button"
          onClick={() => setTab('timeline')}
          className={`rounded-lg py-1.5 transition-colors ${
            tab === 'timeline' ? 'bg-[#ffbe3d] text-[#0b0d12]' : 'text-slate-300'
          }`}
        >
          {t('replayTabTimeline')}
        </button>
      </div>

      {tab === 'chart' ? (
        <div>
          <svg viewBox={`0 0 ${w} ${h}`} className="w-full overflow-visible">
            {[0, 0.5, 1].map((ratio) => {
              const y = padY + innerH * ratio;
              const val = Math.round(maxCards * (1 - ratio));
              return (
                <g key={ratio}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={w - padX}
                    y2={y}
                    stroke="rgba(255,255,255,0.12)"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padX - 4}
                    y={y + 3}
                    textAnchor="end"
                    fontSize="8"
                    fill="#94a3b8"
                  >
                    {val}
                  </text>
                </g>
              );
            })}
            {players.map((p, idx) => {
              const color = LINE_COLORS[idx % LINE_COLORS.length];
              const pts = handHistory
                .map((pt, i) => {
                  const x = padX + (i / nPts) * innerW;
                  const c = pt.counts[p.id] ?? 0;
                  const y = padY + innerH * (1 - c / maxCards);
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(' ');
              return (
                <polyline
                  key={p.id}
                  fill="none"
                  stroke={color}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={pts}
                />
              );
            })}
          </svg>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
            {players.map((p, idx) => (
              <div key={p.id} className="flex items-center gap-1 text-[10px] font-bold text-slate-200">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: LINE_COLORS[idx % LINE_COLORS.length] }}
                />
                <span className="max-w-[75px] truncate">{p.displayName}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
          {timelineEvents.length === 0 ? (
            <div className="py-4 text-center text-slate-400">{t('replayNoTimeline')}</div>
          ) : (
            timelineEvents.map((ev) => (
              <div key={ev.id} className="flex items-start gap-2 rounded-lg bg-white/5 px-2.5 py-1.5">
                <span className="shrink-0 rounded bg-[#ffbe3d]/20 px-1.5 py-0.5 text-[10px] font-black text-[#ffbe3d] tabular-nums">
                  {t('replayTurnLabel', { turn: ev.turn })}
                </span>
                <span className="text-slate-100">{t(`log_${ev.key}`, ev.params)}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
