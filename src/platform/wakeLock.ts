let wakeLockSentinel: WakeLockSentinel | null = null;

export async function requestWakeLock(): Promise<void> {
  if (
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof navigator.wakeLock?.request === 'function'
  ) {
    try {
      if (!wakeLockSentinel || wakeLockSentinel.released) {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
        wakeLockSentinel.addEventListener('release', () => {
          wakeLockSentinel = null;
        });
      }
    } catch {
      // Silently ignore in low-power mode or unsupported environments
    }
  }
}

export async function releaseWakeLock(): Promise<void> {
  if (wakeLockSentinel) {
    try {
      await wakeLockSentinel.release();
    } catch {
      // Ignore already released sentinel errors
    }
    wakeLockSentinel = null;
  }
}

export interface VisibilityWakeLockHooks {
  isActivePlay: () => boolean;
  onBackgroundDuringPlay: () => void;
}

/**
 * Auto-pauses when the app/tab moves to the background during active play
 * and re-acquires the screen wake lock when returning to foreground.
 */
export function initVisibilityWakeLock(hooks: VisibilityWakeLockHooks): () => void {
  const onVisibilityChange = (): void => {
    if (document.visibilityState === 'visible') {
      if (hooks.isActivePlay()) {
        void requestWakeLock();
      }
    } else {
      if (hooks.isActivePlay()) {
        hooks.onBackgroundDuringPlay();
      }
      void releaseWakeLock();
    }
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  return () => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
