/**
 * Pure digit decomposition for the rolling timer display.
 * Clamps negative, NaN, and non-finite inputs safely to [0] and truncates fractions.
 */
export function splitDigits(value: number): number[] {
  if (!Number.isFinite(value) || value <= 0) {
    return [0];
  }

  const whole = Math.floor(value);
  if (whole <= 0) {
    return [0];
  }

  const digits: number[] = [];
  let n = whole;
  while (n > 0) {
    digits.push(n % 10);
    n = Math.floor(n / 10);
  }
  digits.reverse();
  return digits;
}

interface DigitSlot {
  el: HTMLSpanElement;
  strip: HTMLSpanElement;
  digit: number;
}

interface ExitingSlot {
  el: HTMLSpanElement;
  timerId: ReturnType<typeof setTimeout>;
}

const EXIT_CLEANUP_MS = 220;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Vertically rolling digit counter built on compositor-only `transform` transitions.
 * Preserves place-value alignment across digit-count changes (e.g. 10 -> 9, 100 -> 99)
 * and keeps screen-reader output clean via an `aria-hidden` visual track + `.rolling-number-sr`.
 */
export class RollingNumber {
  private readonly containerEl: HTMLElement;
  private readonly visualEl: HTMLSpanElement;
  private readonly srEl: HTMLSpanElement;
  private slots: DigitSlot[] = [];
  private readonly exitingSlots = new Set<ExitingSlot>();
  private currentValue: number | '∞' | null = null;
  private destroyed = false;

  constructor(containerEl: HTMLElement) {
    this.containerEl = containerEl;
    this.containerEl.classList.add('rolling-number');
    this.containerEl.textContent = '';

    this.visualEl = document.createElement('span');
    this.visualEl.className = 'rolling-number-visual';
    this.visualEl.setAttribute('aria-hidden', 'true');

    this.srEl = document.createElement('span');
    this.srEl.className = 'rolling-number-sr';

    this.containerEl.append(this.visualEl, this.srEl);
  }

  setValue(value: number | '∞', animate = true): void {
    if (this.destroyed) return;

    if (value === '∞') {
      if (this.currentValue === '∞') return;
      this.currentValue = '∞';
      this.clearExitingSlots();
      this.slots = [];
      this.visualEl.textContent = '';

      const staticEl = document.createElement('span');
      staticEl.className = 'roll-static';
      staticEl.textContent = '∞';
      this.visualEl.appendChild(staticEl);
      this.srEl.textContent = '∞';
      return;
    }

    const digits = splitDigits(value);
    const normalized = digits.reduce((acc, d) => acc * 10 + d, 0);
    if (this.currentValue === normalized) return;

    const shouldAnimate =
      animate &&
      this.currentValue !== null &&
      this.currentValue !== '∞' &&
      !prefersReducedMotion();

    this.currentValue = normalized;
    this.srEl.textContent = String(normalized);

    if (!shouldAnimate) {
      this.renderInstant(digits);
      return;
    }

    this.updateAnimated(digits);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.clearExitingSlots();
    this.slots = [];
    this.currentValue = null;
    this.visualEl.remove();
    this.srEl.remove();
    this.containerEl.classList.remove('rolling-number');
  }

  private createDigitSlot(initialDigit: number): DigitSlot {
    const el = document.createElement('span');
    el.className = 'roll-digit';

    const strip = document.createElement('span');
    strip.className = 'roll-digit-strip';

    for (let d = 0; d <= 9; d++) {
      const cell = document.createElement('span');
      cell.className = 'roll-digit-cell';
      cell.textContent = String(d);
      strip.appendChild(cell);
    }

    // Position the strip before DOM insertion so initial placement never transitions.
    strip.style.transform = `translateY(-${initialDigit}em)`;
    el.appendChild(strip);

    return { el, strip, digit: initialDigit };
  }

  private renderInstant(digits: number[]): void {
    this.clearExitingSlots();
    this.slots = [];
    this.visualEl.textContent = '';

    const frag = document.createDocumentFragment();
    for (const digit of digits) {
      const slot = this.createDigitSlot(digit);
      this.slots.push(slot);
      frag.appendChild(slot.el);
    }
    this.visualEl.appendChild(frag);
  }

  private updateAnimated(digits: number[]): void {
    const prevCount = this.slots.length;
    const nextCount = digits.length;

    if (prevCount === 0) {
      this.renderInstant(digits);
      return;
    }

    // Align from the least-significant (rightmost) digit so 10 -> 9 collapses the leading '1'
    // while the ones slot smoothly rolls 0 -> 9.
    if (nextCount < prevCount) {
      const removeCount = prevCount - nextCount;
      const removed = this.slots.splice(0, removeCount);
      for (const slot of removed) {
        this.animateSlotOut(slot.el);
      }
    } else if (nextCount > prevCount) {
      this.clearExitingSlots();
      const addCount = nextCount - prevCount;
      const firstExisting = this.slots[0]?.el ?? null;
      const added: DigitSlot[] = [];
      for (let i = 0; i < addCount; i++) {
        const slot = this.createDigitSlot(digits[i]);
        added.push(slot);
        this.visualEl.insertBefore(slot.el, firstExisting);
      }
      this.slots = [...added, ...this.slots];
    }

    for (let i = 0; i < nextCount; i++) {
      const slot = this.slots[i];
      const nextDigit = digits[i];
      if (slot.digit !== nextDigit) {
        slot.digit = nextDigit;
        slot.strip.style.transform = `translateY(-${nextDigit}em)`;
      }
    }
  }

  private animateSlotOut(el: HTMLSpanElement): void {
    el.classList.add('is-exiting');

    const cleanup = (): void => {
      clearTimeout(entry.timerId);
      el.removeEventListener('transitionend', onTransitionEnd);
      this.exitingSlots.delete(entry);
      el.remove();
    };

    const onTransitionEnd = (event: TransitionEvent): void => {
      if (event.target === el && (event.propertyName === 'max-width' || event.propertyName === 'opacity')) {
        cleanup();
      }
    };

    const entry: ExitingSlot = {
      el,
      timerId: setTimeout(cleanup, EXIT_CLEANUP_MS),
    };

    this.exitingSlots.add(entry);
    el.addEventListener('transitionend', onTransitionEnd);
  }

  private clearExitingSlots(): void {
    for (const entry of this.exitingSlots) {
      clearTimeout(entry.timerId);
      entry.el.remove();
    }
    this.exitingSlots.clear();
  }
}
