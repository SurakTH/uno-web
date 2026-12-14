import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, Smile, X } from 'lucide-react';
import type { ChatMessage, GameLogEntry, SoundboardKey } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { AvatarPortrait } from './AvatarPortrait.tsx';

const QUICK_EMOTES = ['😂', '😱', '🔥', '👏', '😭', 'GG'];
const SOUNDBOARD_ITEMS: Array<{ sound: SoundboardKey; emoji: string; labelKey: string }> = [
  { sound: 'airhorn', emoji: '🎺', labelKey: 'sb_airhorn' },
  { sound: 'rimshot', emoji: '🥁', labelKey: 'sb_rimshot' },
  { sound: 'applause', emoji: '👏', labelKey: 'sb_applause' },
  { sound: 'dramatic', emoji: '😱', labelKey: 'sb_dramatic' },
];
const QUICK_TAUNTS = [
  'taunt_sorry',
  'taunt_no_plus4',
  'taunt_safe',
  'taunt_watch_out',
  'taunt_hurry',
  'taunt_nice',
  'taunt_uno_soon',
  'taunt_revenge',
];

interface ChatAndEmotesProps {
  chat: ChatMessage[];
  eventLog: GameLogEntry[];
  onSendChat: (text: string) => Promise<void>;
  onSendEmote?: (emoji: string) => Promise<void>;
  onSendTaunt?: (phraseKey: string) => Promise<void>;
  onSendSoundboard?: (sound: SoundboardKey) => Promise<void>;
  inlineLobby?: boolean;
}

