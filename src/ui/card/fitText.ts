/** Minimum auto-fitted font size (px) for card target words. */
export const MIN_CARD_WORD_PX = 15;

/** Default binary-search precision step (px). */
export const FIT_TEXT_STEP_PX = 0.5;

/**
 * Pure binary-search solver that finds the largest font size in [min, max]
 * satisfying `fits(px)` within `step` precision. Never returns below `min`.
 */
export function computeFitFontSize(
  fits: (px: number) => boolean,
  min: number,
  max: number,
  step = FIT_TEXT_STEP_PX,
): number {
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return MIN_CARD_WORD_PX;
  }
  if (max <= min) {
    return min;
  }

  const safeStep = Number.isFinite(step) && step > 0 ? step : FIT_TEXT_STEP_PX;

  if (fits(max)) {
    return max;
  }
  if (!fits(min)) {
    return min;
  }

  let lo = min;
  let hi = max;
  while (hi - lo > safeStep) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  return lo;
}

/**
 * Splits a card target word into atomic non-breaking `.card-word-token` spans
 * separated by regular spaces so single words never split mid-word while
 * multi-word phrases wrap cleanly between words.
 */
export function renderWordTokens(wordEl: HTMLElement, rawWord: string): HTMLSpanElement[] {
  wordEl.dataset.word = rawWord;
  wordEl.textContent = '';

  const parts = rawWord.trim().split(/\s+/).filter(Boolean);
  const tokens: HTMLSpanElement[] = [];

  parts.forEach((part, index) => {
    if (index > 0) {
      wordEl.appendChild(document.createTextNode(' '));
    }
    const span = document.createElement('span');
    span.className = 'card-word-token';
    span.textContent = part;
    wordEl.appendChild(span);
    tokens.push(span);
  });

  return tokens;
}

/**
 * Measures and auto-fits `wordEl` inside `regionEl` so:
 * - No individual word token ever overflows horizontally or breaks mid-word.
 * - Multi-word phrases stay within at most 2 lines.
 * Uses layout metrics (`clientWidth`, `offsetWidth`, `scrollHeight`) which remain
 * accurate even while a card is advancing with `scale(...)` or `visibility: hidden`.
 */
export function fitCardWord(wordEl: HTMLElement, regionEl: HTMLElement): void {
  const rawWord = wordEl.dataset.word ?? wordEl.textContent ?? '';
  let tokens = Array.from(wordEl.querySelectorAll<HTMLSpanElement>('.card-word-token'));
  const expectedParts = rawWord.trim().split(/\s+/).filter(Boolean);

  if (
    tokens.length !== expectedParts.length ||
    tokens.some((token, idx) => token.textContent !== expectedParts[idx])
  ) {
    tokens = renderWordTokens(wordEl, rawWord);
  }

  if (tokens.length === 0) {
    wordEl.style.fontSize = '';
    return;
  }

  const regionStyle = window.getComputedStyle(regionEl);
  const padLeft = parseFloat(regionStyle.paddingLeft) || 0;
  const padRight = parseFloat(regionStyle.paddingRight) || 0;
  const availableWidth = regionEl.clientWidth - padLeft - padRight;

  // Skip measurement if the card region is not laid out yet (e.g. hidden screen).
  if (availableWidth <= 0) {
    return;
  }

  // Clear inline override to read the responsive CSS clamp() upper bound.
  wordEl.style.fontSize = '';
  const maxPx = parseFloat(window.getComputedStyle(wordEl).fontSize);
  if (!Number.isFinite(maxPx) || maxPx <= MIN_CARD_WORD_PX) {
    return;
  }

  const maxTokenWidth = Math.max(0, availableWidth - 1);

  const fits = (px: number): boolean => {
    wordEl.style.fontSize = `${px}px`;

    for (const token of tokens) {
      if (token.offsetWidth > maxTokenWidth) {
        return false;
      }
    }

    // Keep multi-word phrases within at most 2 lines (single tokens are already nowrap).
    const maxHeight = Math.ceil(px * 1.15 * 2) + 4;
    if (wordEl.scrollHeight > maxHeight) {
      return false;
    }

    return wordEl.scrollWidth <= availableWidth + 1;
  };

  const fitted = computeFitFontSize(fits, MIN_CARD_WORD_PX, maxPx, FIT_TEXT_STEP_PX);
  if (fitted < maxPx) {
    wordEl.style.fontSize = `${fitted}px`;
  } else {
    wordEl.style.fontSize = '';
  }
}
