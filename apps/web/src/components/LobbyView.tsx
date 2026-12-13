import { useState } from 'react';
import { Bot, Check, Copy, Globe, Link2, Lock, LogOut, Play, Trash2, Trophy } from 'lucide-react';
import type { BotDifficulty, HouseRules, SanitizedRoomState } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { ArenaBackdrop } from './ArenaBackdrop.tsx';
import { AvatarPortrait } from './AvatarPortrait.tsx';
import { ChatAndEmotes } from './ChatAndEmotes.tsx';

interface LobbyViewProps {
  room: SanitizedRoomState;
  onUpdateRules: (rules: Partial<HouseRules>) => Promise<void>;
  onUpdateVisibility: (isPublic: boolean) => Promise<void>;
  onAddBot: (difficulty: BotDifficulty) => Promise<void>;
  onUpdateBotDifficulty: (targetId: string, difficulty: BotDifficulty) => Promise<void>;
  onRemovePlayer: (targetId: string) => Promise<void>;
  onStartGame: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  onSendChat: (text: string) => Promise<void>;
}

export function LobbyView({
  room,
  onUpdateRules,
  onUpdateVisibility,
  onAddBot,
  onUpdateBotDifficulty,
  onRemovePlayer,
  onStartGame,
  onLeaveRoom,
  onSendChat,
}: LobbyViewProps) {
  const { t } = useI18n();
  const [copiedMode, setCopiedMode] = useState<'code' | 'link' | null>(null);
  const [botDiff, setBotDiff] = useState<BotDifficulty>('medium');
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
      | 'stackDraw2'
      | 'stackDraw4'
      | 'drawUntilPlayable'
      | 'sevenZeroSwap'
      | 'multiPlayNumbers'
      | 'jumpIn'
      | 'allowAutoPlay'
    >,
  ) => {
    if (!isHost) return;
    void onUpdateRules({ [key]: !room.rules[key] });
  };

  return (
    <>
      <ArenaBackdrop activeColor="red" />
      <main className="mx-auto max-w-6xl px-4 py-6">
        {/* Top Room Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-white/25 bg-[#10131e]/88 p-5 shadow-2xl backdrop-blur-xl">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-slate-300">
              <span>{t('roomCodeLabel')}</span>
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
            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <span className="font-display tabular-nums text-3xl font-black tracking-widest text-[#ffbe3d]">
                {room.code}
              </span>
              <button
                type="button"
                onClick={() => copyText(room.code, 'code')}
                className="flex items-center gap-1.5 rounded-xl border border-white/25 bg-black/45 px-3 py-1.5 text-sm font-bold text-white hover:border-[#ffbe3d]"
              >
                {copiedMode === 'code' ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>{copiedMode === 'code' ? t('copied') : t('copyCode')}</span>
              </button>
              <button
                type="button"
                onClick={() => copyText(inviteUrl, 'link')}
                className="flex items-center gap-1.5 rounded-xl border border-white/25 bg-black/45 px-3 py-1.5 text-sm font-bold text-white hover:border-[#ffbe3d]"
              >
                {copiedMode === 'link' ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Link2 className="h-4 w-4" />
                )}
                <span>{copiedMode === 'link' ? t('copied') : t('copyLink')}</span>
              </button>

              {isHost && (
                <button
                  type="button"
                  onClick={() => void onUpdateVisibility(!room.isPublic)}
                  className="flex items-center gap-1.5 rounded-xl border border-white/25 bg-black/45 px-3 py-1.5 text-sm font-bold text-white hover:border-[#28d4f0]"
                >
                  {room.isPublic ? <Globe className="h-4 w-4 text-[#28d4f0]" /> : <Lock className="h-4 w-4 text-[#ffbe3d]" />}
                  <span>{room.isPublic ? t('publicRoom') : t('privateRoom')}</span>
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onLeaveRoom}
            className="flex items-center gap-2 rounded-xl border border-white/25 bg-black/45 px-4 py-2 text-sm font-bold text-slate-200 transition-colors hover:border-red-400 hover:text-red-200"
          >
            <LogOut className="h-4 w-4" />
            <span>{t('leaveRoom')}</span>
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-400/50 bg-[#1f0b0d]/90 px-4 py-2.5 text-sm font-bold text-red-200">
            {error}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Players + Bots */}
          <section className="space-y-4 rounded-3xl border-2 border-white/25 bg-[#10131e]/88 p-5 shadow-2xl backdrop-blur-xl lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-black text-white tabular-nums">
                {t('playersTitle', { count: room.players.length })}
              </h2>

              {isHost && room.players.length < 8 && (
                <div className="flex items-center gap-2">
                  <select
                    value={botDiff}
                    onChange={(e) => setBotDiff(e.target.value as BotDifficulty)}
                    className="rounded-xl border border-white/20 bg-black/50 px-2.5 py-1.5 text-sm font-semibold text-white outline-none focus:border-[#ffbe3d]"
                  >
                    <option value="easy">{t('diffEasy')}</option>
                    <option value="medium">{t('diffMedium')}</option>
                    <option value="hard">{t('diffHard')}</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void onAddBot(botDiff)}
                    className="flex items-center gap-1.5 rounded-xl border-2 border-white bg-gradient-to-r from-[#28d4f0] to-[#0284c7] px-3.5 py-1.5 font-display text-sm font-black text-white shadow transition-transform hover:scale-105"
                  >
                    <Bot className="h-4 w-4" />
                    <span>{t('addBotBtn')}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {room.players.map((player) => (
                <div
                  key={player.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/5 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <AvatarPortrait avatar={player.avatar} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-bold text-white">{player.displayName}</span>
                        {player.id === room.myPlayerId && (
                          <span className="text-xs font-bold text-[#ffbe3d]">({t('youTag')})</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#28d4f0]">
                        <span>
                          {player.isHost ? t('hostTag') : player.isBot ? t('botTag') : ''}
                        </span>
                        {player.wins > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-[#ffbe3d] tabular-nums">
                            <Trophy className="h-3 w-3" />
                            {player.wins}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {player.isBot && isHost && (
                      <select
                        value={player.botDifficulty ?? 'medium'}
                        onChange={(e) =>
                          void onUpdateBotDifficulty(player.id, e.target.value as BotDifficulty)
                        }
                        className="rounded-lg border border-white/20 bg-black/50 px-1.5 py-1 text-xs font-semibold text-white"
                      >
                        <option value="easy">{t('diffEasy')}</option>
                        <option value="medium">{t('diffMedium')}</option>
                        <option value="hard">{t('diffHard')}</option>
                      </select>
                    )}
                    {isHost && player.id !== room.myPlayerId && (
                      <button
                        type="button"
                        onClick={() => void onRemovePlayer(player.id)}
                        title={t('kickBtn')}
                        className="rounded-lg p-1.5 text-slate-300 hover:bg-red-500/25 hover:text-red-200"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Start Game Footer */}
            <div className="pt-2">
              {isHost ? (
                <button
                  type="button"
                  disabled={room.players.length < 2}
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
                    {room.players.length < 2 ? t('needTwoPlayers') : t('startGameBtn')}
                  </span>
                </button>
              ) : (
                <div className="rounded-2xl border border-white/15 bg-black/40 py-3 text-center text-sm font-semibold text-slate-300">
                  {t('waitingHost')}
                </div>
              )}
            </div>
          </section>

          {/* Right: House Rules + Chat */}
          <div className="space-y-6 lg:col-span-5">
            <section className="rounded-3xl border-2 border-white/25 bg-[#10131e]/88 p-5 shadow-2xl backdrop-blur-xl">
              <h2 className="mb-4 font-display text-xl font-black text-white">{t('rulesTitle')}</h2>

              <div className="space-y-2.5">
                {(
                  [
                    ['multiPlayNumbers', 'ruleMultiPlay', 'ruleMultiPlayDesc'],
                    ['jumpIn', 'ruleJumpIn', 'ruleJumpInDesc'],
                    ['stackDraw2', 'ruleStack2', 'ruleStack2Desc'],
                    ['stackDraw4', 'ruleStack4', 'ruleStack4Desc'],
                    ['drawUntilPlayable', 'ruleDrawUntil', 'ruleDrawUntilDesc'],
                    ['sevenZeroSwap', 'ruleSevenZero', 'ruleSevenZeroDesc'],
                    ['allowAutoPlay', 'ruleAllowAutoPlay', 'ruleAllowAutoPlayDesc'],
                  ] as const
                ).map(([key, labelKey, descKey]) => (
                  <label
                    key={key}
                    className={`flex items-start justify-between gap-3 rounded-2xl border border-white/15 bg-white/5 p-3 ${
                      isHost ? 'cursor-pointer hover:border-[#ffbe3d]/60' : 'opacity-80'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-bold text-white">{t(labelKey)}</div>
                      <div className="text-xs text-slate-300">{t(descKey)}</div>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!isHost}
                      checked={room.rules[key]}
                      onChange={() => toggleRule(key)}
                      className="mt-1 h-4 w-4 accent-[#ffbe3d]"
                    />
                  </label>
                ))}

                {/* Bot Speed */}
                <div className="rounded-2xl border border-white/15 bg-white/5 p-3">
                  <div className="mb-2 text-sm font-bold text-white">{t('ruleBotSpeed')}</div>
                  <div className="grid grid-cols-3 gap-1.5">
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
                        className={`rounded-xl py-1.5 text-sm font-bold transition-colors ${
                          room.rules.botSpeed === speed
                            ? 'bg-gradient-to-r from-[#28d4f0] to-[#0284c7] text-white'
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
                  <div className="mb-2 text-sm font-bold text-white">{t('ruleTimer')}</div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {([0, 15, 30, 60] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={!isHost}
                        onClick={() => void onUpdateRules({ turnTimerSeconds: sec })}
                        className={`tabular-nums rounded-xl py-1.5 text-sm font-bold transition-colors ${
                          room.rules.turnTimerSeconds === sec
                            ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
                            : 'bg-black/45 text-slate-300 hover:text-white'
                        }`}
                      >
                        {sec === 0 ? t('timerOff') : t('timerSec', { sec })}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <ChatAndEmotes
              chat={room.chat}
              eventLog={room.eventLog}
              onSendChat={onSendChat}
              inlineLobby
            />
          </div>
        </div>
      </main>
    </>
  );
}
