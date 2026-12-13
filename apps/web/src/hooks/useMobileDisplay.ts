import { useCallback, useEffect, useRef, useState } from 'react';

export function useMobileDisplay({
  active,
  wakeLockEnabled,
}: {
  active: boolean;
  wakeLockEnabled: boolean;
}) {
  const canFullscreen =
    typeof document !== 'undefined' &&
    Boolean(document.documentElement?.requestFullscreen) &&
    Boolean(document.fullscreenEnabled ?? true);

  const wakeLockSupported =
    typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  );
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const sentinelRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (!canFullscreen) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen rejection on unsupported mobile browsers
    }
  }, [canFullscreen]);

  useEffect(() => {
    if (!wakeLockSupported) return;
    let cancelled = false;

    const release = async () => {
      const s = sentinelRef.current;
      sentinelRef.current = null;
      setWakeLockActive(false);
      if (s) {
        await s.release().catch(() => undefined);
      }
    };

    const requestLock = async () => {
      if (!active || !wakeLockEnabled || document.hidden || cancelled) return;
      try {
        const sentinel = await navigator.wakeLock?.request('screen');
        if (!sentinel) return;
        if (cancelled) {
          await sentinel.release().catch(() => undefined);
          return;
        }
        sentinelRef.current = sentinel;
        setWakeLockActive(true);
        sentinel.addEventListener?.('release', () => {
          if (sentinelRef.current === sentinel) {
            sentinelRef.current = null;
            setWakeLockActive(false);
          }
        });
      } catch {
        setWakeLockActive(false);
      }
    };

    if (active && wakeLockEnabled) {
      void requestLock();
    } else {
      void release();
    }

    const onVisibility = () => {
      if (!document.hidden && active && wakeLockEnabled && !sentinelRef.current) {
        void requestLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      void release();
    };
  }, [active, wakeLockEnabled, wakeLockSupported]);

  return {
    canFullscreen,
    isFullscreen,
    toggleFullscreen,
    wakeLockSupported,
    wakeLockActive,
  };
}
