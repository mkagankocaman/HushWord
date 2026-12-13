import { Undo2, createElement as createLucideElement } from 'lucide';
import { animate } from 'motion';
import type { Card, SwipeDir } from '../../types';
import { EdgeGlow } from './EdgeGlow';
import {
  type RunningAnimation,
  SwipeController,
  type SwipeVisualState,
  animateCardFlyOff,
  onAnimSettled,
  prefersReducedMotion,
} from './SwipeController';
import type { CommitDir } from './swipeMath';

export interface CardStackLabels {
  correct: string;
  forbidden: string;
  pass: string;
  noPass: string;
  undo: string;
  undoTitle: string;
}

export interface CardStackCallbacks {
  onCommit: (dir: Exclude<SwipeDir, null>) => void;
  onNoPassAttempt?: () => void;
  onThresholdCross?: (dir: Exclude<SwipeDir, null>) => void;
  onCardFlip?: () => void;
  canInteract: () => boolean;
  canPass: () => boolean;
  getLabels: () => CardStackLabels;
  onUndoClick: () => void;
}

interface CardNodeRefs {
  root: HTMLDivElement;
  undoBtn: HTMLButtonElement;
  undoLabel: HTMLSpanElement;
  stamp: HTMLSpanElement;
}

/**
 * Physical tabletop card deck component with:
 * - 2 decorative card-back layers underneath (zero word leakage in DOM)
 * - 3D flip reveal for new cards (backface-visibility: hidden)
 * - Unified pointer swipe + button fling animation pipeline
 * - Spring undo return from the exited direction
 */
export class CardStack {
  private readonly containerEl: HTMLElement;
  private readonly callbacks: CardStackCallbacks;
  private readonly edgeGlow: EdgeGlow;
  private readonly swipeController: SwipeController;

  private readonly deckEl: HTMLDivElement;
  private readonly stageEl: HTMLDivElement;

  private topCard: CardNodeRefs | null = null;
  private activeVisualDir: CommitDir | 'no-pass' | null = null;
  private undoEnabled = false;
  private flipLocked = false;
  private flipUnlockTimer: number | null = null;
  private noPassClearTimer: number | null = null;

  private activeEntranceAnim: RunningAnimation | null = null;
  private activeNudgeAnim: RunningAnimation | null = null;
  private readonly exitingAnims = new Set<RunningAnimation>();
  private destroyed = false;

  constructor(
    containerEl: HTMLElement,
    edgeGlowRoot: HTMLElement,
    callbacks: CardStackCallbacks,
  ) {
    this.containerEl = containerEl;
    this.callbacks = callbacks;
    this.edgeGlow = new EdgeGlow(edgeGlowRoot);

    this.deckEl = document.createElement('div');
    this.deckEl.className = 'deck';

    // Separate flat backing layer so 3D card flips inside .deck-stage never clip behind card backs.
    const backsEl = document.createElement('div');
    backsEl.className = 'deck-backs';
    backsEl.setAttribute('aria-hidden', 'true');
    backsEl.appendChild(this.createDecorativeBack('deck-slot-2'));
    backsEl.appendChild(this.createDecorativeBack('deck-slot-1'));

    this.stageEl = document.createElement('div');
    this.stageEl.className = 'deck-stage';

    this.deckEl.appendChild(backsEl);
    this.deckEl.appendChild(this.stageEl);

    this.containerEl.textContent = '';
    this.containerEl.appendChild(this.deckEl);

    this.swipeController = new SwipeController({
      edgeGlow: this.edgeGlow,
      canInteract: () => !this.destroyed && !this.flipLocked && this.callbacks.canInteract(),
      canPass: () => this.callbacks.canPass(),
      onDragStart: () => {
        if (this.noPassClearTimer !== null) {
          window.clearTimeout(this.noPassClearTimer);
          this.noPassClearTimer = null;
        }
        this.stopTopAnimations();
      },
      onVisualUpdate: (cardEl, state) => this.applyVisualState(cardEl, state),
      onThresholdCross: (dir) => this.callbacks.onThresholdCross?.(dir),
      onNoPassAttempt: () => this.callbacks.onNoPassAttempt?.(),
      onCommitFlyOut: (cardEl, dir, from, velocity) => {
        this.handleCommittedFlyOut(cardEl, dir, from, velocity);
      },
    });
  }

