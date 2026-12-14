export type HapticPatternKey =
  | 'tap'
  | 'cardPlay'
  | 'drawPenalty'
  | 'targetHit'
  | 'unoCall'
  | 'flip'
  | 'victory'
  | 'error';

const PATTERNS: Record<HapticPatternKey, number | number[]> = {
  tap: 10,
  cardPlay: [14, 24, 18],
  drawPenalty: [45, 35, 65],
  targetHit: [30, 25, 30, 25, 60],
  unoCall: [28, 30, 55],
  flip: [20, 40, 20],
  victory: [40, 40, 40, 40, 90],
  error: [50, 30, 50],
};

export function triggerHaptic(kind: HapticPatternKey): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(PATTERNS[kind]);
  } catch {
    // Ignore on unsupported browsers
  }
}
