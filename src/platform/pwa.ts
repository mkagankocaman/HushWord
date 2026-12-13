import { registerSW } from 'virtual:pwa-register';
import type { BeforeInstallPromptEvent } from '../types';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let swRegistered = false;

export function registerPWA(): void {
  if (swRegistered) return;
  swRegistered = true;

  if ('serviceWorker' in navigator) {
    try {
      registerSW({
        immediate: true,
        onRegisterError(error: unknown) {
          console.warn('Service Worker registration failed:', error);
        },
      });
    } catch (error) {
      console.warn('Service Worker registration failed:', error);
    }
  }
}

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

export interface PWAInstallController {
  promptInstall: () => Promise<boolean>;
  isAvailable: () => boolean;
  isStandalone: () => boolean;
}

export function initPWAInstall(
  onAvailabilityChange?: (available: boolean) => void,
): PWAInstallController {
  const notify = (available: boolean): void => {
    onAvailabilityChange?.(available);
  };

  if (isStandaloneMode()) {
    notify(false);
  } else {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferredPrompt = event as BeforeInstallPromptEvent;
      notify(true);
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      notify(false);
    });
  }

  return {
    async promptInstall(): Promise<boolean> {
      if (!deferredPrompt) return false;
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      const accepted = choice?.outcome === 'accepted';
      deferredPrompt = null;
      if (accepted) {
        notify(false);
      }
      return accepted;
    },
    isAvailable(): boolean {
      return deferredPrompt !== null && !isStandaloneMode();
    },
    isStandalone: isStandaloneMode,
  };
}
