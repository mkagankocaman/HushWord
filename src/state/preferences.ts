import { soundManager } from '../audio/SoundManager';
import { haptics } from '../platform/haptics';
import { LEGACY_STORAGE_KEYS, STORAGE_KEYS, readStorageWithMigration, writeStorage } from './storage';

export interface PreferencesSnapshot {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
}

export type PreferencesListener = (prefs: PreferencesSnapshot) => void;

class PreferencesStore {
  private soundEnabled = true;
  private hapticsEnabled = true;
  private initialized = false;
  private listeners = new Set<PreferencesListener>();

  init(): void {
    if (this.initialized) return;
    this.initialized = true;

    const savedSound = readStorageWithMigration(
      STORAGE_KEYS.SOUND_ENABLED,
      LEGACY_STORAGE_KEYS.SOUND_ENABLED,
    );
    const savedHaptics = readStorageWithMigration(
      STORAGE_KEYS.HAPTICS_ENABLED,
      LEGACY_STORAGE_KEYS.HAPTICS_ENABLED,
    );

    this.soundEnabled = savedSound !== null ? savedSound === 'true' : true;
    this.hapticsEnabled = savedHaptics !== null ? savedHaptics === 'true' : true;

    soundManager.setEnabled(this.soundEnabled);
    haptics.setEnabled(this.hapticsEnabled);
    this.notify();
  }

  getSound(): boolean {
    return this.soundEnabled;
  }

  getHaptics(): boolean {
    return this.hapticsEnabled;
  }

  setSound(enabled: boolean, persist = true): void {
    this.soundEnabled = Boolean(enabled);
    soundManager.setEnabled(this.soundEnabled);
    if (persist) {
      writeStorage(STORAGE_KEYS.SOUND_ENABLED, String(this.soundEnabled));
    }
    this.notify();
  }

  setHaptics(enabled: boolean, persist = true): void {
    this.hapticsEnabled = Boolean(enabled);
    haptics.setEnabled(this.hapticsEnabled);
    if (persist) {
      writeStorage(STORAGE_KEYS.HAPTICS_ENABLED, String(this.hapticsEnabled));
    }
    this.notify();
  }

  subscribe(cb: PreferencesListener): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private notify(): void {
    const snapshot: PreferencesSnapshot = {
      soundEnabled: this.soundEnabled,
      hapticsEnabled: this.hapticsEnabled,
    };
    this.listeners.forEach((cb) => cb(snapshot));
  }
}

export const preferences = new PreferencesStore();