  /**
   * Renders a card on top of the deck.
   * - 'instant': immediate placement (turn start)
   * - 'flip': rises face-down from deck-slot-1 and flips to reveal front
   * - 'undo': springs back from the direction the undone card exited
   */
  showCard(
    card: Card,
    mode: 'instant' | 'flip' | 'undo' = 'instant',
    undoFromDir?: Exclude<SwipeDir, null>,
  ): void {
    if (this.destroyed) return;

    this.clearTimers();
    this.stopTopAnimations();
    // Preserve active edgeGlow.flash() across 'flip' transitions triggered by button/keyboard flings.
    if (mode !== 'flip') {
      this.edgeGlow.clear();
    }
    this.activeVisualDir = null;

    const previous = this.topCard;
    if (previous) {
      this.swipeController.detach();
      this.topCard = null;
      if (mode === 'undo') {
        this.animateRecedeToDeck(previous.root);
      } else {
        previous.root.remove();
      }
    }

    const nextRefs = this.createCardElement(card);
    this.topCard = nextRefs;
    this.stageEl.appendChild(nextRefs.root);
    this.swipeController.attach(nextRefs.root);

    if (mode === 'flip') {
      this.animateFlipIn(nextRefs.root);
    } else if (mode === 'undo') {
      this.animateUndoIn(nextRefs.root, undoFromDir);
    }
  }

  /**
   * Programmatically flings the active card off-screen (used by bottom buttons & keyboard)
   * and immediately notifies onCommit(dir) so buttons and swipe share one animation pipeline.
   */
  flingAndCommit(dir: Exclude<SwipeDir, null>): void {
    if (this.destroyed || !this.topCard) return;
    if (!this.callbacks.canInteract()) return;

    if (dir === 'pass' && !this.callbacks.canPass()) {
      this.nudgeNoPass();
      return;
    }

    const refs = this.topCard;
    this.clearTimers();
    this.stopTopAnimations();
    this.swipeController.detach();
    this.topCard = null;

    this.applyVisualState(refs.root, { dir, intensity: 1, crossed: true });
    this.edgeGlow.flash(dir, 'top');
    this.handleCommittedFlyOut(refs.root, dir, { x: 0, y: 0, rot: 0 }, { vx: 0, vy: 0 });
  }

  /**
   * Visual rubber-band nudge + muted "no pass" indicator when attempting to pass with 0 passes left.
   * Invokes callbacks.onNoPassAttempt so button and swipe paths trigger identical sound/haptics once.
   */
  nudgeNoPass(): void {
    if (this.destroyed) return;

    this.callbacks.onNoPassAttempt?.();

    const refs = this.topCard;
    if (!refs) return;

    if (this.noPassClearTimer !== null) {
      window.clearTimeout(this.noPassClearTimer);
      this.noPassClearTimer = null;
    }

    this.applyVisualState(refs.root, { dir: 'no-pass', intensity: 1, crossed: true });

    if (!prefersReducedMotion()) {
      if (this.activeNudgeAnim) {
        this.activeNudgeAnim.stop();
        this.activeNudgeAnim = null;
      }
      refs.root.style.willChange = 'transform';
      const anim = animate(
        refs.root,
        { y: [0, -18, 7, -3, 0] },
        { duration: 0.34, ease: 'easeOut' },
      );
      this.activeNudgeAnim = anim;
      onAnimSettled(anim, () => {
        if (this.activeNudgeAnim === anim) {
          this.activeNudgeAnim = null;
          refs.root.style.transform = '';
          refs.root.style.willChange = '';
        }
      });
    }

    this.noPassClearTimer = window.setTimeout(() => {
      this.noPassClearTimer = null;
      if (this.topCard === refs) {
        this.applyVisualState(refs.root, { dir: null, intensity: 0, crossed: false });
      }
    }, 520);
  }

  /** Enables or disables the in-card Undo button. */
  setUndoEnabled(enabled: boolean): void {
    this.undoEnabled = enabled;
    if (this.topCard) {
      this.syncUndoButton(this.topCard);
    }
  }

  /** Refreshes localised labels on the active card (e.g. after language switch). */
  updateLabels(): void {
    if (!this.topCard) return;
    const labels = this.callbacks.getLabels();
    this.topCard.undoBtn.setAttribute('title', labels.undoTitle);
    this.topCard.undoBtn.setAttribute('aria-label', labels.undoTitle);
    this.topCard.undoLabel.textContent = labels.undo;

    if (this.activeVisualDir) {
      this.topCard.stamp.textContent = this.getStampLabel(this.activeVisualDir, labels);
    }
  }

