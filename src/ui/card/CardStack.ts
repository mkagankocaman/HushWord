import { Undo2, createElement as createLucideElement } from 'lucide';
import { animate } from 'motion';
import type { Card, SwipeDir } from '../../types';
import { EdgeGlow } from './EdgeGlow';
import { fitCardWord, renderWordTokens } from './fitText';
import {
  type RunningAnimation,
  SwipeController,
  type SwipeVisualState,
  animateCardFlyOff,
  onAnimSettled,
  prefersReducedMotion,
} from './SwipeController';
import {
  ADVANCE_CROSSFADE_MS,
  ADVANCE_LOCK_MS,
  ADVANCE_REVEAL_DELAY_MS,
  type CommitDir,
} from './swipeMath';

export type CardShowMode = 'instant' | 'advance' | 'undo';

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
  front: HTMLDivElement;
  backFace: HTMLDivElement | null;
  wordRegion: HTMLDivElement;
  wordEl: HTMLHeadingElement;
  undoBtn: HTMLButtonElement;
  undoLabel: HTMLSpanElement;
  stamp: HTMLSpanElement;
}

/**
 * Physical tabletop card deck component with:
 * - 2 decorative card-back layers underneath (zero word leakage in DOM)
 * - Body-level fixed fly-layer so committed cards exit cleanly past viewport edges without clipping
 * - Flat deck-advance reveal (no 3D flip): next card slides up face-down from deck-slot-1 and
 *   cross-fades its front content only once seated
 * - Spring undo return from the exited direction
 */
export class CardStack {
  private readonly containerEl: HTMLElement;
  private readonly callbacks: CardStackCallbacks;
  private readonly edgeGlow: EdgeGlow;
  private readonly swipeController: SwipeController;

  private readonly deckEl: HTMLDivElement;
  private readonly slot1El: HTMLDivElement;
  private readonly slot2El: HTMLDivElement;
  private readonly stageEl: HTMLDivElement;
  private readonly flyLayerEl: HTMLDivElement;

  private topCard: CardNodeRefs | null = null;
  private activeVisualDir: CommitDir | 'no-pass' | null = null;
  private undoEnabled = false;
  private advanceLocked = false;

  private advanceRevealTimer: number | null = null;
  private advanceUnlockTimer: number | null = null;
  private noPassClearTimer: number | null = null;
  private refitRafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private activeEntranceAnim: RunningAnimation | null = null;
  private activeNudgeAnim: RunningAnimation | null = null;
  private slot1ShiftAnim: RunningAnimation | null = null;
  private slot2ShiftAnim: RunningAnimation | null = null;
  private readonly activeRevealAnims = new Set<RunningAnimation>();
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

    const backsEl = document.createElement('div');
    backsEl.className = 'deck-backs';
    backsEl.setAttribute('aria-hidden', 'true');
    this.slot2El = this.createDecorativeBack('deck-slot-2');
    this.slot1El = this.createDecorativeBack('deck-slot-1');
    backsEl.appendChild(this.slot2El);
    backsEl.appendChild(this.slot1El);

    this.stageEl = document.createElement('div');
    this.stageEl.className = 'deck-stage';

    this.deckEl.appendChild(backsEl);
    this.deckEl.appendChild(this.stageEl);

    this.containerEl.textContent = '';
    this.containerEl.appendChild(this.deckEl);

    // Body-level fixed layer so flying cards never clip against #app padding or overflow rules.
    this.flyLayerEl = document.createElement('div');
    this.flyLayerEl.className = 'card-fly-layer';
    this.flyLayerEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(this.flyLayerEl);

    this.swipeController = new SwipeController({
      edgeGlow: this.edgeGlow,
      canInteract: () => !this.destroyed && !this.advanceLocked && this.callbacks.canInteract(),
      canPass: () => this.callbacks.canPass(),
      onDragStart: () => {
        if (this.noPassClearTimer !== null) {
          window.clearTimeout(this.noPassClearTimer);
          this.noPassClearTimer = null;
        }
        this.stopTopAnimations();
        if (this.topCard) {
          this.ensureCardRevealed(this.topCard);
        }
      },
      onVisualUpdate: (cardEl, state) => this.applyVisualState(cardEl, state),
      onThresholdCross: (dir) => this.callbacks.onThresholdCross?.(dir),
      onNoPassAttempt: () => this.callbacks.onNoPassAttempt?.(),
      onCommitFlyOut: (cardEl, dir, from, velocity) => {
        this.handleCommittedFlyOut(cardEl, dir, from, velocity);
      },
    });

