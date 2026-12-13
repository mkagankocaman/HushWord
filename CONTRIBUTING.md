# Contributing to HushWord

Thank you for your interest in contributing to **HushWord**! Whether you are adding original word cards, translating the interface into a new language, fixing a bug, or improving accessibility, we appreciate your help.

---

## Local Setup

HushWord v2 is built with **Vite** and **TypeScript** (no UI framework). Requires **Node.js 20.19+**.

1. Fork and clone the repository:
   ```bash
   git clone https://github.com/mkagankocaman/hushword.git
   cd hushword
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the Vite dev server:
   ```bash
   npm run dev
   ```
4. Open the local URL shown in your terminal (default `http://localhost:5173`) and test changes live.

---

## Card Dataset Schema & Content Guidelines

Card decks are standard JSON arrays located in `src/decks/<lang>.json` (currently `src/decks/tr.json` and `src/decks/en.json`):

```json
[
  {
    "id": 1,
    "word": "ECLIPSE",
    "forbidden": [
      "SUN",
      "MOON",
      "SHADOW",
      "DARK",
      "SKY"
    ]
  }
]
```

### Schema Rules
- `id`: Sequential positive integers starting at `1` (`1..N`) with no gaps or duplicates.
- `word`: Non-empty trimmed string (the target word players must guess).
- `forbidden`: Array of **exactly 5** non-empty trimmed strings.
- **Uniqueness:** No duplicate `word` entries (locale-aware, case-insensitive) within the same deck.

### Original Content Guidelines
- **100% Original Content Only:** Do **not** copy cards verbatim from Hasbro's Taboo or any other copyrighted commercial word-game deck.
- **Fun & Balanced:** Choose recognizable words paired with 5 meaningful forbidden words that make describing the target word challenging without making it impossible.
- **Accessible & Family-Friendly:** Keep cards appropriate for broad game-night audiences (avoid hate speech, slurs, or NSFW content).
- **Removing Cards:** If you need to remove invalid or duplicate cards and cleanly re-index IDs from `1`, use the interactive helper script:
  ```bash
  python3 scripts/delete_cards.py
  ```

---

## Adding a New Language

Follow these steps to add full support for a new locale (replace `<lang>` with an ISO 639-1 code such as `es`, `de`, or `fr`):

1. **Create the Card Deck (`src/decks/<lang>.json`):**
   - Add `src/decks/<lang>.json` following the JSON schema above (we recommend at least 50 original cards so players can enjoy several full rounds).
2. **Register the Language Type & Translations:**
   - Extend `export type Language` in `src/types.ts`.
   - Add a `<lang>` dictionary inside `TRANSLATIONS` in `src/i18n/translations.ts` matching `TranslationDict` (100% key and value-type parity with `en` and `tr`), and add the new default team names to `KNOWN_DEFAULT_TEAM_NAMES`.
   - Update `detectInitialLanguage()` in `src/i18n/index.ts` and `getSavedLanguage()` in `src/state/storage.ts`.
3. **Wire Up the Dynamic Deck Loader & UI:**
   - Map `<lang>` to `import('../decks/<lang>.json')` in `loadAndInitDeck()` inside `src/deck/deckManager.ts`.
   - Add the language button to `.lang-selector-group` in `index.html` and wire it in `src/ui/screens/setup.ts`.
4. **Update Validation & Tests:**
   - Register `src/decks/<lang>.json` and `<lang>` in `scripts/validate_decks.mjs`.
   - Add coverage in `tests/deckManager.test.ts` if appropriate.

---

## Validation & Testing Before Opening a PR

Before submitting your pull request, always run the full verification suite:

```bash
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm run test        # Vitest unit tests (swipeMath, deckManager, scoring)
npm run validate    # JSON card deck & i18n parity validation
npm run build       # Production Vite + PWA build
```

---

## Pull Request & Commit Guidelines

- **Keep PRs focused:** One logical change per pull request (e.g., a batch of new English cards, a new locale, or a targeted bug fix).
- **Use [Conventional Commits](https://www.conventionalcommits.org/):**
  - `feat:` — new feature or capability (e.g., `feat(decks): add 30 original English cards`)
  - `fix:` — bug fix (e.g., `fix(card): refine rubber-band threshold on narrow screens`)
  - `i18n:` — localization updates or new languages
  - `docs:` — documentation changes
  - `refactor:` / `style:` / `chore:` — maintenance and code cleanup
- **No Unrelated Files:** Never commit generated artifacts (`dist/`), `node_modules/`, signing keystores, or personal editor/AI-agent configuration files.
- **Test in a Browser:** Briefly describe what you tested in your PR description (desktop/mobile viewport, swipe gestures, language switch, offline reload, etc.).
