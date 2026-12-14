# Game Rules & Scoring — UNO Tabletop

## 1. Classic UNO Foundation
* Each player starts with **2–12** cards (`7` default, with quick presets `5 / 7 / 10`) depending on the room's `startingHandSize` rule.
* Match the top discard card by **Color**, **Number/Symbol**, or play a **Wild** card.
* When down to **2 cards** (before playing) or **1 card** (immediately after playing), press **UNO!**. If an opponent clicks **Catch!** before you call UNO, you draw **+2** penalty cards.
* **Wild +4 Challenge**: The victim of an unstacked Wild +4 may **Accept** (+4) or **Challenge**. If the culprit held a card matching the previous active color, the culprit draws 4 and the challenger keeps their turn; if honest, the challenger draws **+6** and loses their turn.

---

## 2. Official Hand Scoring & Multi-Round Matches
When a player empties their hand (or wins via Mercy Rule), they score the sum of all opponents' remaining cards:
* **Number cards (`0–9`)**: Face value (`0–9` pts)
* **Action cards (`Skip`, `Reverse`, `Draw +2`, `Flip`)**: `20` pts
* **UNO Flip! `Draw +5`**: `25` pts
* **No Mercy `Discard All` / UNO Flip! `Skip Everyone`**: `30` pts
* **Wild cards (`Wild`, `Wild +4`, `Wild +5`, `Wild +6`, `Wild +10`, `Wild Target +4`)**: `50` pts

Rooms can be set to **Single Round**, **Best of 3 (`Bo3`)**, **Best of 5 (`Bo5`)**, or **Points Target (`50–2000`, e.g., 200 / 500)**.

---

## 3. House Rules & Game Modes

| Rule | Behavior |
| :--- | :--- |
| **UNO No Mercy 💀** | Expands deck to 120 cards (122 with Target +4) with `Discard All` (drop all same-color cards at once), `Wild +6`, and `Wild +10`. Draw penalties stack in escalating order (`+2 ≤ +4 ≤ +6 ≤ +10`). **Mercy Rule**: any player holding **25+ cards** is immediately eliminated (KO) and their hand is shuffled back into the draw pile; the last survivor wins! |
| **Chaos Mode ⚡** | Every 6 turns, triggers 1 of 5 random disruptions: **Color Ban** (🔒 color locked for 4 turns), **2× Draw** (all draws doubled for 4 turns), **Reverse Storm** (instant direction flip), **Gift Card** (each player passes 1 random card), or **All +1** (everyone draws 1). |
| **Team 2v2** | Requires 4 players (Seats 0 & 2 = Team A, Seats 1 & 3 = Team B). Teammates can peek at each other's hands and share round points. |
| **Smart Combo** | Play multiple cards sharing the same number (`0–9`) in one turn. The last selected card sets the new active color. |
| **UNO Flip! 🌓** | 116-card dual-sided deck (118 with Target +4)! Play **Flip 🌓** to switch all hands, draw & discard piles between **Light Side** (Red/Blue/Green/Yellow) and **Dark Side** (Neon Pink/Teal/Orange/Purple with `+5`, `Skip Everyone`, and `Wild +5`). Mutually exclusive with No Mercy. When **Show Opponent Flip Side 👁️** is enabled (default ON), players see the opposite side of opponent hands and the top draw-pile card (never their own opposite side). |
| **Wild Target +4 🎯** | Adds 2 special Target +4 wilds: choose the next active color and snipe **any** active opponent to draw +4 immediately without skipping turn order or mixing into penalty stacks. |
| **Lively Bot Banter 🤖💬** | Bots react with comic quips and floating emotes on heavy hits, UNO calls, catches, and wins (toggleable in Lobby). |
| **Spectator Predict 🔮** | Spectators can predict the round winner once per round before any active player drops to `≤ 2` cards; accurate registered members earn **+30 XP**! |
| **Jump-In ⚡** | Out of turn, if you hold an exact color + value match of the top card, jump in immediately and take over turn order. |
| **Stack `+2` / `+4`** | Pass draw penalties to the next player by stacking matching draw cards. |
| **Draw Until Playable** | Keep drawing until you pull a playable card. |
| **7-0 Swap** | `0` rotates all active hands in play direction; `7` lets you swap hands with a chosen player. |
| **Allow Auto-Play** | Lets players toggle bot autopilot on their own seat mid-game. |

---

## 4. Bot AI & Pacing
* **Difficulties**: `Easy` (random valid plays), `Medium` (prefers action/high-value cards & color majority), `Hard` (defensive targeting when opponents are low on cards).
* **Human-Paced Timing**: Custom `botDelaySeconds` from `0.5–10s` with ±15% jitter (`Slow` = `4.5s`, `Normal` = `3.0s`, `Fast` = `1.5s`; human Auto-Play clamps to at least `1.5s`).

---

## 5. Match Awards & Permanent Achievements

### Post-Match Awards
* 😈 **Penalty Villain**: Most `+2/+4/+5/+6/+10` & `Wild Target +4` penalty cards dealt
* ⚡ **Combo King**: Largest multi-card number combo played
* 🦅 **Eagle Eye**: Most UNO catches
* 🕵️ **Bluff Buster**: Successful Wild +4 challenge
* 🥷 **Jump-In Ninja**: Most Jump-In plays
* 🔥 **Comeback Kid**: Won after holding 9+ cards

### Permanent Account Badges (8 Total)
`first_win` 🏆 · `streak_3` 🔥 · `high_scorer` 💯 · `bluff_buster` 🕵️ · `combo_master` ⚡ · `jump_in_winner` 🥷 · `eagle_eye` 🦅 · `veteran_10` 🎖️
