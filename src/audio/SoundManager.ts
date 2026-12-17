/**
 * Web Audio API sound playback engine for HushWord v2.
 *
 * Uses a single shared AudioContext, a master GainNode for click-free muting,
 * and pre-decoded AudioBuffer instances for zero-latency playback across
 * desktop, mobile browsers, PWA, and Capacitor WebViews.
 */

type SoundId =
  | 'correct'
  | 'tabu'
  | 'pass'
  | 'undo'
  | 'flip'
  | 'tick'
  | 'timeup'
  | 'start'
  | 'ui'
  | 'nopass';

type AudioFormat = 'webm' | 'mp3';

interface PlayOptions {
  gain?: number;
  playbackRate?: number;
}

interface WebkitAudioWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

const TIER_1_SOUNDS: readonly SoundId[] = ['ui', 'tick', 'start'];
const TIER_2_SOUNDS: readonly SoundId[] = [
  'correct',
  'tabu',
  'pass',
  'flip',
  'undo',
  'nopass',
  'timeup',
];

const MASTER_GAIN_LEVEL = 0.85;
const MUTE_RAMP_SECONDS = 0.015;

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private isEnabled = true;
  private format: AudioFormat;
  private readonly buffers = new Map<SoundId, AudioBuffer>();
  private readonly loading = new Map<SoundId, Promise<void>>();
  private readonly cueGains = new Map<number, GainNode>();
  private preloadStarted = false;

  constructor() {
    this.format = this.detectPreferredFormat();
  }

  /**
   * Unlocks/resumes the AudioContext on a user gesture and triggers
   * background prefetch + decoding of all sound buffers. Idempotent and safe.
   */
  init(): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;

      if (this.needsResume(ctx)) {
        void ctx.resume().catch(() => {
          // Ignore autoplay-policy rejections prior to a user gesture.
        });
      }

      if (!this.preloadStarted) {
        this.preloadStarted = true;
        this.preloadAll();
      }
    } catch {
      // Audio is non-critical; never block gameplay.
    }
  }

  /**
   * Enables or mutes audio playback smoothly without clicks/pops.
   */
  setEnabled(enabled: boolean): void {
    this.isEnabled = Boolean(enabled);
    if (!this.ctx || !this.masterGain) return;

    try {
      const now = this.ctx.currentTime;
      const target = this.isEnabled ? MASTER_GAIN_LEVEL : 0;
      this.masterGain.gain.cancelScheduledValues(now);
      if (this.ctx.state === 'running') {
        this.masterGain.gain.setTargetAtTime(target, now, MUTE_RAMP_SECONDS);
      } else {
        this.masterGain.gain.setValueAtTime(target, now);
      }
    } catch {
      // Ignore gain scheduling errors on unsupported/closing contexts.
    }
  }

  playCorrect(): void {
    this.play('correct', { gain: 0.82 });
  }

  playTabu(): void {
    this.play('tabu', { gain: 0.85 });
  }

  playPass(): void {
    this.play('pass', { gain: 0.78 });
  }

  playUndo(): void {
    this.play('undo', { gain: 0.76 });
  }

  playCardFlip(): void {
    this.play('flip', { gain: 0.68 });
  }

  playCountdownTick(): void {
    this.play('tick', { gain: 0.62, playbackRate: 0.94 });
  }

  /**
   * Plays an urgent final-seconds tick with a subtly rising pitch for 3 -> 2 -> 1.
   */
  playUrgentTick(secondsLeft?: number): void {
    let playbackRate = 1.15;
    let gain = 0.8;

    if (secondsLeft === 3) {
      playbackRate = 1.12;
      gain = 0.78;
    } else if (secondsLeft === 2) {
      playbackRate = 1.24;
      gain = 0.85;
    } else if (secondsLeft !== undefined && secondsLeft <= 1) {
      playbackRate = 1.38;
      gain = 0.92;
    }

    this.play('tick', { gain, playbackRate });
  }

  playTimeUp(): void {
    this.play('timeup', { gain: 0.9 });
  }

  /**
   * Plays a pre-turn 3-2-1 countdown tick with subtle ascending pitch.
   */
  playCountdownStep(stepNumber: number): void {
    let playbackRate = 1.0;
    let gain = 0.76;

    if (stepNumber >= 3) {
      playbackRate = 0.86;
      gain = 0.72;
    } else if (stepNumber === 2) {
      playbackRate = 1.0;
      gain = 0.78;
    } else if (stepNumber <= 1) {
      playbackRate = 1.18;
      gain = 0.86;
    }

    this.play('tick', { gain, playbackRate });
  }

  playStartChime(): void {
    this.play('start', { gain: 0.88 });
  }

  playUiTick(): void {
    this.play('ui', { gain: 0.7 });
  }

  playNoPass(): void {
    this.play('nopass', { gain: 0.82 });
  }

  private detectPreferredFormat(): AudioFormat {
    try {
      if (typeof Audio === 'undefined') return 'mp3';
      const probe = new Audio();
      const support = probe.canPlayType('audio/webm; codecs="opus"');
      return support === 'probably' ? 'webm' : 'mp3';
    } catch {
      return 'mp3';
    }
  }

  private resolveSoundUrl(name: SoundId, ext: AudioFormat): string {
    const rawBase =
      typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
        ? import.meta.env.BASE_URL
        : './';
    const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
    return `${base}sounds/${name}.${ext}`;
  }

  private needsResume(ctx: AudioContext): boolean {
    const state = ctx.state as string;
    return state === 'suspended' || state === 'interrupted';
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx && this.masterGain) return this.ctx;
    if (typeof window === 'undefined') return null;

    const AudioCtx =
      window.AudioContext ?? (window as WebkitAudioWindow).webkitAudioContext;
    if (!AudioCtx) return null;

    this.resetCueGains();
    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(
      this.isEnabled ? MASTER_GAIN_LEVEL : 0,
      this.ctx.currentTime,
    );
    this.masterGain.connect(this.ctx.destination);
    return this.ctx;
  }

  private resetCueGains(): void {
    for (const node of this.cueGains.values()) {
      try {
        node.disconnect();
      } catch {
        // Ignore if the previous AudioContext is already closed.
      }
    }
    this.cueGains.clear();
  }

  private getCueGain(ctx: AudioContext, masterGain: GainNode, gainValue: number): GainNode {
    let node = this.cueGains.get(gainValue);
    if (!node) {
      node = ctx.createGain();
      node.gain.setValueAtTime(gainValue, ctx.currentTime);
      node.connect(masterGain);
      this.cueGains.set(gainValue, node);
    }
    return node;
  }

  private preloadAll(): void {
    // Tier 1: sounds needed immediately for setup UI and 3-2-1 countdown.
    for (const id of TIER_1_SOUNDS) {
      void this.loadSound(id);
    }
    // Tier 2: in-game cues staggered 2 at a time after the gesture frame settles.
    void this.preloadTier2Chunked();
  }

  private async preloadTier2Chunked(): Promise<void> {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    for (let i = 0; i < TIER_2_SOUNDS.length; i += 2) {
      const chunk = TIER_2_SOUNDS.slice(i, i + 2);
      await Promise.all(chunk.map((id) => this.loadSound(id)));
    }
  }

  private loadSound(id: SoundId): Promise<void> {
    if (this.buffers.has(id)) return Promise.resolve();

    const existing = this.loading.get(id);
    if (existing) return existing;

    const promise = this.fetchAndDecode(id)
      .catch(() => {
        // Silent fallback if network/decode fails.
      })
      .finally(() => {
        this.loading.delete(id);
      });

    this.loading.set(id, promise);
    return promise;
  }

  private async fetchAndDecode(id: SoundId): Promise<void> {
    const ctx = this.ctx;
    if (!ctx || typeof fetch === 'undefined') return;

    const primaryFormat = this.format;
    const buffer = await this.tryDecodeFormat(ctx, id, primaryFormat);
    if (buffer) {
      this.buffers.set(id, buffer);
      return;
    }

    // Fallback to MP3 if WebM Opus decoding fails (e.g. older Safari WebViews).
    if (primaryFormat === 'webm') {
      this.format = 'mp3';
      const fallbackBuffer = await this.tryDecodeFormat(ctx, id, 'mp3');
      if (fallbackBuffer) {
        this.buffers.set(id, fallbackBuffer);
      }
    }
  }

  private async tryDecodeFormat(
    ctx: AudioContext,
    id: SoundId,
    ext: AudioFormat,
  ): Promise<AudioBuffer | null> {
    try {
      const response = await fetch(this.resolveSoundUrl(id, ext));
      if (!response.ok) return null;
      const arrayBuffer = await response.arrayBuffer();
      return await ctx.decodeAudioData(arrayBuffer);
    } catch {
      return null;
    }
  }

  private play(id: SoundId, options: PlayOptions = {}): void {
    if (!this.isEnabled) return;

    try {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) return;

      if (this.needsResume(ctx)) {
        void ctx.resume().catch(() => {
          // Ignore if called outside a user gesture.
        });
      }

      if (!this.preloadStarted) {
        this.preloadStarted = true;
        this.preloadAll();
      }

      const buffer = this.buffers.get(id);
      if (!buffer) {
        // Buffer still decoding or failed; graceful silent no-op.
        void this.loadSound(id);
        return;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      if (options.playbackRate !== undefined && options.playbackRate !== 1) {
        source.playbackRate.setValueAtTime(options.playbackRate, ctx.currentTime);
      }

      const gainValue = options.gain ?? 1;
      if (gainValue !== 1) {
        const cueGain = this.getCueGain(ctx, this.masterGain, gainValue);
        source.connect(cueGain);
      } else {
        source.connect(this.masterGain);
      }
      source.onended = () => {
        source.disconnect();
      };

      source.start(0);
    } catch {
      // Never let audio playback errors disrupt the game loop.
    }
  }
}

export const soundManager = new SoundManager();