  /** Cancels any active drag, clears edge glow, and snaps the top card back to rest. */
  resetInteraction(): void {
    this.clearTimers();
    this.edgeGlow.clear();
    this.swipeController.reset();
    if (this.topCard) {
      this.applyVisualState(this.topCard.root, { dir: null, intensity: 0, crossed: false });
    }
  }

  /** Cleans up all listeners, animations, timers, and DOM nodes. */
  destroy(): void {
    this.destroyed = true;
    this.clearTimers();
    this.stopTopAnimations();
    for (const anim of this.exitingAnims) {
      anim.stop();
    }
    this.exitingAnims.clear();
    this.swipeController.detach();
    this.edgeGlow.destroy();
    this.topCard = null;
    this.containerEl.textContent = '';
  }

  private handleCommittedFlyOut(
    cardEl: HTMLElement,
    dir: CommitDir,
    from: { x: number; y: number; rot: number },
    velocity: { vx: number; vy: number },
  ): void {
    if (this.topCard?.root === cardEl) {
      this.topCard = null;
    }

    const anim = animateCardFlyOff(cardEl, dir, from, velocity, () => {
      this.exitingAnims.delete(anim);
      cardEl.remove();
    });
    this.exitingAnims.add(anim);

    // Fire commit immediately so score, sound, haptics, and next card flip feel instantaneous.
    this.callbacks.onCommit(dir);
  }

  private animateFlipIn(cardEl: HTMLDivElement): void {
    this.callbacks.onCardFlip?.();
    cardEl.style.willChange = 'transform, opacity';

    if (prefersReducedMotion()) {
      cardEl.style.opacity = '0';
      const anim = animate(
        cardEl,
        { opacity: [0, 1], y: [10, 0] },
        { duration: 0.18, ease: 'easeOut' },
      );
      this.activeEntranceAnim = anim;
      onAnimSettled(anim, () => {
        if (this.activeEntranceAnim === anim) {
          this.activeEntranceAnim = null;
          cardEl.style.opacity = '';
          cardEl.style.transform = '';
          cardEl.style.willChange = '';
        }
      });
      return;
    }

    // Lock pointer drag briefly while the card is still face-down (<90deg) to prevent accidental swipes.
    this.flipLocked = true;
    this.flipUnlockTimer = window.setTimeout(() => {
      this.flipUnlockTimer = null;
      this.flipLocked = false;
    }, 130);

    // Set face-down start transform synchronously to prevent any 1-frame flash of the word.
    cardEl.style.transform = 'translate3d(-9px, 11px, 0) scale(0.975) rotate(-2.8deg) rotateY(180deg)';

    const anim = animate(
      cardEl,
      {
        rotateY: [180, 0],
        scale: [0.975, 1],
        x: [-9, 0],
        y: [11, 0],
        rotate: [-2.8, 0],
      },
      { duration: 0.38, ease: [0.22, 1, 0.36, 1] },
    );
    this.activeEntranceAnim = anim;

    onAnimSettled(anim, () => {
      this.flipLocked = false;
      if (this.activeEntranceAnim === anim) {
        this.activeEntranceAnim = null;
        cardEl.style.transform = '';
        cardEl.style.willChange = '';
      }
    });
  }

