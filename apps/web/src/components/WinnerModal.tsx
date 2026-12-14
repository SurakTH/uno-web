import { useState } from 'react';
import { Award, Crown, Download, RotateCcw, Trophy } from 'lucide-react';
import type {
  AchievementId,
  HandHistoryPoint,
  MatchAward,
  MatchHighlights,
  MatchTimelineEvent,
  RoundXpSummary,
  SanitizedPlayerSeat,
  SeriesTargetWins,
  TargetScore,
} from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { downloadVictoryCard, generateVictoryCardBlob } from '../lib/victoryCard.ts';
import { ACHIEVEMENTS_LIST } from './achievementsMeta.ts';
import { AvatarPortrait } from './AvatarPortrait.tsx';
import { MatchReplayChart } from './MatchReplayChart.tsx';

interface WinnerModalProps {
  open: boolean;
  winner: SanitizedPlayerSeat | undefined;
  winningTeam: 'A' | 'B' | null;
  lastRoundPoints: number;
  roundNumber: number;
  targetScore: TargetScore;
  seriesTargetWins?: SeriesTargetWins;
  teamScores: { A: number; B: number };
  teamSeriesWins?: { A: number; B: number };
  matchWinnerId: string | null;
  matchWinnerTeam: 'A' | 'B' | null;
  matchAwards?: MatchAward[];
  matchHighlights?: MatchHighlights | null;
  handHistory?: HandHistoryPoint[];
  timelineEvents?: MatchTimelineEvent[];
  myPredictionResult?: { correct: boolean; xpAwarded: number } | null;
  roundXp?: RoundXpSummary | null;
  newlyUnlocked?: AchievementId[];
  gameMode: 'ffa' | 'team2v2';
  players: SanitizedPlayerSeat[];
  isHost: boolean;
  onRematch: () => void;
  onBackLobby: () => void;
  onLeave: () => void;
}

const CONFETTI_COLORS = ['#ff3b30', '#38a3ff', '#5de04c', '#ffe23b', '#ffbe3d', '#ec4899'];

const AWARD_ICONS: Record<MatchAward['id'], string> = {
  award_villain: '😈',
  award_eagle: '🦅',
  award_combo: '⚡',
  award_comeback: '🔥',
  award_ninja: '🥷',
  award_detective: '🕵️',
};

