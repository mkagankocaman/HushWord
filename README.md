# HushWord 🤫

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![PWA: Offline-Ready](https://img.shields.io/badge/PWA-Offline--Ready-10b981.svg)](#key-features)
[![Languages: EN & TR](https://img.shields.io/badge/Languages-EN%20%26%20TR-6366f1.svg)](#contributing--adding-languages)
[![Dependencies: Zero Runtime](https://img.shields.io/badge/Runtime%20Dependencies-0-f59e0b.svg)](#quick-start)

A fast, modern, open-source word-guessing party game built with zero-bundler Vanilla HTML5, CSS3, and ES6 JavaScript. Designed for game nights on phones, tablets, and desktops, **HushWord** works 100% offline as a Progressive Web App (PWA) and packages cleanly for Android via Capacitor.

🚀 **[Play the Live Demo](https://hushhword.vercel.app)**

---

## Key Features

- **Multi-Language Support (EN & TR):** Ships with **483 Turkish cards** (`cards_tr.js`) and **50 English cards** (`cards_en.js`), automatic browser-locale detection (defaulting to English), one-tap language switching, lazy deck loading, and language-isolated played-card history.
- **100% Offline PWA:** Installable on mobile and desktop home screens. Powered by a same-origin Service Worker (`sw.js`) using a **Network-First** strategy for HTML/navigation requests and **Stale-While-Revalidate** for static assets, precaching all runtime files, decks, and icons (`icon.svg`, `icon-192.png`, `icon-512.png`).
- **Procedural Audio & Hybrid Haptics:**
  - Built-in Web Audio API synthesizer with zero external audio files (major chime for Correct, detuned low-pass buzzer for Forbidden, filtered whoosh for Pass, rewind chirp for Undo, and whistle alarm on time-up).
  - Synchronized vibration feedback via the Web Vibration API (`navigator.vibrate`) and Capacitor Haptics (`@capacitor/haptics`).
  - **Last 10 Seconds Alert** (rhythmic warning ticks from 10s to 4s) and **Last 3 Seconds Sprint** (accelerated high-pitch cues with haptic pulses at 3s, 2s, and 1s).
- **Smart Screen Wake Lock & Back-Button Protection:** Keeps the screen awake strictly during active turns, auto-pauses when the app loses focus or switches tabs, and intercepts hardware back navigation during live gameplay so turns are never lost accidentally.
- **Instant Undo:** Misclicked a button? Tap **Undo** to restore the previous card, revert the score, and pause the timer without hiding the active card.
- **Interactive Round Review:** After every round, expand any played card to inspect its 5 forbidden words and reclassify results (`Correct`, `Forbidden`, or `Pass`) with live net-score recalculation before advancing.
- **Zero-Bundler Capacitor Mobile Build:** Cleanly stages only runtime web assets into `dist/` for standalone Android builds (`com.mkagankocaman.hushword`).

---

## Quick Start

HushWord has **zero runtime dependencies** and requires no build step for web development.

```bash
# 1. Clone the repository
git clone https://github.com/mkagankocaman/hushword.git
cd hushword

# 2. Start a local static server (requires Python 3)
npm run dev
# Or run directly without npm:
python3 -m http.server 8000
```

Open **`http://localhost:8000`** in your browser.

---

## How to Play

1. **Configure the Match:** Choose your language (English or Turkish), customize team names, turn duration, total rounds, forbidden-word penalty, pass limit, sound, and haptics on the setup screen.
2. **Describe the Word:** One clue-giver describes the target word at the top of the card to their teammates without saying the word itself or any of the **5 forbidden words** listed below it.
3. **Score Each Card:**
   - **CORRECT (+1):** Tap when your team guesses the target word.
   - **FORBIDDEN (-1):** Tap if the clue-giver uses a forbidden word or breaks a rule (penalty value is configurable in setup).
   - **PASS:** Skip the current card (subject to your configured pass limit per turn).
   - **Undo:** Revert the last action and pause the timer if someone misclicked.
4. **Review & Win:** Verify or adjust played cards on the interactive Round Review screen, pass the device to the next team, and aim for the highest total score after the final round.

---

## Project Structure

```text
hushword/
├── icons/
│   ├── icon.svg               # Original 512x512 vector app icon
│   ├── icon-192.png           # 192x192 PWA & Apple touch icon
│   └── icon-512.png           # 512x512 high-resolution PWA & maskable icon
├── scripts/
│   ├── build_mobile.mjs       # Stages runtime-only web assets into dist/ for Capacitor
│   ├── delete_cards.py        # Interactive card removal & sequential ID re-indexing
│   └── validate_decks.mjs     # Validates card deck schemas & i18n key/type parity
├── app.js                     # Game engine, Web Audio synthesizer, haptics & Wake Lock
├── capacitor.config.json      # Capacitor Android config (com.mkagankocaman.hushword, webDir: dist)
├── cards_en.js                # 50 English word cards (window.HUSHWORD_CARDS)
├── cards_tr.js                # 483 Turkish word cards (window.HUSHWORD_CARDS)
├── i18n.js                    # Localization dictionary (en & tr)
├── index.html                 # Application layout, setup/game/review screens & PWA meta tags
├── manifest.json              # Web App Manifest
├── package.json               # Project metadata & developer scripts (0 runtime dependencies)
├── style.css                  # Responsive UI, glassmorphism theme, animations & safe-area insets
├── sw.js                      # Offline Service Worker (Network-First HTML, SWR static assets)
├── vercel.json                # Static hosting cache rules & HTTP security headers
├── .gitignore                 # Ignores dist/, signing keystores, local editor/agent files
├── CONTRIBUTING.md            # Contributor guide, card schema & adding new languages
├── LICENSE                    # MIT License
├── README.md                  # Project overview & usage guide
├── ROADMAP.md                 # Completed milestones & planned features
└── SECURITY.md                # Client-side security model & vulnerability disclosure policy
```

---

## Developer Tools & Mobile Build

### Validate Card Decks & Translations

Requires Node.js (zero packages to install):

```bash
npm run validate
```

Runs `scripts/validate_decks.mjs` to verify:
- Both `cards_tr.js` and `cards_en.js` assign `window.HUSHWORD_CARDS` to a valid array with sequential IDs (`1..N`), non-empty target words, exactly 5 non-empty forbidden words per card, and zero case-insensitive duplicates.
- `i18n.js` has 100% key and value-type parity across supported locales.

### Manage & Re-Index Cards

Interactively remove cards by ID and re-index the remaining deck sequentially from `1`:

```bash
python3 scripts/delete_cards.py
```

### Build for Android with Capacitor

HushWord isolates mobile web assets in `dist/` (`capacitor.config.json` sets `"appId": "com.mkagankocaman.hushword"` and `"webDir": "dist"`), ensuring repository scripts, docs, and dotfiles are never bundled into native packages.

```bash
# 1. Copy runtime web assets into dist/
npm run build:mobile

# 2. Initialize / sync the Android project (requires Capacitor CLI installed globally or locally)
npx cap add android   # first time only
npx cap sync android

# 3. Open in Android Studio to build or run
npx cap open android
```

---

## Contributing & Adding Languages

Contributions of all kinds are welcome — especially new original word cards, additional language translations, accessibility improvements, and bug fixes!

- See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, the `window.HUSHWORD_CARDS` JSON schema, original-content guidelines, step-by-step instructions for adding a new language, and PR conventions.
- See [ROADMAP.md](ROADMAP.md) for completed milestones and upcoming feature ideas.
- See [SECURITY.md](SECURITY.md) for our privacy posture and private vulnerability reporting process.

---

## Third-Party Credits

HushWord uses inline SVG UI icons adapted from the following open-source icon libraries:

- **[Feather Icons](https://feathericons.com/)** — MIT License
- **[Lucide Icons](https://lucide.dev/)** — ISC License

---

## Trademark & Non-Affiliation Disclaimer

HushWord is an independent, community-driven, open-source word-guessing party game. It is **not affiliated with, endorsed by, sponsored by, or associated with Hasbro, Inc.** or the **Taboo** trademark in any way. All card datasets and original brand assets in this repository are independently authored.

---

## License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for full details.