  private animateUndoIn(cardEl: HTMLDivElement, fromDir?: Exclude<SwipeDir, null>): void {
    cardEl.style.willChange = 'transform, opacity';

    if (prefersReducedMotion()) {
      cardEl.style.opacity = '0';
      const anim = animate(cardEl, { opacity: [0, 1] }, { duration: 0.16, ease: 'easeOut' });
      this.activeEntranceAnim = anim;
      onAnimSettled(anim, () => {
        if (this.activeEntranceAnim === anim) {
          this.activeEntranceAnim = null;
          cardEl.style.opacity = '';
          cardEl.style.willChange = '';
        }
      });
      return;
    }

    const vw = window.innerWidth || 400;
    const vh = window.innerHeight || 720;

    let startX = -Math.min(vw * 0.65, 340);
    let startY = -10;
    let startRot = -11;

    if (fromDir === 'correct') {
      startX = Math.min(vw * 0.72, 380);
      startY = -12;
      startRot = 13;
    } else if (fromDir === 'forbidden') {
      startX = -Math.min(vw * 0.72, 380);
      startY = -12;
      startRot = -13;
    } else if (fromDir === 'pass') {
      startX = 0;
      startY = -Math.min(vh * 0.5, 360);
      startRot = -4;
    }

    cardEl.style.transform = `translate3d(${startX}px, ${startY}px, 0) rotate(${startRot}deg)`;
    cardEl.style.opacity = '0.45';

    const anim = animate(
      cardEl,
      {
        x: [startX, 0],
        y: [startY, 0],
        rotate: [startRot, 0],
        opacity: [0.45, 1],
      },
      { type: 'spring', stiffness: 420, damping: 30 },
    );
    this.activeEntranceAnim = anim;

    onAnimSettled(anim, () => {
      if (this.activeEntranceAnim === anim) {
        this.activeEntranceAnim = null;
        cardEl.style.transform = '';
        cardEl.style.opacity = '';
        cardEl.style.willChange = '';
      }
    });
  }

