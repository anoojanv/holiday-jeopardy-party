import { useEffect, useState } from 'react';

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

export interface WakeLockState {
  isSupported: boolean;
  isActive: boolean;
}

/**
 * Requests the Screen Wake Lock API so a laptop or cast TV never falls asleep
 * during Christmas game night. Automatically re-acquires when returning to a
 * visible tab and fails silently on unsupported browsers.
 */
export function useWakeLock(enabled: boolean): WakeLockState {
  const isSupported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof (navigator as unknown as NavigatorWithWakeLock).wakeLock?.request === 'function';

  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    if (!enabled || !isSupported) {
      setIsActive(false);
      return;
    }

    let cancelled = false;
    let sentinel: WakeLockSentinelLike | null = null;

    const handleRelease = () => {
      if (!cancelled) {
        setIsActive(false);
      }
      sentinel = null;
    };

    const requestLock = async () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      if (sentinel && !sentinel.released) return;

      try {
        const nav = navigator as unknown as NavigatorWithWakeLock;
        const nextSentinel = await nav.wakeLock?.request('screen');
        if (!nextSentinel) return;

        if (cancelled) {
          void nextSentinel.release().catch(() => {});
          return;
        }

        sentinel = nextSentinel;
        sentinel.addEventListener?.('release', handleRelease);
        setIsActive(true);
      } catch {
        if (!cancelled) {
          setIsActive(false);
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void requestLock();
      }
    };

    void requestLock();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (sentinel) {
        sentinel.removeEventListener?.('release', handleRelease);
        void sentinel.release().catch(() => {});
        sentinel = null;
      }
      setIsActive(false);
    };
  }, [enabled, isSupported]);

  return { isSupported, isActive };
}
