import type { MatchAward, SanitizedPlayerSeat } from '@uno/shared';
import { isCustomAvatar } from './avatarImage.ts';

export interface VictoryCardParams {
  winnerName: string;
  winnerAvatar: string;
  modeLabel: string;
  points: number;
  players: SanitizedPlayerSeat[];
  targetScore?: number;
  seriesTargetWins?: number;
  awards: MatchAward[];
  awardLabelFn: (id: MatchAward['id']) => string;
  titleLabel: string;
}

export async function generateVictoryCardBlob(params: VictoryCardParams): Promise<Blob> {
  const W = 900;
  const H = 520;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Rich Arcade Gradient Backdrop
  const grad = ctx.createRadialGradient(W * 0.5, H * 0.38, 40, W * 0.5, H * 0.5, 560);
  grad.addColorStop(0, '#f97316');
  grad.addColorStop(0.45, '#991b1b');
  grad.addColorStop(1, '#0b0d12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Inner dark glass card
  ctx.fillStyle = 'rgba(16, 19, 30, 0.88)';
  ctx.strokeStyle = 'rgba(255, 190, 61, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(36, 32, W - 72, H - 64, 28);
  ctx.fill();
  ctx.stroke();

  // UNO Tabletop badge
  ctx.fillStyle = '#e52521';
  ctx.beginPath();
  ctx.roundRect(64, 58, 76, 36, 10);
  ctx.fill();
  ctx.fillStyle = '#ffd426';
  ctx.font = '900 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('UNO', 102, 83);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#28d4f0';
  ctx.font = '700 18px sans-serif';
  ctx.fillText(params.modeLabel, 156, 82);

  // Winner Avatar
  const avX = 124;
  const avY = 190;
  const avR = 54;
  ctx.save();
  ctx.beginPath();
  ctx.arc(avX, avY, avR, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(avX - avR, avY - avR, avR * 2, avR * 2);

  if (isCustomAvatar(params.winnerAvatar)) {
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = params.winnerAvatar;
    });
    if (img) {
      ctx.drawImage(img, avX - avR, avY - avR, avR * 2, avR * 2);
    }
  } else {
    ctx.font = '56px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(params.winnerAvatar, avX, avY + 3);
  }
  ctx.restore();

  ctx.strokeStyle = '#ffbe3d';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(avX, avY, avR, 0, Math.PI * 2);
  ctx.stroke();

  // Winner Title & Name
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffbe3d';
  ctx.font = '800 20px sans-serif';
  ctx.fillText(`🏆 ${params.titleLabel}`, 202, 162);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 42px sans-serif';
  ctx.fillText(params.winnerName.slice(0, 18), 202, 210);

  if (params.points > 0) {
    ctx.fillStyle = '#34d399';
    ctx.font = '800 22px sans-serif';
    ctx.fillText(`+${params.points} PTS`, 202, 244);
  }

  // Standings (Top 4)
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 15px sans-serif';
  ctx.fillText('STANDINGS', 68, 294);

  const isSeriesMode = params.seriesTargetWins === 2 || params.seriesTargetWins === 3;
  const targetScore = params.targetScore ?? 0;
  const top4 = [...params.players]
    .sort((a, b) =>
      isSeriesMode
        ? (b.seriesWins ?? 0) - (a.seriesWins ?? 0)
        : targetScore > 0
          ? b.score - a.score
          : (a.cardCount - b.cardCount) || (b.score - a.score),
    )
    .slice(0, 4);

  top4.forEach((p, idx) => {
    const y = 326 + idx * 36;
    ctx.fillStyle = idx === 0 ? 'rgba(255,190,61,0.18)' : 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.roundRect(68, y - 22, 380, 30, 8);
    ctx.fill();

    ctx.fillStyle = idx === 0 ? '#ffbe3d' : '#cbd5e1';
    ctx.font = '800 16px sans-serif';
    ctx.fillText(`#${idx + 1}  ${p.displayName.slice(0, 16)}`, 82, y - 2);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    const rightText = isSeriesMode
      ? `${p.seriesWins ?? 0}/${params.seriesTargetWins} W`
      : targetScore > 0
        ? `${p.score} pts`
        : `${p.cardCount} cards`;
    ctx.fillText(rightText, 434, y - 2);
    ctx.textAlign = 'left';
  });

  // Match Awards on right
  if (params.awards.length > 0) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 15px sans-serif';
    ctx.fillText('MATCH AWARDS', 484, 294);

    params.awards.slice(0, 4).forEach((aw, idx) => {
      const y = 326 + idx * 36;
      ctx.fillStyle = 'rgba(40,212,240,0.12)';
      ctx.beginPath();
      ctx.roundRect(484, y - 22, 348, 30, 8);
      ctx.fill();

      ctx.fillStyle = '#ffbe3d';
      ctx.font = '800 15px sans-serif';
      ctx.fillText(params.awardLabelFn(aw.id), 498, y - 2);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(aw.playerName.slice(0, 14), 818, y - 2);
      ctx.textAlign = 'left';
    });
  }

  // Footer timestamp
  ctx.fillStyle = '#64748b';
  ctx.font = '600 13px sans-serif';
  ctx.fillText(`UNO Tabletop • ${new Date().toLocaleDateString()}`, 68, H - 48);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to export PNG'));
    }, 'image/png');
  });
}

export function downloadVictoryCard(blob: Blob, filename = 'uno-victory.png'): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
