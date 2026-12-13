export type HapticPattern =
  | 'correct'
  | 'tabu'
  | 'pass'
  | 'undo'
  | 'warning'
  | 'timeup'
  | 'tick'
  | 'nopass';

const WEB_VIBRATE_PATTERNS: Record<HapticPattern, number | number[]> = {
  correct: [35, 50, 70],
  tabu: [100, 50, 140],
  pass: 30,
  undo: [20, 35, 20],
  warning: 60,
  timeup: 150,
  tick: 12,
  nopass: [25, 30, 25],
};

class HapticsController {
  private enabled = true;

  setEnabled(enabled: boolean): void {
    this.enabled = Boolean(enabled);
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  async trigger(pattern: HapticPattern): Promise<void> {
    if (!this.enabled) return;

    // 1. Capacitor Native Haptics
    const capHaptics = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.Haptics : undefined;
    if (capHaptics) {
      try {
        switch (pattern) {
          case 'correct':
            await capHaptics.notification({ type: 'SUCCESS' });
            return;
          case 'tabu':
            await capHaptics.notification({ type: 'ERROR' });
            return;
          case 'pass':
            await capHaptics.impact({ style: 'MEDIUM' });
            return;
          case 'undo':
          case 'tick':
            await capHaptics.impact({ style: 'LIGHT' });
            return;
          case 'warning':
            await capHaptics.impact({ style: 'HEAVY' });
            return;
          case 'timeup':
          case 'nopass':
            await capHaptics.notification({ type: 'WARNING' });
            return;
        }
      } catch {
        // Fall through silently if native plugin fails
      }
    }

    // 2. Web Vibration API fallback
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(WEB_VIBRATE_PATTERNS[pattern] ?? 35);
      } catch {
        // Ignore blocked vibrate calls
      }
    }
  }
}

export const haptics = new HapticsController();