  private animateRecedeToDeck(cardEl: HTMLDivElement): void {
    cardEl.classList.remove('is-top');
    cardEl.classList.add('is-receding');
    cardEl.style.willChange = 'transform, opacity';

    const anim = prefersReducedMotion()
      ? animate(cardEl, { opacity: [1, 0] }, { duration: 0.14, ease: 'easeOut' })
      : animate(
          cardEl,
          { scale: [1, 0.955], y: [0, 10], opacity: [1, 0] },
          { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
        );

    this.exitingAnims.add(anim);
    onAnimSettled(anim, () => {
      this.exitingAnims.delete(anim);
      cardEl.remove();
    });
  }

  private createDecorativeBack(slotClass: string): HTMLDivElement {
    const back = document.createElement('div');
    back.className = `card-back ${slotClass}`;
    back.appendChild(this.createCardBackArtwork());
    return back;
  }

  private createCardBackArtwork(): HTMLDivElement {
    const pattern = document.createElement('div');
    pattern.className = 'card-back-pattern';

    const frame = document.createElement('div');
    frame.className = 'card-back-frame';

    const monogram = document.createElement('span');
    monogram.className = 'card-back-monogram';
    monogram.textContent = 'HW';

    frame.appendChild(monogram);
    pattern.appendChild(frame);
    return pattern;
  }

  private createCardElement(card: Card): CardNodeRefs {
    const labels = this.callbacks.getLabels();

    const root = document.createElement('div');
    root.className = 'card is-top';
    root.setAttribute('role', 'group');

    // Front face (cream paper + ink editorial typography)
    const front = document.createElement('div');
    front.className = 'card-face card-front';

    const innerFrame = document.createElement('div');
    innerFrame.className = 'card-inner-frame';

    const topRow = document.createElement('div');
    topRow.className = 'card-top-row';

    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'card-undo-btn';
    undoBtn.setAttribute('data-no-drag', 'true');
    undoBtn.setAttribute('title', labels.undoTitle);
    undoBtn.setAttribute('aria-label', labels.undoTitle);

    const undoIcon = createLucideElement(Undo2);
    undoIcon.setAttribute('class', 'card-undo-icon');
    undoIcon.setAttribute('width', '15');
    undoIcon.setAttribute('height', '15');
    undoIcon.setAttribute('stroke-width', '2.1');
    undoIcon.setAttribute('aria-hidden', 'true');

    const undoLabel = document.createElement('span');
    undoLabel.className = 'card-undo-label';
    undoLabel.textContent = labels.undo;

    undoBtn.appendChild(undoIcon);
    undoBtn.appendChild(undoLabel);
    undoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.undoEnabled || this.destroyed) return;
      this.callbacks.onUndoClick();
    });

    const stamp = document.createElement('span');
    stamp.className = 'card-stamp';
    stamp.setAttribute('aria-hidden', 'true');

    topRow.appendChild(undoBtn);
    topRow.appendChild(stamp);

    const wordRegion = document.createElement('div');
    wordRegion.className = 'card-word-region';
    wordRegion.setAttribute('aria-live', 'polite');
    wordRegion.setAttribute('aria-atomic', 'true');

    const wordEl = document.createElement('h2');
    wordEl.className = 'card-word';
    if (card.word.length > 20) {
      wordEl.classList.add('card-word--xlong');
    } else if (card.word.length > 13) {
      wordEl.classList.add('card-word--long');
    }
    wordEl.textContent = card.word;
    wordRegion.appendChild(wordEl);

    const divider = document.createElement('div');
    divider.className = 'card-divider';
    divider.setAttribute('aria-hidden', 'true');
    const dividerMark = document.createElement('span');
    dividerMark.className = 'card-divider-mark';
    divider.appendChild(dividerMark);

    const listEl = document.createElement('ul');
    listEl.className = 'card-forbidden-list';
    for (const forbiddenWord of card.forbidden) {
      const li = document.createElement('li');
      li.className = 'card-forbidden-item';
      li.textContent = forbiddenWord;
      listEl.appendChild(li);
    }

    innerFrame.appendChild(topRow);
    innerFrame.appendChild(wordRegion);
    innerFrame.appendChild(divider);
    innerFrame.appendChild(listEl);
    front.appendChild(innerFrame);

    // Back face (visible while flipping from 180deg -> 90deg)
    const backFace = document.createElement('div');
    backFace.className = 'card-face card-back-face';
    backFace.setAttribute('aria-hidden', 'true');
    backFace.appendChild(this.createCardBackArtwork());

    root.appendChild(front);
    root.appendChild(backFace);

    const refs: CardNodeRefs = { root, undoBtn, undoLabel, stamp };
    this.syncUndoButton(refs);
    return refs;
  }

  private syncUndoButton(refs: CardNodeRefs): void {
    refs.undoBtn.disabled = !this.undoEnabled;
    refs.undoBtn.setAttribute('aria-disabled', String(!this.undoEnabled));
    refs.undoBtn.classList.toggle('is-disabled', !this.undoEnabled);
  }

  private applyVisualState(cardEl: HTMLElement, state: SwipeVisualState): void {
    const stampEl = cardEl.querySelector<HTMLSpanElement>('.card-stamp');
    if (this.topCard?.root === cardEl) {
      this.activeVisualDir = state.dir;
    }

    if (!state.dir || state.intensity <= 0.05) {
      delete cardEl.dataset.swipe;
      delete cardEl.dataset.crossed;
      cardEl.style.removeProperty('--swipe-intensity');
      if (stampEl) {
        stampEl.style.opacity = '0';
        stampEl.style.transform = 'rotate(-3deg) scale(0.86)';
        stampEl.textContent = '';
      }
      return;
    }

    cardEl.dataset.swipe = state.dir;
    if (state.crossed) {
      cardEl.dataset.crossed = 'true';
    } else {
      delete cardEl.dataset.crossed;
    }
    cardEl.style.setProperty('--swipe-intensity', state.intensity.toFixed(3));

    if (stampEl) {
      const labels = this.callbacks.getLabels();
      stampEl.textContent = this.getStampLabel(state.dir, labels);

      // Reveal stamp progressively above 45% of threshold, locking crisply at full threshold.
      const stampAlpha = state.crossed
        ? 1
        : Math.max(0, Math.min(1, (state.intensity - 0.42) / 0.52));
      const stampScale = 0.88 + stampAlpha * 0.12;
      const stampTilt = state.dir === 'correct' ? 3 : -3;
      stampEl.style.opacity = stampAlpha.toFixed(3);
      stampEl.style.transform = `rotate(${stampTilt}deg) scale(${stampScale.toFixed(3)})`;
    }
  }

  private getStampLabel(dir: CommitDir | 'no-pass', labels: CardStackLabels): string {
    switch (dir) {
      case 'correct':
        return labels.correct;
      case 'forbidden':
        return labels.forbidden;
      case 'pass':
        return labels.pass;
      case 'no-pass':
        return labels.noPass;
    }
  }

  private stopTopAnimations(): void {
    if (this.activeEntranceAnim) {
      this.activeEntranceAnim.stop();
      this.activeEntranceAnim = null;
    }
    if (this.activeNudgeAnim) {
      this.activeNudgeAnim.stop();
      this.activeNudgeAnim = null;
    }
    this.flipLocked = false;
  }

  private clearTimers(): void {
    if (this.flipUnlockTimer !== null) {
      window.clearTimeout(this.flipUnlockTimer);
      this.flipUnlockTimer = null;
    }
    if (this.noPassClearTimer !== null) {
      window.clearTimeout(this.noPassClearTimer);
      this.noPassClearTimer = null;
    }
  }
}
