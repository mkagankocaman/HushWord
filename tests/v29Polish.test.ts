import { describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import { TRANSLATIONS } from '../src/i18n/translations';

function readRepoFile(relFromTests: string): string {
  const proc = (
    globalThis as unknown as {
      process: {
        getBuiltinModule: (id: string) => {
          readFileSync: (fileUrl: URL, encoding: 'utf8') => string;
        };
      };
    }
  ).process;
  const fs = proc.getBuiltinModule('node:fs');
  return fs.readFileSync(new URL(relFromTests, import.meta.url), 'utf8');
}

function extractCssBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  return match?.[1] ?? '';
}

describe('HushWord v2.9 — Warm Tabletop Icon, Unified Action Console, Splash Deck & Guide Modal', () => {
  it('uses Warm Physical Tabletop colors and HW monogram in public/icons/icon.svg (zero legacy navy/neon)', () => {
    const iconSvg = readRepoFile('../public/icons/icon.svg');

    // Legacy v1 colors removed
    expect(iconSvg).not.toContain('#1e1b4b');
    expect(iconSvg).not.toContain('#6366f1');
    expect(iconSvg).not.toContain('#020617');
    expect(iconSvg).not.toContain('#f43f5e');

    // Warm tabletop palette present
    expect(iconSvg).toContain('#17110d');
    expect(iconSvg).toContain('#d9ccb0');
    expect(iconSvg).toContain('#d8a252');
    expect(iconSvg).toContain('#2a1f17');
    expect(iconSvg).toContain('aria-label="HushWord"');
  });

  it('styles .btn-action-group as a unified 3-column surface console mirroring .play-top-console without box-shadow transitions', () => {
    const controlsCss = readRepoFile('../src/styles/components/controls.css');

    const groupBlock = extractCssBlock(controlsCss, '.btn-action-group');
    expect(groupBlock).toContain('display: grid');
    expect(groupBlock).toContain('grid-template-columns: repeat(3, minmax(0, 1fr))');
    expect(groupBlock).toContain('background-color: var(--surface)');
    expect(groupBlock).toContain('border: 1px solid var(--border-subtle)');
    expect(groupBlock).toContain('box-shadow: var(--shadow-panel)');

    const dividerBlock = extractCssBlock(controlsCss, '.action-token + .action-token::before');
    expect(dividerBlock).toContain('width: 1px');

    const discBlock = extractCssBlock(controlsCss, '.action-token-disc');
    expect(discBlock).not.toContain('box-shadow');
  });

  it('renders the 3-card fanned Splash deck and diamond divider without a tagline', () => {
    const overlaysCss = readRepoFile('../src/styles/components/overlays.css');

    expect(indexHtml).toContain('class="splash-deck"');
    expect(indexHtml).toContain('class="splash-card-back splash-card-back-left"');
    expect(indexHtml).toContain('class="splash-card-back splash-card-back-right"');
    expect(indexHtml).toContain('class="splash-divider"');
    expect(indexHtml).toContain('class="splash-divider-diamond"');
    expect(indexHtml).not.toContain('splash-tagline');

    expect(extractCssBlock(overlaysCss, '.splash-deck')).toContain('position: relative');
    expect(extractCssBlock(overlaysCss, '.splash-divider-diamond')).toContain('rotate(45deg)');
  });

  it('wires #btn-open-guide, #guide-modal, new Lucide icons, and TR/EN guide translation parity', () => {
    const iconsTs = readRepoFile('../src/ui/icons.ts');

    for (const id of [
      'btn-open-guide',
      'guide-modal',
      'guide-modal-sheet',
      'guide-modal-title',
      'btn-guide-close',
      'guide-gestures-heading',
      'guide-gesture-correct-text',
      'guide-gesture-forbidden-text',
      'guide-gesture-pass-text',
      'guide-rules-heading',
      'guide-rule-1',
      'guide-rule-2',
      'guide-rule-3',
      'btn-guide-done',
    ]) {
      expect(indexHtml).toContain(`id="${id}"`);
    }

    expect(iconsTs).toContain('helpCircle: CircleHelp');
    expect(iconsTs).toContain('arrowLeft: ArrowLeft');
    expect(iconsTs).toContain('arrowUpDown: ArrowUpDown');

    const guideKeys = [
      'guideBtnTooltip',
      'guideModalTitle',
      'guideGesturesHeading',
      'guideGestureCorrect',
      'guideGestureForbidden',
      'guideGesturePass',
      'guideRulesHeading',
      'guideRule1',
      'guideRule2',
      'guideRule3',
      'guideDoneBtn',
    ] as const;

    for (const key of guideKeys) {
      expect(typeof TRANSLATIONS.tr[key]).toBe('string');
      expect(typeof TRANSLATIONS.en[key]).toBe('string');
      expect(TRANSLATIONS.tr[key].length).toBeGreaterThan(0);
      expect(TRANSLATIONS.en[key].length).toBeGreaterThan(0);
    }
  });
});
