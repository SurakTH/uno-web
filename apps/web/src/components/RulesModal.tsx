import { useState } from 'react';
import { X } from 'lucide-react';
import type { Card, HouseRules } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { UnoCard } from './UnoCard.tsx';

interface RulesModalProps {
  open: boolean;
  rules: HouseRules;
  onClose: () => void;
}

const CARD_GUIDE_ITEMS: Array<{ card: Card; titleKey: string; descKey: string; dark?: boolean }> = [
  { card: { id: 'g_skip', color: 'blue', value: 'skip' }, titleKey: 'guideSkip', descKey: 'guideSkipDesc' },
  { card: { id: 'g_rev', color: 'green', value: 'reverse' }, titleKey: 'guideReverse', descKey: 'guideReverseDesc' },
  { card: { id: 'g_d2', color: 'red', value: 'draw2' }, titleKey: 'guideDraw2', descKey: 'guideDraw2Desc' },
  { card: { id: 'g_w', color: 'wild', value: 'wild' }, titleKey: 'guideWild', descKey: 'guideWildDesc' },
  { card: { id: 'g_w4', color: 'wild', value: 'wild4' }, titleKey: 'guideWild4', descKey: 'guideWild4Desc' },
  { card: { id: 'g_wt4', color: 'wild', value: 'wild_target4' }, titleKey: 'ruleWildTarget4', descKey: 'ruleWildTarget4Desc' },
  { card: { id: 'g_flip', color: 'blue', value: 'flip' }, titleKey: 'guideFlip', descKey: 'guideFlipDesc' },
  { card: { id: 'g_d5', color: 'red', value: 'draw5' }, titleKey: 'guideDraw5', descKey: 'guideDraw5Desc', dark: true },
  { card: { id: 'g_sa', color: 'green', value: 'skip_all' }, titleKey: 'guideSkipAll', descKey: 'guideSkipAllDesc', dark: true },
  { card: { id: 'g_w5', color: 'wild', value: 'wild5' }, titleKey: 'guideWild5', descKey: 'guideWild5Desc', dark: true },
  { card: { id: 'g_da', color: 'red', value: 'discard_all' }, titleKey: 'guideDiscardAll', descKey: 'guideDiscardAllDesc' },
  { card: { id: 'g_w10', color: 'wild', value: 'wild10' }, titleKey: 'guideWild610', descKey: 'guideWild610Desc' },
  { card: { id: 'g_0', color: 'yellow', value: '0' }, titleKey: 'guideZeroSeven', descKey: 'guideZeroSevenDesc' },
  { card: { id: 'g_7', color: 'red', value: '7' }, titleKey: 'guideCombo', descKey: 'guideComboDesc' },
];

export function RulesModal({ open, rules, onClose }: RulesModalProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<'rules' | 'guide'>('rules');
  if (!open) return null;

  const items = [
    ['flipMode', 'ruleFlipMode', 'ruleFlipModeDesc'],
    ...(rules.flipMode
      ? ([['flipShowOppositeSide', 'ruleFlipShowOpposite', 'ruleFlipShowOppositeDesc']] as const)
      : []),
    ['noMercyMode', 'ruleNoMercy', 'ruleNoMercyDesc'],
    ['wildTarget4', 'ruleWildTarget4', 'ruleWildTarget4Desc'],
    ['chaosMode', 'ruleChaosMode', 'ruleChaosModeDesc'],
    ['multiPlayNumbers', 'ruleMultiPlay', 'ruleMultiPlayDesc'],
    ['jumpIn', 'ruleJumpIn', 'ruleJumpInDesc'],
    ['stackDraw2', 'ruleStack2', 'ruleStack2Desc'],
    ['stackDraw4', 'ruleStack4', 'ruleStack4Desc'],
    ['drawUntilPlayable', 'ruleDrawUntil', 'ruleDrawUntilDesc'],
    ['sevenZeroSwap', 'ruleSevenZero', 'ruleSevenZeroDesc'],
    ['botBanter', 'ruleBotBanter', 'ruleBotBanterDesc'],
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
        <div className="mb-3 flex items-center justify-between">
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

        {/* 2 Clean Tabs: Room Rules | Card Guide */}
        <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl border border-white/15 bg-black/45 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('rules')}
            className={`rounded-lg py-1.5 transition-colors ${
              tab === 'rules' ? 'bg-[#ffbe3d] text-[#0b0d12]' : 'text-slate-300 hover:text-white'
            }`}
          >
            {t('tabRoomRules')}
          </button>
          <button
            type="button"
            onClick={() => setTab('guide')}
            className={`rounded-lg py-1.5 transition-colors ${
              tab === 'guide' ? 'bg-[#28d4f0] text-[#0b0d12]' : 'text-slate-300 hover:text-white'
            }`}
          >
            {t('tabCardGuide')}
          </button>
        </div>

        {tab === 'rules' ? (
          <div className="max-h-[62dvh] space-y-2 overflow-y-auto pr-1">
            {items.map(([key, titleKey, descKey]) => {
              const active =
                key === 'botBanter' || key === 'flipShowOppositeSide'
                  ? rules[key] !== false
                  : Boolean(rules[key]);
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
        ) : (
          <div className="max-h-[62dvh] space-y-2.5 overflow-y-auto pr-1">
            {CARD_GUIDE_ITEMS.map((item) => (
              <div
                key={item.card.id}
                className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/5 p-2.5"
              >
                <div className="shrink-0">
                  <UnoCard card={item.card} size="xs" darkSide={item.dark} />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#ffbe3d]">{t(item.titleKey)}</div>
                  <div className="text-xs text-slate-200">{t(item.descKey)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
