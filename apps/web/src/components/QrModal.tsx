import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Share2, X } from 'lucide-react';
import { useI18n } from '../i18n/index.tsx';
import { canNativeShare, shareRoomInvite } from '../lib/share.ts';

interface QrModalProps {
  open: boolean;
  roomCode: string;
  inviteToken?: string;
  hasPassword?: boolean;
  onClose: () => void;
}

export function QrModal({ open, roomCode, inviteToken, hasPassword, onClose }: QrModalProps) {
  const { lang, t } = useI18n();
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const inviteUrl = `${window.location.origin}/room/${roomCode}${
    inviteToken ? `?k=${encodeURIComponent(inviteToken)}` : ''
  }`;

  useEffect(() => {
    if (!open) return;
    QRCode.toDataURL(inviteUrl, { width: 240, margin: 2 })
      .then(setDataUrl)
      .catch(() => setDataUrl(''));
  }, [open, inviteUrl]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xs rounded-3xl border-2 border-white/30 bg-[#10131e]/95 p-6 text-center shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-lg font-black text-white">{t('qrInviteTitle')}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-3 text-xs text-slate-300">{t('qrInviteDesc')}</p>

        {hasPassword && (
          <div className="mb-3 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-bold text-emerald-200">
            ✨ {t('qrBypassBadge')}
          </div>
        )}

        {dataUrl && (
          <div className="mx-auto mb-4 inline-block rounded-2xl border-4 border-white bg-white p-2 shadow-xl">
            <img src={dataUrl} alt={inviteUrl} className="h-44 w-44" />
          </div>
        )}

        <div className="mb-3 font-display tabular-nums text-2xl font-black tracking-widest text-[#ffbe3d]">
          {roomCode}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(inviteUrl).catch(() => undefined);
              setCopied(true);
              if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
              copyTimerRef.current = window.setTimeout(() => {
                copyTimerRef.current = null;
                setCopied(false);
              }, 1800);
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 py-2 text-sm font-bold text-white hover:border-[#ffbe3d]"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? t('copied') : t('copyLink')}</span>
          </button>

          {canNativeShare() && (
            <button
              type="button"
              onClick={() =>
                void shareRoomInvite({
                  roomName: `UNO #${roomCode}`,
                  roomCode,
                  inviteUrl,
                  lang,
                })
              }
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#28d4f0]/60 bg-[#28d4f0]/20 py-2 text-sm font-bold text-[#28d4f0] hover:bg-[#28d4f0]/30"
            >
              <Share2 className="h-4 w-4" />
              <span>{t('shareBtn')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
