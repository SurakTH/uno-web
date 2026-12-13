import { X } from 'lucide-react';
import type { HouseRules } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';

interface RulesModalProps {
  open: boolean;
  rules: HouseRules;
  onClose: () => void;
}

export function RulesModal({ open, rules, onClose }: RulesModalProps) {
  const { t } = useI18n();
  if (!open) return null;

  const items = [
    ['chaosMode', 'ruleChaosMode', 'ruleChaosModeDesc'],
    ['multiPlayNumbers', 'ruleMultiPlay', 'ruleMultiPlayDesc'],
    ['jumpIn', 'ruleJumpIn', 'ruleJumpInDesc'],
    ['stackDraw2', 'ruleStack2', 'ruleStack2Desc'],
    ['stackDraw4', 'ruleStack4', 'ruleStack4Desc'],
    ['drawUntilPlayable', 'ruleDrawUntil', 'ruleDrawUntilDesc'],
    ['sevenZeroSwap', 'ruleSevenZero', 'ruleSevenZeroDesc'],
    ['allowAutoPlay', 'ruleAllowAutoPlay', 'ruleAllowAutoPlayDesc'],
  ] as const;

  const shortcuts = [
    ['Space', 'keySpace'],
    ['U', 'keyU'],
    ['S', 'keyS'],
    ['P', 'keyP'],
    ['Enter', 'keyEnter'],
    ['Esc', 'keyEsc'],
  ] as const;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border-2 border-white/30 bg-[#10131e]/95 p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-xl font-black text-white">{t('rulesSheetTitle')}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[65dvh] space-y-2 overflow-y-auto pr-1">
          {items.map(([key, titleKey, descKey]) => {
            const active = rules[key];
            return (
              <div
                key={key}
                className={`flex items-start justify-between gap-3 rounded-2xl border p-3 ${
                  active
                    ? 'border-[#ffbe3d]/60 bg-[#ffbe3d]/10'
                    : 'border-white/10 bg-white/5 opacity-60'
                }`}
              >
                <div>
                  <div className="text-sm font-bold text-white">{t(titleKey)}</div>
                  <div className="text-xs text-slate-300">{t(descKey)}</div>
                </div>
                <span
                  className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-black ${
                    active ? 'bg-[#ffbe3d] text-[#0b0d12]' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {active ? t('ruleOn') : t('ruleOff')}
                </span>
              </div>
            );
          })}

          {/* Desktop Keyboard Shortcuts */}
          <div className="pt-2">
            <div className="mb-2 text-xs font-bold text-[#28d4f0]">{t('shortcutsTitle')}</div>
            <div className="grid grid-cols-2 gap-1.5">
              {shortcuts.map(([k, labelKey]) => (
                <div
                  key={k}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs"
                >
                  <span className="text-slate-300">{t(labelKey)}</span>
                  <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-display font-bold text-[#ffbe3d]">
                    {k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
