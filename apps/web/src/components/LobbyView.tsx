import { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Globe,
  Link2,
  Lock,
  LogOut,
  MessageSquare,
  Play,
  QrCode,
  Shuffle,
  Sliders,
  Sparkles,
  Trash2,
  Trophy,
  XOctagon,
} from 'lucide-react';
import type { BotDifficulty, HouseRules, SanitizedRoomState } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { ArenaBackdrop } from './ArenaBackdrop.tsx';
import { AvatarPortrait } from './AvatarPortrait.tsx';
import { ChatAndEmotes } from './ChatAndEmotes.tsx';
import { QrModal } from './QrModal.tsx';

interface LobbyViewProps {
  room: SanitizedRoomState;
  onUpdateRules: (rules: Partial<HouseRules>) => Promise<void>;
  onUpdateVisibility: (isPublic: boolean) => Promise<void>;
  onUpdateName: (name: string) => Promise<void>;
  onShuffleSeats: () => Promise<void>;
  onTransferHost: (targetId: string) => Promise<void>;
  onAddBot: (difficulty: BotDifficulty) => Promise<void>;
  onUpdateBotDifficulty: (targetId: string, difficulty: BotDifficulty) => Promise<void>;
  onRemovePlayer: (targetId: string) => Promise<void>;
  onStartGame: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  onCloseRoom: () => Promise<void>;
  onSendChat: (text: string) => Promise<void>;
}

