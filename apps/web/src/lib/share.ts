export function canNativeShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

export async function shareRoomInvite(opts: {
  roomName: string;
  roomCode: string;
  inviteUrl: string;
  lang: 'th' | 'en';
}): Promise<'shared' | 'copied'> {
  const title = `UNO Tabletop — ${opts.roomName}`;
  const text =
    opts.lang === 'th'
      ? `มาเล่น UNO ห้อง "${opts.roomName}" (#${opts.roomCode}) ด้วยกัน!`
      : `Join my UNO Tabletop room "${opts.roomName}" (#${opts.roomCode})!`;

  if (canNativeShare()) {
    try {
      await navigator.share({
        title,
        text,
        url: opts.inviteUrl,
      });
      return 'shared';
    } catch {
      // User cancelled or share failed — fall back to clipboard
    }
  }

  await navigator.clipboard?.writeText(opts.inviteUrl).catch(() => undefined);
  return 'copied';
}