export function ChatAndEmotes({
  chat,
  eventLog,
  onSendChat,
  onSendEmote,
  onSendTaunt,
  onSendSoundboard,
  inlineLobby = false,
}: ChatAndEmotesProps) {
  const { t } = useI18n();
  const [openDrawer, setOpenDrawer] = useState(false);
  const [openEmotes, setOpenEmotes] = useState(false);
  const [tab, setTab] = useState<'chat' | 'log'>('chat');
  const [text, setText] = useState('');
  const [unread, setUnread] = useState(0);
  const lastSeenMsgIdRef = useRef<string | null>(chat[chat.length - 1]?.id ?? null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (openDrawer) {
      setUnread(0);
      lastSeenMsgIdRef.current = chat[chat.length - 1]?.id ?? null;
      if (tab === 'chat') {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }
      return;
    }
    if (chat.length === 0) return;
    const seenIdx = lastSeenMsgIdRef.current
      ? chat.findIndex((m) => m.id === lastSeenMsgIdRef.current)
      : -1;
    const newCount = seenIdx === -1 ? chat.length : chat.length - 1 - seenIdx;
    if (newCount > 0) {
      setUnread((prev) => Math.max(prev, newCount));
    }
  }, [chat, openDrawer, tab]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = text.trim();
    if (!cleaned) return;
    setText('');
    await onSendChat(cleaned).catch(() => undefined);
  };

  const renderPanel = () => (
    <div className="flex h-72 flex-col rounded-2xl border-2 border-white/25 bg-[#10131e]/95 p-3.5 shadow-2xl backdrop-blur-xl">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex rounded-lg bg-black/50 p-0.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('chat')}
            className={`rounded-md px-3 py-1 ${
              tab === 'chat' ? 'bg-[#ffbe3d] text-[#0b0d12]' : 'text-slate-300'
            }`}
          >
            {t('chatTab')}
          </button>
          <button
            type="button"
            onClick={() => setTab('log')}
            className={`rounded-md px-3 py-1 ${
              tab === 'log' ? 'bg-[#ffbe3d] text-[#0b0d12]' : 'text-slate-300'
            }`}
          >
            {t('logTab')}
          </button>
        </div>

        {!inlineLobby && (
          <button
            type="button"
            onClick={() => setOpenDrawer(false)}
            className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 touch-pan-y overscroll-contain space-y-1.5 overflow-y-auto pr-1 text-sm">
        {tab === 'chat' ? (
          chat.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">{t('noMessages')}</div>
          ) : (
            chat.map((msg) => (
              <div key={msg.id} className="flex items-start gap-2 rounded-xl bg-white/5 px-2.5 py-1.5">
                <AvatarPortrait
                  avatar={msg.senderAvatar}
                  size="xs"
                  className="mt-0.5 h-5 w-5 shrink-0 rounded-md border"
                />
                <div className="min-w-0">
                  <span className="font-bold text-[#ffbe3d]">{msg.senderName}: </span>
                  <span className="break-words text-white">{msg.text}</span>
                </div>
              </div>
            ))
          )
        ) : (
          [...eventLog].reverse().map((entry) => (
            <div key={entry.id} className="rounded-lg bg-white/5 px-2.5 py-1 text-xs text-slate-200">
              {t(`log_${entry.key}`, entry.params)}
            </div>
          ))
        )}
        <div ref={chatEndRef} />
      </div>

      {tab === 'chat' && (
        <form onSubmit={handleSubmit} className="mt-2 flex gap-1.5">
          <input
            type="text"
            maxLength={200}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('chatPlaceholder')}
            className="w-full rounded-xl border border-white/20 bg-black/50 px-3 py-1.5 text-base text-white outline-none focus:border-[#ffbe3d] sm:text-sm"
          />
          <button
            type="submit"
            aria-label={t('sendBtn')}
            className="flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-[#ffbe3d] to-[#f97316] px-3 text-[#0b0d12]"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      )}
    </div>
  );

  if (inlineLobby) {
    return renderPanel();
  }

  return (
    <div className="relative flex items-center gap-1.5">
      {onSendEmote && (
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setOpenEmotes((v) => !v);
              setOpenDrawer(false);
            }}
            aria-label={t('emotesLabel')}
            title={t('emotesLabel')}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/30 bg-[#10131e]/80 text-white shadow-lg backdrop-blur-md transition-transform hover:scale-105 hover:border-[#ffbe3d]"
          >
            <Smile className="h-4 w-4 text-[#ffbe3d]" />
          </button>

          {openEmotes && (
            <div className="absolute top-11 right-0 z-50 w-64 touch-pan-y overscroll-contain rounded-2xl border border-white/20 bg-[#10131e]/95 p-2 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center justify-between gap-1">
                {QUICK_EMOTES.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      void onSendEmote(emoji).catch(() => undefined);
                      setOpenEmotes(false);
                    }}
                    className="flex h-9 min-w-9 items-center justify-center rounded-xl px-1.5 text-lg transition-transform hover:scale-125 hover:bg-white/10"
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              {onSendTaunt && (
                <div className="mt-2 border-t border-white/15 pt-2">
                  <div className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t('tauntsLabel')}
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {QUICK_TAUNTS.map((phraseKey) => (
                      <button
                        key={phraseKey}
                        type="button"
                        onClick={() => {
                          void onSendTaunt(phraseKey).catch(() => undefined);
                          setOpenEmotes(false);
                        }}
                        className="truncate rounded-xl border border-white/10 bg-white/5 px-2 py-1.5 text-left text-[11px] font-bold text-white transition-colors hover:border-[#ffbe3d] hover:bg-[#ffbe3d]/15"
                      >
                        {t(phraseKey)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {onSendSoundboard && (
                <div className="mt-2 border-t border-white/15 pt-2">
                  <div className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t('soundboardLabel')}
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {SOUNDBOARD_ITEMS.map((sb) => (
                      <button
                        key={sb.sound}
                        type="button"
                        onClick={() => {
                          void onSendSoundboard(sb.sound).catch(() => undefined);
                          setOpenEmotes(false);
                        }}
                        className="flex items-center gap-1.5 truncate rounded-xl border border-[#28d4f0]/25 bg-[#28d4f0]/10 px-2 py-1.5 text-left text-[11px] font-bold text-white transition-colors hover:border-[#28d4f0] hover:bg-[#28d4f0]/25"
                      >
                        <span>{sb.emoji}</span>
                        <span className="truncate">{t(sb.labelKey)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          setOpenDrawer((v) => !v);
          setOpenEmotes(false);
        }}
        aria-label={t('chatTab')}
        title={t('chatTab')}
        className="relative flex h-9 items-center gap-1.5 rounded-xl border border-white/30 bg-[#10131e]/80 px-2.5 text-xs font-bold text-white shadow-lg backdrop-blur-md transition-transform hover:scale-105 hover:border-[#ffbe3d]"
      >
        <MessageSquare className="h-4 w-4 text-[#28d4f0]" />
        <span className="hidden sm:inline">{t('chatTab')}</span>
        {unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-black text-white">
            {unread}
          </span>
        )}
      </button>

      {openDrawer && (
        <div className="fixed top-16 right-3 z-50 w-80 max-w-[calc(100vw-1.5rem)] sm:right-5">
          {renderPanel()}
        </div>
      )}
    </div>
  );
}