    // Re-fit active card word once web fonts finish loading (e.g. Fraunces Variable).
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!this.destroyed) {
          this.scheduleRefitTopCard();
        }
      });
    }

    // Re-fit active card word cleanly when the deck container or viewport resizes.
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.scheduleRefitTopCard();
      });
      this.resizeObserver.observe(this.stageEl);
    }
    window.addEventListener('resize', this.handleViewportResize);
    window.addEventListener('orientationchange', this.handleViewportResize);
  }

  /**
   * Renders a card on top of the deck.
   * - 'instant': immediate placement (turn start)
   * - 'advance': slides forward face-down from deck-slot-1 and cross-fades to reveal once seated
   * - 'undo': springs back from the direction the undone card exited
   */
  showCard(
    card: Card,
    mode: CardShowMode = 'instant',
    undoFromDir?: Exclude<SwipeDir, null>,
  ): void {
    if (this.destroyed) return;

    this.clearTimers();
    this.stopTopAnimations();
    // Preserve active edgeGlow.flash() across 'advance' transitions triggered by button/keyboard flings.
    if (mode !== 'advance') {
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

    const withCoverBack = mode === 'advance';
    const nextRefs = this.createCardElement(card, withCoverBack);
    this.topCard = nextRefs;
    this.stageEl.appendChild(nextRefs.root);
    fitCardWord(nextRefs.wordEl, nextRefs.wordRegion);
    this.swipeController.attach(nextRefs.root);

    if (mode === 'advance') {
      this.animateDeckShift();
      this.animateAdvanceIn(nextRefs);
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
    if (this.advanceLocked || !this.callbacks.canInteract()) return;

    if (dir === 'pass' && !this.callbacks.canPass()) {
      this.nudgeNoPass();
      return;
    }

    const refs = this.topCard;
    this.clearTimers();
    this.stopTopAnimations();
    this.ensureCardRevealed(refs);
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
      this.ensureCardRevealed(this.topCard);
      this.applyVisualState(this.topCard.root, { dir: null, intensity: 0, crossed: false });
    }
  }

  /** Cleans up all listeners, animations, timers, and DOM nodes including the body fly-layer. */
  destroy(): void {
    this.destroyed = true;
    this.clearTimers();
    if (this.refitRafId !== null) {
      window.cancelAnimationFrame(this.refitRafId);
      this.refitRafId = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.handleViewportResize);
    window.removeEventListener('orientationchange', this.handleViewportResize);
    this.stopTopAnimations();
    this.stopDeckShiftAnimations();
    for (const anim of this.exitingAnims) {
      anim.stop();
    }
    this.exitingAnims.clear();
    this.swipeController.detach();
    this.edgeGlow.destroy();
    this.flyLayerEl.remove();
    this.topCard = null;
    this.containerEl.textContent = '';
  }

  private readonly handleViewportResize = (): void => {
    this.scheduleRefitTopCard();
  };

  private scheduleRefitTopCard(): void {
    if (this.destroyed || !this.topCard || this.refitRafId !== null) return;
    this.refitRafId = window.requestAnimationFrame(() => {
      this.refitRafId = null;
      if (!this.destroyed && this.topCard) {
        fitCardWord(this.topCard.wordEl, this.topCard.wordRegion);
      }
    });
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

    // Reparent into the fixed body-level fly-layer using .deck-stage's untransformed rect
    // so the card retains its exact screen position & tilt with zero jump and zero clipping.
    const stageRect = this.stageEl.getBoundingClientRect();
    cardEl.style.position = 'fixed';
    cardEl.style.left = `${stageRect.left}px`;
    cardEl.style.top = `${stageRect.top}px`;
    cardEl.style.right = 'auto';
    cardEl.style.bottom = 'auto';
    cardEl.style.width = `${stageRect.width}px`;
    cardEl.style.height = `${stageRect.height}px`;
    cardEl.style.margin = '0';
    cardEl.style.transform = `translate3d(${from.x}px, ${from.y}px, 0) rotate(${from.rot}deg)`;
    this.flyLayerEl.appendChild(cardEl);

    const cardSize = {
      width: stageRect.width > 0 ? stageRect.width : 320,
      height: stageRect.height > 0 ? stageRect.height : 440,
    };

    const anim = animateCardFlyOff(cardEl, dir, from, velocity, cardSize, () => {
      this.exitingAnims.delete(anim);
      cardEl.remove();
    });
    this.exitingAnims.add(anim);

    // Fire commit immediately so score, sound, haptics, and next card advance feel instantaneous.
    this.callbacks.onCommit(dir);
  }

  /** Shifts the two decorative card backs forward by one stack step to convey physical depth. */
  private animateDeckShift(): void {
    this.stopDeckShiftAnimations();
    if (prefersReducedMotion()) return;

    this.slot1El.style.willChange = 'transform';
    const shift1 = animate(
      this.slot1El,
      {
        x: [10, -9],
        y: [20, 11],
        rotate: [3.2, -2.8],
        scale: [0.955, 0.975],
      },
      { type: 'spring', stiffness: 220, damping: 26 },
    );
    this.slot1ShiftAnim = shift1;
    onAnimSettled(shift1, () => {
      if (this.slot1ShiftAnim === shift1) {
        this.slot1ShiftAnim = null;
        this.slot1El.style.transform = '';
        this.slot1El.style.willChange = '';
      }
    });

    this.slot2El.style.willChange = 'transform, opacity';
    const shift2 = animate(
      this.slot2El,
      {
        x: [15, 10],
        y: [26, 20],
        rotate: [4.1, 3.2],
        scale: [0.93, 0.955],
        opacity: [0.45, 1],
      },
      { duration: 0.34, ease: [0.22, 1, 0.36, 1] },
    );
    this.slot2ShiftAnim = shift2;
    onAnimSettled(shift2, () => {
      if (this.slot2ShiftAnim === shift2) {
        this.slot2ShiftAnim = null;
        this.slot2El.style.transform = '';
        this.slot2El.style.opacity = '';
        this.slot2El.style.willChange = '';
      }
    });
  }

  /**
   * Advances the next card flat from deck-slot-1 face-down (front hidden via visibility: hidden),
   * then cross-fades back -> front once seated (~170ms) with zero 3D rotation.
   */
  private animateAdvanceIn(refs: CardNodeRefs): void {
    this.callbacks.onCardFlip?.();

    const cardEl = refs.root;
    cardEl.style.willChange = 'transform';

    if (prefersReducedMotion()) {
      this.advanceLocked = true;
      this.runCrossFadeReveal(refs);
      this.advanceUnlockTimer = window.setTimeout(() => {
        this.advanceUnlockTimer = null;
        this.advanceLocked = false;
      }, ADVANCE_CROSSFADE_MS);
      return;
    }

    // Lock swipe interaction while advancing/revealing (~240ms) so unseen cards cannot be swiped.
    this.advanceLocked = true;
    this.advanceUnlockTimer = window.setTimeout(() => {
      this.advanceUnlockTimer = null;
      this.advanceLocked = false;
    }, ADVANCE_LOCK_MS);

    // Synchronously start at deck-slot-1 resting coordinates (flat 2D transform, zero rotateY).
    cardEl.style.transform = 'translate3d(-9px, 11px, 0) rotate(-2.8deg) scale(0.975)';

    const anim = animate(
      cardEl,
      {
        x: [-9, 0],
        y: [11, 0],
        rotate: [-2.8, 0],
        scale: [0.975, 1],
      },
      { type: 'spring', stiffness: 240, damping: 26 },
    );
    this.activeEntranceAnim = anim;

    onAnimSettled(anim, () => {
      if (this.activeEntranceAnim === anim) {
        this.activeEntranceAnim = null;
        cardEl.style.transform = '';
        cardEl.style.willChange = '';
      }
    });

    // Reveal word content via smooth cross-fade once the card has nearly seated at rest.
    this.advanceRevealTimer = window.setTimeout(() => {
      this.advanceRevealTimer = null;
      if (this.topCard === refs && !this.destroyed) {
        this.runCrossFadeReveal(refs);
      }
    }, ADVANCE_REVEAL_DELAY_MS);
  }

  private runCrossFadeReveal(refs: CardNodeRefs): void {
    const duration = ADVANCE_CROSSFADE_MS / 1000;
    const { front, backFace } = refs;

    front.style.visibility = 'visible';
    front.style.willChange = 'opacity';

    const frontAnim = animate(front, { opacity: [0, 1] }, { duration, ease: 'easeOut' });
    this.activeRevealAnims.add(frontAnim);
    onAnimSettled(frontAnim, () => {
      this.activeRevealAnims.delete(frontAnim);
      front.style.opacity = '';
      front.style.visibility = '';
      front.style.willChange = '';
    });

    if (backFace) {
      backFace.style.willChange = 'opacity';
      const backAnim = animate(backFace, { opacity: [1, 0] }, { duration, ease: 'easeOut' });
      this.activeRevealAnims.add(backAnim);
      onAnimSettled(backAnim, () => {
        this.activeRevealAnims.delete(backAnim);
        backFace.remove();
        if (refs.backFace === backFace) {
          refs.backFace = null;
        }
      });
    }
  }

  /** Immediately completes any pending cover cross-fade so front content is clean and visible. */
  private ensureCardRevealed(refs: CardNodeRefs): void {
    if (this.advanceRevealTimer !== null) {
      window.clearTimeout(this.advanceRevealTimer);
      this.advanceRevealTimer = null;
    }
    for (const anim of this.activeRevealAnims) {
      anim.stop();
    }
    this.activeRevealAnims.clear();

    refs.front.style.visibility = '';
    refs.front.style.opacity = '';
    refs.front.style.willChange = '';
    if (refs.backFace) {
      refs.backFace.remove();
      refs.backFace = null;
    }
  }

  private animateUndoIn(cardEl: HTMLDivElement, fromDir?: Exclude<SwipeDir, null>): void {
    cardEl.style.willChange = 'transform, opacity';

    if (prefersReducedMotion()) {
      cardEl.style.opacity = '0';
      const anim = animate(cardEl, { opacity: [0, 1] }, { duration: 0.15, ease: 'easeOut' });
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
      { type: 'spring', stiffness: 260, damping: 26 },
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
          { x: [0, -9], y: [0, 11], rotate: [0, -2.8], scale: [1, 0.975], opacity: [1, 0] },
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

  private createCardElement(card: Card, withCoverBack: boolean): CardNodeRefs {
    const labels = this.callbacks.getLabels();

    const root = document.createElement('div');
    root.className = 'card is-top';
    root.setAttribute('role', 'group');

    // Front face (muted matte warm-sand paper + dark ink editorial typography)
    const front = document.createElement('div');
    front.className = 'card-face card-front';
    if (withCoverBack) {
      // Strictly hidden while sliding forward from behind the deck (privacy rule).
      front.style.opacity = '0';
      front.style.visibility = 'hidden';
    }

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
    renderWordTokens(wordEl, card.word);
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
    root.appendChild(front);

    // Optional flat card-back cover sheet used only during 'advance' reveal (removed after fade).
    let backFace: HTMLDivElement | null = null;
    if (withCoverBack) {
      backFace = document.createElement('div');
      backFace.className = 'card-face card-back-face';
      backFace.setAttribute('aria-hidden', 'true');
      backFace.appendChild(this.createCardBackArtwork());
      root.appendChild(backFace);
    }

    const refs: CardNodeRefs = {
      root,
      front,
      backFace,
      wordRegion,
      wordEl,
      undoBtn,
      undoLabel,
      stamp,
    };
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
    for (const anim of this.activeRevealAnims) {
      anim.stop();
    }
    this.activeRevealAnims.clear();
    this.advanceLocked = false;
  }

  private stopDeckShiftAnimations(): void {
    if (this.slot1ShiftAnim) {
      this.slot1ShiftAnim.stop();
      this.slot1ShiftAnim = null;
    }
    if (this.slot2ShiftAnim) {
      this.slot2ShiftAnim.stop();
      this.slot2ShiftAnim = null;
    }
    this.slot1El.style.transform = '';
    this.slot1El.style.willChange = '';
    this.slot2El.style.transform = '';
    this.slot2El.style.opacity = '';
    this.slot2El.style.willChange = '';
  }

  private clearTimers(): void {
    if (this.advanceRevealTimer !== null) {
      window.clearTimeout(this.advanceRevealTimer);
      this.advanceRevealTimer = null;
    }
    if (this.advanceUnlockTimer !== null) {
      window.clearTimeout(this.advanceUnlockTimer);
      this.advanceUnlockTimer = null;
    }
    if (this.noPassClearTimer !== null) {
      window.clearTimeout(this.noPassClearTimer);
      this.noPassClearTimer = null;
    }
  }
}
