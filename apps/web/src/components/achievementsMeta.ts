import type { AchievementId } from '@uno/shared';

export interface AchievementMeta {
  id: AchievementId;
  icon: string;
  titleKey: string;
  descKey: string;
}

export const ACHIEVEMENTS_LIST: AchievementMeta[] = [
  { id: 'first_win', icon: '🏆', titleKey: 'ach_first_win', descKey: 'ach_first_win_desc' },
  { id: 'streak_3', icon: '🔥', titleKey: 'ach_streak_3', descKey: 'ach_streak_3_desc' },
  { id: 'high_scorer', icon: '💯', titleKey: 'ach_high_scorer', descKey: 'ach_high_scorer_desc' },
  { id: 'bluff_buster', icon: '🕵️', titleKey: 'ach_bluff_buster', descKey: 'ach_bluff_buster_desc' },
  { id: 'combo_master', icon: '⚡', titleKey: 'ach_combo_master', descKey: 'ach_combo_master_desc' },
  { id: 'jump_in_winner', icon: '🥷', titleKey: 'ach_jump_in_winner', descKey: 'ach_jump_in_winner_desc' },
  { id: 'eagle_eye', icon: '🦅', titleKey: 'ach_eagle_eye', descKey: 'ach_eagle_eye_desc' },
  { id: 'veteran_10', icon: '🎖️', titleKey: 'ach_veteran_10', descKey: 'ach_veteran_10_desc' },
];