export function WinnerModal({
  open,
  winner,
  winningTeam,
  lastRoundPoints,
  roundNumber,
  targetScore,
  seriesTargetWins = 0,
  teamScores,
  teamSeriesWins,
  matchWinnerId,
  matchWinnerTeam,
  matchAwards = [],
  matchHighlights = null,
  handHistory = [],
  timelineEvents = [],
  myPredictionResult = null,
  roundXp = null,
  newlyUnlocked = [],
  gameMode,
  players,
  isHost,
  onRematch,
  onBackLobby,
  onLeave,
}: WinnerModalProps) {
  const { t } = useI18n();
  const [exporting, setExporting] = useState(false);
  if (!open || !winner) return null;

  const handleExportCard = async () => {
    setExporting(true);
    try {
      const blob = await generateVictoryCardBlob({
        winnerName: winner.displayName,
        winnerAvatar: winner.avatar,
        modeLabel: gameMode === 'team2v2' ? '2v2 TEAM' : 'FREE FOR ALL',
        points: lastRoundPoints,
        players,
        targetScore,
        seriesTargetWins,
        awards: matchAwards,
        awardLabelFn: (id) => t(id),
        titleLabel: t('winnerTitle'),
      });
      downloadVictoryCard(blob, `uno-victory-${winner.displayName}.png`);
    } finally {
      setExporting(false);
    }
  };

  const isSeriesMode = seriesTargetWins === 2 || seriesTargetWins === 3;
  const bestOf = seriesTargetWins === 3 ? 5 : 3;
  const isMatchOver = (targetScore === 0 && !isSeriesMode) || Boolean(matchWinnerId || matchWinnerTeam);
  const sorted = [...players].sort((a, b) =>
    isSeriesMode
      ? (b.seriesWins ?? 0) - (a.seriesWins ?? 0)
      : targetScore > 0
        ? b.score - a.score
        : a.cardCount - b.cardCount,
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/75 p-4 backdrop-blur-sm">
      {/* Falling Confetti Shower */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {Array.from({ length: 24 }).map((_, i) => (
          <span
            key={i}
            className="animate-confetti absolute top-0 h-3 w-2 rounded-xs"
            style={{
              left: `${(i * 4.2) % 100}%`,
              backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
              animationDelay: `${(i % 7) * 0.3}s`,
              animationDuration: `${2.1 + (i % 4) * 0.35}s`,
            }}
          />
        ))}
      </div>

      <div className="relative z-10 max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl border-2 border-white/35 bg-[#10131e]/95 p-6 text-center shadow-2xl">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-white/80 bg-gradient-to-br from-[#ffbe3d] to-[#f97316] text-[#0b0d12] shadow-lg">
          {isMatchOver && targetScore > 0 ? <Crown className="h-8 w-8" /> : <Trophy className="h-8 w-8" />}
        </div>

        {(targetScore > 0 || isSeriesMode) && (
          <div className="mb-1 text-xs font-bold text-[#28d4f0]">
            {isSeriesMode && isMatchOver
              ? t('seriesChampionTitle', { bestOf })
              : isMatchOver
                ? t('matchChampion')
                : `${t('roundLabel', { round: roundNumber })}${
                    isSeriesMode && teamSeriesWins && gameMode === 'team2v2'
                      ? ` • ${teamSeriesWins.A}–${teamSeriesWins.B}`
                      : ''
                  }`}
          </div>
        )}

        <h2 className="font-display text-2xl font-black text-white">
          {gameMode === 'team2v2' && winningTeam
            ? `${winningTeam === 'A' ? t('teamA') : t('teamB')} ${t('winnerTitle')}`
            : t('winnerTitle')}
        </h2>
        <p className="mt-1 text-base font-semibold text-[#ffbe3d]">
          {t('winnerSubtitle', { name: winner.displayName })}
        </p>

        {lastRoundPoints > 0 && (
          <div className="mt-2 inline-block rounded-full bg-emerald-500/20 px-3 py-0.5 font-display text-xs font-black text-emerald-300 tabular-nums">
            {t('pointsEarned', { pts: lastRoundPoints })}
          </div>
        )}

        {/* 2v2 Team Score Summary */}
        {gameMode === 'team2v2' && targetScore > 0 && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-2xl border border-[#28d4f0]/40 bg-[#28d4f0]/10 p-2.5">
              <div className="text-xs font-bold text-[#28d4f0]">{t('teamA')}</div>
              <div className="font-display text-xl font-black text-white tabular-nums">
                {teamScores.A} / {targetScore}
              </div>
            </div>
            <div className="rounded-2xl border border-[#ffbe3d]/40 bg-[#ffbe3d]/10 p-2.5">
              <div className="text-xs font-bold text-[#ffbe3d]">{t('teamB')}</div>
              <div className="font-display text-xl font-black text-white tabular-nums">
                {teamScores.B} / {targetScore}
              </div>
            </div>
          </div>
        )}

        <div className="mt-4 space-y-2 text-left">
          {sorted.map((p, idx) => {
            const pct = targetScore > 0 ? Math.min(100, Math.round((p.score / targetScore) * 100)) : 0;
            return (
              <div
                key={p.id}
                className={`rounded-2xl px-3.5 py-2 ${
                  p.id === winner.id || (gameMode === 'team2v2' && p.team === winningTeam)
                    ? 'border-2 border-[#ffbe3d] bg-[#ffbe3d]/15'
                    : 'border border-white/10 bg-white/5'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="tabular-nums text-sm font-black text-slate-300">#{idx + 1}</span>
                    <AvatarPortrait avatar={p.avatar} size="xs" />
                    <span className="font-bold text-white">{p.displayName}</span>
                    {p.wins > 0 && (
                      <span className="rounded bg-[#ffbe3d]/20 px-1.5 py-0.5 text-[10px] font-black text-[#ffbe3d] tabular-nums">
                        🏆 {p.wins}
                      </span>
                    )}
                  </div>
                  <span className="tabular-nums rounded-lg bg-white px-2 py-0.5 text-xs font-black text-[#0b0d12]">
                    {isSeriesMode
                      ? `${p.seriesWins ?? 0} / ${seriesTargetWins}`
                      : targetScore > 0
                        ? `${p.score} / ${targetScore}`
                        : t('cardsLeft', { count: p.cardCount })}
                  </span>
                </div>
                {targetScore > 0 && gameMode === 'ffa' && (
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-gradient-to-r from-[#ffbe3d] to-[#f97316]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Newly Unlocked Achievements Banner */}
        {newlyUnlocked.length > 0 && (
          <div className="mt-4 rounded-2xl border-2 border-[#ffbe3d] bg-[#ffbe3d]/15 p-3 text-left">
            <div className="mb-1.5 flex items-center gap-1.5 font-display text-xs font-black text-[#ffbe3d]">
              <Award className="h-4 w-4" />
              <span>{t('newAchievementsTitle')}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ACHIEVEMENTS_LIST.filter((a) => newlyUnlocked.includes(a.id)).map((a) => (
                <span
                  key={a.id}
                  className="rounded-lg bg-black/50 px-2 py-1 text-xs font-bold text-white"
                >
                  {a.icon} {t(a.titleKey)}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Match Highlights Summary */}
        {matchHighlights && (
          <div className="mt-4 text-left">
            <div className="mb-2 text-xs font-bold text-[#ffbe3d]">{t('matchHighlightsTitle')}</div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-white/10 bg-white/5 px-2 py-2">
                <div className="text-[10px] font-semibold text-slate-400">{t('hlDuration')}</div>
                <div className="font-display text-sm font-black text-white tabular-nums">
                  {Math.floor(matchHighlights.durationSec / 60)}:
                  {String(matchHighlights.durationSec % 60).padStart(2, '0')}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 px-2 py-2">
                <div className="text-[10px] font-semibold text-slate-400">{t('hlTurns')}</div>
                <div className="font-display text-sm font-black text-white tabular-nums">
                  {matchHighlights.totalTurns}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 px-2 py-2">
                <div className="text-[10px] font-semibold text-slate-400">{t('hlActions')}</div>
                <div className="font-display text-sm font-black text-[#28d4f0] tabular-nums">
                  {matchHighlights.actionCardsPlayed}
                </div>
              </div>
            </div>
            {(matchHighlights.biggestDrawHit || matchHighlights.comebackPeak) && (
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {matchHighlights.biggestDrawHit && (
                  <div className="rounded-xl border border-red-400/25 bg-red-500/10 px-3 py-1.5 text-xs">
                    <span className="font-bold text-red-300">💥 {t('hlBiggestHit')}: </span>
                    <span className="font-black text-white">
                      {matchHighlights.biggestDrawHit.victimName} (+{matchHighlights.biggestDrawHit.count})
                    </span>
                  </div>
                )}
                {matchHighlights.comebackPeak && (
                  <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-1.5 text-xs">
                    <span className="font-bold text-amber-300">🔥 {t('hlComeback')}: </span>
                    <span className="font-black text-white">
                      {t('hlCardsUnit', { count: matchHighlights.comebackPeak.maxHand })}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Round XP & Level Up Banner */}
        {roundXp && (
          <div className="mt-4 rounded-2xl border border-[#28d4f0]/40 bg-[#28d4f0]/10 p-3 text-left">
            <div className="flex items-center justify-between text-xs font-black">
              <span className="text-[#28d4f0]">
                {roundXp.leveledUp
                  ? t('levelUpBanner', { level: roundXp.newLevel })
                  : t('xpLevelLabel', { level: roundXp.newLevel })}
              </span>
              <span className="rounded-lg bg-[#28d4f0]/20 px-2 py-0.5 text-[#28d4f0] tabular-nums">
                {t('roundXpEarned', { xp: roundXp.xpGained })}
              </span>
            </div>
            {roundXp.completedQuestIds.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {roundXp.completedQuestIds.map((qid) => (
                  <span
                    key={qid}
                    className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300"
                  >
                    ✅ {t(`quest_${qid}`)}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Spectator Prediction Result */}
        {myPredictionResult && (
          <div
            className={`mt-4 rounded-2xl border p-3 text-xs font-bold ${
              myPredictionResult.correct
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                : 'border-white/15 bg-white/5 text-slate-300'
            }`}
          >
            {myPredictionResult.correct
              ? t('spectatorPredictCorrect', { name: winner.displayName, xp: myPredictionResult.xpAwarded })
              : t('spectatorPredictWrong')}
          </div>
        )}

        {/* Match Replay Chart & Turning Points */}
        <MatchReplayChart
          players={players}
          handHistory={handHistory}
          timelineEvents={timelineEvents}
        />

        {/* Fun Post-Match Awards */}
        {matchAwards.length > 0 && (
          <div className="mt-4 text-left">
            <div className="mb-2 text-xs font-bold text-[#28d4f0]">{t('matchAwardsTitle')}</div>
            <div className="grid grid-cols-2 gap-2">
              {matchAwards.map((aw) => (
                <div
                  key={`${aw.id}_${aw.playerId}`}
                  className="flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-2.5 py-2"
                >
                  <span className="text-xl">{AWARD_ICONS[aw.id]}</span>
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-black text-[#ffbe3d]">
                      {t(aw.id)}
                    </div>
                    <div className="truncate text-xs font-bold text-white">
                      {aw.playerName}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportCard()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#28d4f0]/60 bg-[#28d4f0]/15 py-2.5 text-sm font-bold text-[#28d4f0] transition-colors hover:bg-[#28d4f0]/25 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>{t('saveVictoryCardBtn')}</span>
          </button>

          {isHost ? (
            <>
              <button
                type="button"
                onClick={onRematch}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] py-3 font-display text-base font-black text-[#0b0d12] shadow-lg transition-transform hover:scale-[1.02]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>
                  {isMatchOver
                    ? targetScore > 0 || isSeriesMode
                      ? t('newMatchBtn')
                      : t('rematchBtn')
                    : isSeriesMode
                      ? t('nextSeriesRoundBtn')
                      : t('nextRoundBtn')}
                </span>
              </button>
              <button
                type="button"
                onClick={onBackLobby}
                className="w-full rounded-xl border border-white/25 bg-white/10 py-2.5 text-sm font-bold text-white hover:border-[#ffbe3d]"
              >
                {t('backLobbyBtn')}
              </button>
            </>
          ) : (
            <div className="rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm text-slate-300">
              {t('waitingHost')}
            </div>
          )}

          <button
            type="button"
            onClick={onLeave}
            className="w-full rounded-xl py-2 text-sm text-slate-300 hover:text-white"
          >
            {t('leaveRoom')}
          </button>
        </div>
      </div>
    </div>
  );
}
