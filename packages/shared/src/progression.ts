import type { AvatarFrameId, CardBackSkin, DailyQuestId } from './types.js';

export const MAX_LEVEL = 50;

export function xpRequiredForLevel(level: number): number {
  if (level <= 1) return 0;
  const n = Math.min(MAX_LEVEL, Math.floor(level)) - 1;
  return Math.round(75 * n + 25 * n * n);
}

export function getRankKeyForLevel(level: number): string {
  if (level >= 20) return 'rankLegend';
  if (level >= 15) return 'rankMaster';
  if (level >= 10) return 'rankShark';
  if (level >= 6) return 'rankStrategist';
  if (level >= 3) return 'rankFlipper';
  return 'rankRookie';
}

export function computeLevelInfo(rawXp: number): {
  level: number;
  totalXp: number;
  currentXp: number;
  nextLevelXp: number;
  progressPct: number;
  rankKey: string;
} {
  const totalXp = Math.max(0, Math.floor(rawXp || 0));
  let level = 1;
  while (level < MAX_LEVEL && totalXp >= xpRequiredForLevel(level + 1)) {
    level++;
  }
  const floorXp = xpRequiredForLevel(level);
  const nextXp = level >= MAX_LEVEL ? floorXp : xpRequiredForLevel(level + 1);
  const span = Math.max(1, nextXp - floorXp);
  const currentXp = totalXp - floorXp;
  const progressPct =
    level >= MAX_LEVEL ? 100 : Math.max(0, Math.min(100, Math.round((currentXp / span) * 100)));

  return {
    level,
    totalXp,
    currentXp,
    nextLevelXp: level >= MAX_LEVEL ? 0 : nextXp - floorXp,
    progressPct,
    rankKey: getRankKeyForLevel(level),
  };
}

export const AVATAR_FRAME_UNLOCK_LEVEL: Record<AvatarFrameId, number> = {
  none: 1,
  emerald: 2,
  gold: 4,
  neon: 6,
  flame: 8,
  cosmic: 10,
};

export const CARD_BACK_UNLOCK_LEVEL: Record<CardBackSkin, number> = {
  classic: 1,
  gold: 1,
  cyber: 1,
  sakura: 1,
  galaxy: 1,
  prism: 3,
  obsidian: 5,
};

export function isFrameUnlocked(frame: AvatarFrameId, level: number): boolean {
  return level >= (AVATAR_FRAME_UNLOCK_LEVEL[frame] ?? 1);
}

export function isCardBackUnlocked(skin: CardBackSkin, level: number): boolean {
  return level >= (CARD_BACK_UNLOCK_LEVEL[skin] ?? 1);
}

export interface DailyQuestDef {
  id: DailyQuestId;
  target: number;
  xpReward: number;
}

export const DAILY_QUEST_CATALOG: readonly DailyQuestDef[] = [
  { id: 'play_2', target: 2, xpReward: 60 },
  { id: 'win_1', target: 1, xpReward: 80 },
  { id: 'play_actions_5', target: 5, xpReward: 60 },
  { id: 'play_special_mode', target: 1, xpReward: 70 },
  { id: 'call_uno_1', target: 1, xpReward: 50 },
];

export function getUtcDateKey(ts = Date.now()): string {
  return new Date(ts).toISOString().slice(0, 10);
}

export function getDailyQuestDefs(dateKey: string = getUtcDateKey()): DailyQuestDef[] {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const n = DAILY_QUEST_CATALOG.length;
  const picked: DailyQuestDef[] = [];
  const used = new Set<number>();
  let idx = hash % n;
  while (picked.length < 3) {
    if (!used.has(idx)) {
      used.add(idx);
      picked.push(DAILY_QUEST_CATALOG[idx]);
    }
    idx = (idx + 2) % n;
    if (used.has(idx)) idx = (idx + 1) % n;
  }
  return picked;
}