export function LobbyView({
  room,
  onUpdateRules,
  onUpdateVisibility,
  onUpdateName,
  onShuffleSeats,
  onTransferHost,
  onAddBot,
  onUpdateBotDifficulty,
  onRemovePlayer,
  onStartGame,
  onLeaveRoom,
  onCloseRoom,
  onSendChat,
}: LobbyViewProps) {
  const { t } = useI18n();
  const [copiedMode, setCopiedMode] = useState<'code' | 'link' | null>(null);
  const [botDiff, setBotDiff] = useState<BotDifficulty>('medium');
  const [qrOpen, setQrOpen] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [rightTab, setRightTab] = useState<'mode' | 'rules' | 'chat'>('mode');
  const [editingName, setEditingName] = useState(room.name);
  const [error, setError] = useState<string | null>(null);

  const me = room.players.find((p) => p.id === room.myPlayerId);
  const isHost = Boolean(me?.isHost);

  const copyText = async (text: string, mode: 'code' | 'link') => {
    await navigator.clipboard.writeText(text).catch(() => undefined);
    setCopiedMode(mode);
    setTimeout(() => setCopiedMode(null), 1800);
  };

  const inviteUrl = `${window.location.origin}/room/${room.code}`;

  const toggleRule = (
    key: keyof Pick<
      HouseRules,
      | 'noMercyMode'
      | 'chaosMode'
      | 'multiPlayNumbers'
      | 'jumpIn'
      | 'stackDraw2'
      | 'stackDraw4'
      | 'drawUntilPlayable'
      | 'sevenZeroSwap'
      | 'allowAutoPlay'
    >,
  ) => {
    if (!isHost) return;
    void onUpdateRules({ [key]: !room.rules[key] });
  };

  const applyPreset = (preset: 'classic' | 'nomercy' | 'chaos' | 'blitz') => {
    if (!isHost) return;
    if (preset === 'classic') {
      void onUpdateRules({
        noMercyMode: false,
        stackDraw2: true,
        stackDraw4: false,
        drawUntilPlayable: false,
        sevenZeroSwap: false,
        multiPlayNumbers: false,
        jumpIn: false,
        chaosMode: false,
        startingHandSize: 7,
        botSpeed: 'normal',
        turnTimerSeconds: 30,
      });
    } else if (preset === 'nomercy') {
      void onUpdateRules({
        noMercyMode: true,
        stackDraw2: true,
        stackDraw4: true,
        drawUntilPlayable: false,
        sevenZeroSwap: true,
        multiPlayNumbers: true,
        jumpIn: false,
        chaosMode: false,
        startingHandSize: 7,
        botSpeed: 'normal',
        turnTimerSeconds: 30,
      });
    } else if (preset === 'chaos') {
      void onUpdateRules({
        noMercyMode: false,
        stackDraw2: true,
        stackDraw4: true,
        drawUntilPlayable: false,
        sevenZeroSwap: true,
        multiPlayNumbers: true,
        jumpIn: true,
        chaosMode: true,
        startingHandSize: 7,
        botSpeed: 'normal',
        turnTimerSeconds: 30,
      });
    } else {
      void onUpdateRules({
        noMercyMode: false,
        stackDraw2: true,
        stackDraw4: true,
        multiPlayNumbers: true,
        jumpIn: true,
        chaosMode: false,
        startingHandSize: 5,
        botSpeed: 'fast',
        turnTimerSeconds: 15,
      });
    }
  };

  const ruleToggleItems = [
    ['noMercyMode', 'ruleNoMercy', 'ruleNoMercyDesc'],
    ['chaosMode', 'ruleChaosMode', 'ruleChaosModeDesc'],
    ['multiPlayNumbers', 'ruleMultiPlay', 'ruleMultiPlayDesc'],
    ['jumpIn', 'ruleJumpIn', 'ruleJumpInDesc'],
    ['stackDraw2', 'ruleStack2', 'ruleStack2Desc'],
    ['stackDraw4', 'ruleStack4', 'ruleStack4Desc'],
    ['drawUntilPlayable', 'ruleDrawUntil', 'ruleDrawUntilDesc'],
    ['sevenZeroSwap', 'ruleSevenZero', 'ruleSevenZeroDesc'],
    ['allowAutoPlay', 'ruleAllowAutoPlay', 'ruleAllowAutoPlayDesc'],
  ] as const;

  const activeRuleCount = ruleToggleItems.filter(([k]) => room.rules[k]).length;
  const team2v2Blocked = room.rules.gameMode === 'team2v2' && room.players.length !== 4;

  const activeBadges: string[] = [];
  if (room.rules.gameMode === 'team2v2') activeBadges.push('2v2');
  if (room.rules.noMercyMode) activeBadges.push('No Mercy');
  if (room.rules.chaosMode) activeBadges.push('Chaos');
  if (room.rules.multiPlayNumbers) activeBadges.push('Combo');
  if (room.rules.jumpIn) activeBadges.push('Jump-In');
  activeBadges.push(`${room.rules.startingHandSize} Cards`);

  return (
    <>
      <ArenaBackdrop activeColor="red" />
      <main className="mx-auto max-w-6xl px-4 py-5">
        {/* Compact Room Header */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-white/25 bg-[#10131e]/88 px-5 py-4 shadow-2xl backdrop-blur-xl">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {isHost ? (
                <input
                  type="text"
                  maxLength={32}
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  onBlur={() => {
                    if (editingName.trim() && editingName.trim() !== room.name) {
                      void onUpdateName(editingName.trim());
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                  className="rounded-xl border border-white/20 bg-black/45 px-3 py-1 font-display text-base font-black text-white outline-none focus:border-[#ffbe3d]"
                />
              ) : (
                <span className="font-display text-lg font-black text-white">{room.name}</span>
              )}

              <span className="font-display tabular-nums rounded-lg bg-[#ffbe3d]/15 px-2.5 py-0.5 text-sm font-black tracking-widest text-[#ffbe3d]">
                #{room.code}
              </span>

              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold ${
                  room.isPublic
                    ? 'bg-[#28d4f0]/20 text-[#28d4f0]'
                    : 'bg-[#ffbe3d]/20 text-[#ffbe3d]'
                }`}
              >
                {room.isPublic ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                {room.isPublic ? t('publicBadge') : t('privateBadge')}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => copyText(room.code, 'code')}
                className="flex items-center gap-1 rounded-xl border border-white/20 bg-black/45 px-2.5 py-1 text-xs font-bold text-white hover:border-[#ffbe3d]"
              >
                {copiedMode === 'code' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                <span>{copiedMode === 'code' ? t('copied') : t('copyCode')}</span>
              </button>
              <button
                type="button"
                onClick={() => copyText(inviteUrl, 'link')}
                className="flex items-center gap-1 rounded-xl border border-white/20 bg-black/45 px-2.5 py-1 text-xs font-bold text-white hover:border-[#ffbe3d]"
              >
                {copiedMode === 'link' ? <Check className="h-3 w-3 text-emerald-400" /> : <Link2 className="h-3 w-3" />}
                <span>{copiedMode === 'link' ? t('copied') : t('copyLink')}</span>
              </button>
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="flex items-center gap-1 rounded-xl border border-white/20 bg-black/45 px-2.5 py-1 text-xs font-bold text-white hover:border-[#28d4f0]"
              >
                <QrCode className="h-3 w-3 text-[#28d4f0]" />
                <span>{t('qrBtn')}</span>
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={() => void onUpdateVisibility(!room.isPublic)}
                  className="flex items-center gap-1 rounded-xl border border-white/20 bg-black/45 px-2.5 py-1 text-xs font-bold text-white hover:border-[#28d4f0]"
                >
                  {room.isPublic ? <Globe className="h-3 w-3 text-[#28d4f0]" /> : <Lock className="h-3 w-3 text-[#ffbe3d]" />}
                  <span>{room.isPublic ? t('publicRoom') : t('privateRoom')}</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isHost && (
              <button
                type="button"
                onClick={() => setConfirmCloseOpen(true)}
                className="flex items-center gap-1.5 rounded-xl border border-red-400/50 bg-red-500/15 px-3 py-2 text-xs font-bold text-red-200 transition-colors hover:bg-red-500/30"
              >
                <XOctagon className="h-4 w-4" />
                <span>{t('closeRoomBtn')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLeaveRoom}
              className="flex items-center gap-1.5 rounded-xl border border-white/25 bg-black/45 px-3.5 py-2 text-xs font-bold text-slate-200 transition-colors hover:border-red-400 hover:text-red-200"
            >
              <LogOut className="h-4 w-4" />
              <span>{t('leaveRoom')}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-400/50 bg-[#1f0b0d]/90 px-4 py-2.5 text-sm font-bold text-red-200">
            {error}
          </div>
        )}

        {/* Balanced 2-Column Lobby Workspace */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Players & Start CTA */}
          <section className="flex flex-col justify-between space-y-4 rounded-3xl border-2 border-white/25 bg-[#10131e]/88 p-5 shadow-2xl backdrop-blur-xl lg:col-span-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-lg font-black text-white tabular-nums">
                    {t('playersTitle', { count: room.players.length })}
                  </h2>
                  {isHost && room.players.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => void onShuffleSeats()}
                      className="flex items-center gap-1 rounded-xl border border-white/20 bg-black/45 px-2.5 py-1 text-xs font-bold text-slate-200 hover:border-[#ffbe3d]"
                    >
                      <Shuffle className="h-3 w-3" />
                      <span>{t('shuffleSeats')}</span>
                    </button>
                  )}
                </div>

                {isHost && room.players.length < 8 && (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={botDiff}
                      onChange={(e) => setBotDiff(e.target.value as BotDifficulty)}
                      className="rounded-xl border border-white/20 bg-black/50 px-2 py-1.5 text-xs font-semibold text-white outline-none focus:border-[#ffbe3d]"
                    >
                      <option value="easy">{t('diffEasy')}</option>
                      <option value="medium">{t('diffMedium')}</option>
                      <option value="hard">{t('diffHard')}</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => void onAddBot(botDiff)}
                      className="flex items-center gap-1 rounded-xl border border-white bg-gradient-to-r from-[#28d4f0] to-[#0284c7] px-3 py-1.5 font-display text-xs font-black text-white shadow transition-transform hover:scale-105"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      <span>{t('addBotBtn')}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Players Grid */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                {room.players.map((player, idx) => {
                  const teamLabel =
                    room.rules.gameMode === 'team2v2' ? (idx % 2 === 0 ? 'A' : 'B') : null;
                  return (
                    <div
                      key={player.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/5 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <AvatarPortrait avatar={player.avatar} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="truncate text-sm font-bold text-white">
                              {player.displayName}
                            </span>
                            {player.id === room.myPlayerId && (
                              <span className="text-[11px] font-bold text-[#ffbe3d]">
                                ({t('youTag')})
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#28d4f0]">
                            <span>
                              {player.isHost ? t('hostTag') : player.isBot ? t('botTag') : ''}
                            </span>
                            {teamLabel && (
                              <span
                                className={`rounded px-1 text-[10px] font-black ${
                                  teamLabel === 'A'
                                    ? 'bg-[#28d4f0]/25 text-[#28d4f0]'
                                    : 'bg-[#f97316]/25 text-[#ffbe3d]'
                                }`}
                              >
                                {teamLabel === 'A' ? t('teamA') : t('teamB')}
                              </span>
                            )}
                            {player.wins > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[#ffbe3d] tabular-nums">
                                <Trophy className="h-3 w-3" />
                                {player.wins}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {player.isBot && isHost && (
                          <select
                            value={player.botDifficulty ?? 'medium'}
                            onChange={(e) =>
                              void onUpdateBotDifficulty(player.id, e.target.value as BotDifficulty)
                            }
                            className="rounded-lg border border-white/20 bg-black/50 px-1 py-0.5 text-[11px] font-semibold text-white"
                          >
                            <option value="easy">{t('diffEasy')}</option>
                            <option value="medium">{t('diffMedium')}</option>
                            <option value="hard">{t('diffHard')}</option>
                          </select>
                        )}
                        {isHost && !player.isBot && player.id !== room.myPlayerId && (
                          <button
                            type="button"
                            onClick={() => void onTransferHost(player.id)}
                            title={t('transferHost')}
                            className="rounded-lg p-1 text-slate-300 hover:bg-[#ffbe3d]/20 hover:text-[#ffbe3d]"
                          >
                            <Crown className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {isHost && player.id !== room.myPlayerId && (
                          <button
                            type="button"
                            onClick={() => void onRemovePlayer(player.id)}
                            title={t('kickBtn')}
                            className="rounded-lg p-1 text-slate-300 hover:bg-red-500/25 hover:text-red-200"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 pt-2">
              {/* Active Rules Summary Strip */}
              <div className="flex flex-wrap gap-1.5">
                {activeBadges.map((b) => (
                  <span
                    key={b}
                    className="rounded-lg border border-white/15 bg-black/40 px-2 py-0.5 text-[11px] font-bold text-[#ffbe3d]"
                  >
                    {b}
                  </span>
                ))}
              </div>

              {isHost ? (
                <button
                  type="button"
                  disabled={room.players.length < 2 || team2v2Blocked}
                  onClick={async () => {
                    setError(null);
                    try {
                      await onStartGame();
                    } catch (err) {
                      setError(t((err as Error).message));
                    }
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] py-3.5 font-display text-lg font-black text-[#0b0d12] shadow-xl transition-transform hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Play className="h-5 w-5 fill-current" />
                  <span>
                    {team2v2Blocked
                      ? t('TEAM_2V2_REQUIRES_4')
                      : room.players.length < 2
                        ? t('needTwoPlayers')
                        : t('startGameBtn')}
                  </span>
                </button>
              ) : (
                <div className="rounded-2xl border border-white/15 bg-black/40 py-3 text-center text-sm font-semibold text-slate-300">
                  {t('waitingHost')}
                </div>
              )}
            </div>
          </section>

          {/* Right: Clean 3-Tab Settings & Chat */}
          <section className="rounded-3xl border-2 border-white/25 bg-[#10131e]/88 p-5 shadow-2xl backdrop-blur-xl lg:col-span-6">
            <div className="mb-4 grid grid-cols-3 gap-1 rounded-2xl border border-white/15 bg-black/45 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setRightTab('mode')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 transition-colors ${
                  rightTab === 'mode'
                    ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{t('lobbyTabMode')}</span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab('rules')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 transition-colors ${
                  rightTab === 'rules'
                    ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sliders className="h-3.5 w-3.5" />
                <span>
                  {t('lobbyTabRules')} ({activeRuleCount})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab('chat')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 transition-colors ${
                  rightTab === 'chat'
                    ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>{t('chatTab')}</span>
              </button>
            </div>

            {rightTab === 'mode' && (
              <div className="space-y-3">
                {/* 4 Quick Presets */}
                {isHost && (
                  <div className="rounded-2xl border border-white/15 bg-black/35 p-3">
                    <div className="mb-2 text-xs font-bold text-slate-300">{t('presetsLabel')}</div>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      <button
                        type="button"
                        onClick={() => applyPreset('classic')}
                        className="rounded-xl bg-white/10 py-1.5 text-xs font-bold text-white hover:bg-[#ffbe3d] hover:text-[#0b0d12]"
                      >
                        {t('presetClassic')}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('nomercy')}
                        className="rounded-xl bg-red-500/25 py-1.5 text-xs font-bold text-red-200 hover:bg-red-500 hover:text-white"
                      >
                        {t('presetNoMercy')}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('chaos')}
                        className="rounded-xl bg-purple-500/25 py-1.5 text-xs font-bold text-purple-200 hover:bg-purple-500 hover:text-white"
                      >
                        {t('presetChaos')}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('blitz')}
                        className="rounded-xl bg-[#28d4f0]/20 py-1.5 text-xs font-bold text-[#28d4f0] hover:bg-[#28d4f0] hover:text-[#0b0d12]"
                      >
                        {t('presetBlitz')}
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  {/* Game Mode */}
                  <div className="rounded-2xl border border-white/15 bg-white/5 p-3">
                    <div className="mb-2 text-xs font-bold text-white">{t('gameModeLabel')}</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['ffa', 'modeFfa'],
                          ['team2v2', 'modeTeam2v2'],
                        ] as const
                      ).map(([mode, labelKey]) => (
                        <button
                          key={mode}
                          type="button"
                          disabled={!isHost}
                          onClick={() => void onUpdateRules({ gameMode: mode })}
                          className={`rounded-xl py-1.5 text-xs font-bold transition-colors ${
                            room.rules.gameMode === mode
                              ? 'bg-[#28d4f0] text-[#0b0d12]'
                              : 'bg-black/45 text-slate-300 hover:text-white'
                          }`}
                        >
                          {t(labelKey)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Starting Hand Size */}
                  <div className="rounded-2xl border border-white/15 bg-white/5 p-3">
                    <div className="mb-2 text-xs font-bold text-white">{t('startingHandLabel')}</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([5, 7, 10] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          disabled={!isHost}
                          onClick={() => void onUpdateRules({ startingHandSize: cnt })}
                          className={`tabular-nums rounded-xl py-1.5 text-xs font-bold transition-colors ${
                            room.rules.startingHandSize === cnt
                              ? 'bg-[#ffbe3d] text-[#0b0d12]'
                              : 'bg-black/45 text-slate-300 hover:text-white'
                          }`}
                        >
                          {cnt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Target Score */}
                <div className="rounded-2xl border border-white/15 bg-white/5 p-3">
                  <div className="mb-2 text-xs font-bold text-white">{t('targetScoreLabel')}</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([0, 200, 500] as const).map((pts) => (
                      <button
                        key={pts}
                        type="button"
                        disabled={!isHost}
                        onClick={() => void onUpdateRules({ targetScore: pts })}
                        className={`tabular-nums rounded-xl py-1.5 text-xs font-bold transition-colors ${
                          room.rules.targetScore === pts
                            ? 'bg-[#ffbe3d] text-[#0b0d12]'
                            : 'bg-black/45 text-slate-300 hover:text-white'
                        }`}
                      >
                        {pts === 0 ? t('targetSingle') : t('targetPts', { pts })}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {/* Bot Speed */}
                  <div className="rounded-2xl border border-white/15 bg-white/5 p-3">
                    <div className="mb-2 text-xs font-bold text-white">{t('ruleBotSpeed')}</div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          ['slow', 'speedSlow'],
                          ['normal', 'speedNormal'],
                          ['fast', 'speedFast'],
                        ] as const
                      ).map(([speed, labelKey]) => (
                        <button
                          key={speed}
                          type="button"
                          disabled={!isHost}
                          onClick={() => void onUpdateRules({ botSpeed: speed })}
                          className={`rounded-xl py-1.5 text-xs font-bold transition-colors ${
                            room.rules.botSpeed === speed
                              ? 'bg-[#28d4f0] text-[#0b0d12]'
                              : 'bg-black/45 text-slate-300 hover:text-white'
                          }`}
                        >
                          {t(labelKey)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Turn Timer */}
                  <div className="rounded-2xl border border-white/15 bg-white/5 p-3">
                    <div className="mb-2 text-xs font-bold text-white">{t('ruleTimer')}</div>
                    <div className="grid grid-cols-4 gap-1">
                      {([0, 15, 30, 60] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          disabled={!isHost}
                          onClick={() => void onUpdateRules({ turnTimerSeconds: sec })}
                          className={`tabular-nums rounded-xl py-1.5 text-xs font-bold transition-colors ${
                            room.rules.turnTimerSeconds === sec
                              ? 'bg-[#ffbe3d] text-[#0b0d12]'
                              : 'bg-black/45 text-slate-300 hover:text-white'
                          }`}
                        >
                          {sec === 0 ? t('timerOff') : t('timerSec', { sec })}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {rightTab === 'rules' && (
              <div className="grid max-h-[420px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {ruleToggleItems.map(([key, labelKey, descKey]) => (
                  <label
                    key={key}
                    className={`flex items-start justify-between gap-2 rounded-2xl border p-3 transition-colors ${
                      room.rules[key]
                        ? 'border-[#ffbe3d]/60 bg-[#ffbe3d]/10'
                        : 'border-white/10 bg-white/5'
                    } ${isHost ? 'cursor-pointer hover:border-[#ffbe3d]' : 'opacity-80'}`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">{t(labelKey)}</div>
                      <div className="mt-0.5 text-[11px] leading-snug text-slate-300">
                        {t(descKey)}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!isHost}
                      checked={room.rules[key]}
                      onChange={() => toggleRule(key)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#ffbe3d]"
                    />
                  </label>
                ))}
              </div>
            )}

            {rightTab === 'chat' && (
              <ChatAndEmotes
                chat={room.chat}
                eventLog={room.eventLog}
                onSendChat={onSendChat}
                inlineLobby
              />
            )}
          </section>
        </div>
      </main>

      <QrModal open={qrOpen} roomCode={room.code} onClose={() => setQrOpen(false)} />

      {/* Confirm Close Room Modal */}
      {confirmCloseOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border-2 border-red-400/60 bg-[#10131e] p-6 text-center shadow-2xl">
            <h3 className="font-display text-xl font-black text-white">{t('confirmCloseRoomTitle')}</h3>
            <p className="mt-2 text-sm text-slate-300">{t('confirmCloseRoomDesc')}</p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmCloseOpen(false)}
                className="flex-1 rounded-xl border border-white/25 bg-white/10 py-2.5 text-sm font-bold text-white"
              >
                {t('cancelBtn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmCloseOpen(false);
                  void onCloseRoom();
                }}
                className="flex-1 rounded-xl bg-red-600 py-2.5 font-display text-sm font-black text-white hover:bg-red-500"
              >
                {t('closeRoomBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
