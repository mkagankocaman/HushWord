# Contributing to HushWord

Thank you for your interest in contributing to **HushWord**! Whether you are adding original word cards, translating the interface into a new language, fixing a bug, or improving accessibility, we appreciate your help.

---

## Local Setup

HushWord is a zero-bundler static web application with **zero runtime dependencies**.

1. Fork and clone the repository:
   ```bash
   git clone https://github.com/mkagankocaman/hushword.git
   cd hushword
   ```
2. Start a local static server (requires Python 3):
   ```bash
   npm run dev
   # or directly:
   python3 -m http.server 8000
   ```
3. Open `http://localhost:8000` in your browser and test changes live (hard-refresh or unregister the Service Worker in DevTools if caching gets in the way while editing).

---

## Card Dataset Schema & Content Guidelines

Card decks live in `cards_<lang>.js` (for example, `cards_en.js` and `cards_tr.js`) and assign an array of card objects to `window.HUSHWORD_CARDS`:

```js
window.HUSHWORD_CARDS = [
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
];
```

### Schema Rules
- `id`: Sequential positive integers starting at `1` (`1..N`) with no gaps or duplicates.
- `word`: Non-empty trimmed string (the target word players must guess).
- `forbidden`: Array of **exactly 5** non-empty trimmed strings.
- **Uniqueness:** No duplicate `word` entries (case-insensitive) within the same deck.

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

1. **Create the Card Deck (`cards_<lang>.js`):**
   - Add `cards_<lang>.js` in the project root following the `window.HUSHWORD_CARDS` schema above (we recommend at least 50 original cards so players can enjoy several full rounds).
2. **Add Translations (`i18n.js`):**
   - Add a `<lang>` object inside `TRANSLATIONS` in `i18n.js`.
   - Include **every key** present in `TRANSLATIONS.en` and `TRANSLATIONS.tr`, preserving exact value types (plain strings vs. arrow functions).
3. **Wire Up the UI & Loader (`index.html` & `app.js`):**
   - Add a language switcher button in `index.html` inside `.lang-selector-group` (e.g., `id="btn-lang-<lang>"`).
   - Update `app.js` to recognize `<lang>` in `detectInitialLanguage()`, bind the new button in `initLanguageSwitcher()`, toggle its active state in `applyLanguageUI()`, and map `<lang>` to `cards_<lang>.js` in `loadCardDeckFile()`.
4. **Update Offline Cache, Validation & Mobile Build:**
   - Add `./cards_<lang>.js` to `PRECACHE_ASSETS` in `sw.js`.
   - Add `cards_<lang>.js` to the runtime file list in `scripts/build_mobile.mjs`.
   - Register the new deck and locale in `scripts/validate_decks.mjs`.

---

## Validation & Testing Before Opening a PR

Before submitting your pull request, always run the built-in validation script (requires Node.js):

```bash
npm run validate
```

If you changed runtime files, also verify the Capacitor mobile staging output:

```bash
npm run build:mobile
```

And check JavaScript syntax directly if you edited core scripts:

```bash
node --check app.js && node --check i18n.js && node --check sw.js
```

---

## Pull Request & Commit Guidelines

- **Keep PRs focused:** One logical change per pull request (e.g., a batch of new English cards, a new locale, or a targeted bug fix).
- **Use [Conventional Commits](https://www.conventionalcommits.org/):**
  - `feat:` — new feature or capability (e.g., `feat(decks): add 30 original English cards`)
  - `fix:` — bug fix (e.g., `fix(sw): handle offline navigation fallback`)
  - `i18n:` — localization updates or new languages
  - `docs:` — documentation changes
  - `refactor:` / `style:` / `chore:` — maintenance and code cleanup
- **No Unrelated Files:** Never commit generated artifacts (`dist/`), signing keystores, or personal editor/AI-agent configuration files.
- **Test in a Browser:** Briefly describe what you tested in your PR description (desktop/mobile viewport, language switch, offline reload, etc.).
