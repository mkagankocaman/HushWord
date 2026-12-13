# HushWord

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Languages: EN & TR](https://img.shields.io/badge/Languages-EN%20%26%20TR-c8643b.svg)](#contributing--adding-languages)
[![TypeScript + Vite](https://img.shields.io/badge/Stack-TypeScript%20%2B%20Vite-4f7f7a.svg)](#quick-start)

A fast, tactile, open-source word-guessing party game built with modular **TypeScript**, **Vite**, and a **warm physical tabletop** design system. Designed for game nights on phones, tablets, and desktops, **HushWord** supports **2–4 teams** with optional player rosters, rotating describers, and post-game statistics, running cleanly in any modern browser and building for Android via Capacitor.

**[Play the Live Demo](https://hushhword.vercel.app)**

---

## Key Features

- **2–4 Teams, Player Rosters & Best Describer (v2.3):**
  - Pick **2, 3, or 4 teams** with distinct tabletop team tones (Terracotta, Petrol, Sage Olive, Plum Berry) and collapsible team cards on setup.
  - Optionally add up to **10 players per team**: HushWord automatically rotates the active describer each turn, displays the describer on Ready / Countdown / Play / Pause / Summary screens, tracks per-player stats (including adjustments saved in Round Review), ranks all teams with tie handling, and awards a **Best Describer** card on Game Over.
  - Teams with `0` players play in classic team-only mode with zero extra clutter.
- **Physical Card Deck, Smooth Swipe Physics & Auto-Fit Typography:**
  - Drag and fling cards freely in 2D using Pointer Events and `motion` spring physics: **Swipe Right** for Correct (`+1`), **Swipe Left** for Forbidden (`-penalty`), and **Swipe Up/Down** for Pass.
  - **Auto-Fit Target Words (`fitText`):** Binary-search word sizing ensures single words never break mid-word while multi-word phrases stay cleanly within 2 lines on any viewport width.
  - **Calibrated Glide & Flat Deck-Advance Reveal:** Outgoing cards reparent into an unclipped body-level fly-layer and glide smoothly off-screen (`0.50–0.62s`), while the next card slides forward face-down from the stack and cross-fades cleanly once seated (zero 3D flip).
  - **Directional Edge Glow & Stamps:** Viewport-edge radial lights (green, red, amber) intensify as you approach the commit threshold, paired with crisp card stamps and single-tap threshold haptics.
  - **Rubber-Band Pass Guard & Unified Controls:** Vertical drags with `0` passes resist with rubber-band physics; compact action buttons and desktop keyboard shortcuts (`ArrowRight`, `ArrowLeft`, `ArrowUp`/`ArrowDown`, `Space`/`Escape`, `Z`/`Backspace`) trigger the exact same fling pipeline.
- **Fluid Rolling Timer & Continuous Linear Ring (v2.3):**
  - Vertical rolling-digit counter (`RollingNumber`) paired with a single continuous linear WAAPI shrinking ring (`TimerRing`) backed by exact millisecond pause/resume precision (`remainingMs`).
  - Infinite Turn Duration mode swaps a compact **End** button into the right-hand header slot with **2-tap inline confirmation** (`Sure?` / `Emin misin?`, 3s auto-reset) so accidental taps never cut a turn short.
- **Warm Physical Tabletop Aesthetic:**
  - Deep espresso tabletop background with CSP-safe inline SVG grain texture, matte dark panels, muted warm-sand matte paper cards (`#d9ccb0`), matte warm brass CTAs (`#b88a4a`), **Fraunces** display + **Inter** body local variable fonts (full Turkish glyph support), and crisp **Lucide** SVG icons.
  - Layout-shift-free setup scrolling (hidden scrollbar + subtle bottom fade indicator), collapsible **Game Settings** (collapsed by default with live one-line summary), container-query (`cqi`) wordmarks, and a full-viewport blurred pause overlay with masked cards.
- **Protected Round Review Modal:**
  - After each turn, the Summary screen displays the net score and a read-only Correct / Forbidden / Pass breakdown.
  - Tap **Review / Edit Words** to inspect forbidden words and adjust results in a draft modal — changes never alter live scores or player stats until you explicitly confirm **Save Changes**.
- **Multi-Language Support (EN & TR) & Minimal UI Audio:**
  - Ships with **483 Turkish cards** (`src/decks/tr.json`) and **50 English cards** (`src/decks/en.json`), dynamically imported on demand (`import()`), with language-isolated played-card history.
  - Pre-decoded `AudioBuffer` Web Audio engine (`SoundManager`) using subtle CC0 tactile interface sounds (`.webm` Opus + `.mp3` fallback), hybrid Web/Capacitor haptics, Screen Wake Lock, back-button guard, and instant **Undo**.

---

## Quick Start

Requires **Node.js 20.19+** (or 22+).

```bash
# 1. Clone the repository
git clone https://github.com/mkagankocaman/hushword.git
cd hushword

# 2. Install dependencies
npm install

# 3. Start the Vite dev server
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`).

---

## How to Play

1. **Configure the Match:** Choose **TR** or **EN**, select **2–4 teams**, customize team names and optional player rosters (up to 10 players per team), expand **Game Settings** to tune turn duration, total rounds, forbidden-word penalty, or pass limit, and toggle sound or haptics.
2. **Describe the Word:** The active describer explains the target word at the top of the card to their teammates without saying the word itself or any of the **5 forbidden words** below it.
3. **Score Each Card (Swipe, Tap, or Keyboard):**
   - **CORRECT (+1):** Swipe **Right**, tap Correct, or press `→`.
   - **FORBIDDEN (-penalty):** Swipe **Left**, tap Forbidden, or press `←`.
   - **PASS:** Swipe **Up / Down**, tap Pass, or press `↑` / `↓` (subject to pass limit).
   - **Undo:** Tap the card's **Undo** button (or `Z` / `Backspace`) to bring back the previous card and freeze the timer at the exact millisecond without hiding the card.
   - **Pause:** Tap the pause button (or `Space` / `Escape`) to mask cards behind the full-screen waiting overlay.
4. **Review & Win:** Check the turn's net score and breakdown on the Summary screen; optionally open **Review / Edit Words** to inspect forbidden words or reclassify results (confirmed only via **Save Changes**) before passing the device to the next team. At the end of the final round, view ranked team standings, per-player stats, and the **Best Describer** trophy card.

---

## Project Structure

```text
hushword/
├── index.html                        # Vite entry point & semantic screen/overlay/modal layout
├── vite.config.ts                    # Vite 8 build configuration (base: './', es2020)
├── tsconfig.json                     # Strict TypeScript configuration
├── vercel.json                       # Vercel build settings, cache rules & security headers
├── capacitor.config.json             # Capacitor Android config (webDir: dist)
├── public/
│   ├── icons/icon.svg                # Vector browser favicon
│   └── sounds/                       # Minimal UI audio assets (*.webm + *.mp3 + LICENSE.txt)
├── src/
│   ├── main.ts                       # Application bootstrap, screen wiring & legacy SW cleanup
│   ├── types.ts                      # Shared TypeScript interfaces, limits & declarations
│   ├── audio/SoundManager.ts         # Web Audio API pre-decoded AudioBuffer engine
│   ├── deck/deckManager.ts           # Dynamic JSON deck loader, Fisher-Yates shuffle & history
│   ├── decks/{tr,en}.json            # 483 Turkish cards & 50 English cards
│   ├── game/{scoring,timer,turn}.ts  # N-team/player scoring, ms-precision timers & turn engine
│   ├── i18n/{translations,index}.ts  # EN/TR localization dictionary (100 keys) & helpers
│   ├── platform/{haptics,wakeLock,navigation}.ts
│   ├── state/{gameState,storage,preferences}.ts
│   ├── styles/                       # Tabletop tokens, base, controls, overlays, timer, card-deck & screens
│   └── ui/
│       ├── icons.ts                  # Tree-shaken Lucide SVG icon helper
│       ├── rollingNumber.ts          # Vertical rolling-digit counter component
│       ├── timerRing.ts              # Continuous linear WAAPI SVG timer ring
│       ├── card/{CardStack,SwipeController,EdgeGlow,swipeMath,fitText}.ts
│       └── screens/{splash,setup,ready,countdown,play,pause,summary,gameover}.ts
├── scripts/
│   ├── validate_decks.mjs            # Validates JSON card decks & TS i18n key/type parity
│   └── delete_cards.py               # Interactive card removal & sequential ID re-indexing
└── tests/
    ├── cardTiming.test.ts            # Card exit duration & advance lock timing tests
    ├── deckManager.test.ts           # Deck loading, persistence, undo & auto-recycle tests
    ├── fitText.test.ts               # Binary-search auto-fit word sizing tests
    ├── rollingNumber.test.ts         # Rolling digit splitting & TimerRing WAAPI tests
    ├── scoring.test.ts               # N-team ranking, player stats, Best Describer & draft review tests
    ├── storage.test.ts               # 2-4 team persistence & legacy team1/team2 migration tests
    └── swipeMath.test.ts             # Gesture threshold, exit clearance, rubber-band & glow tests
```

---

## Developer Scripts & Mobile Build

```bash
npm run dev         # Start Vite dev server
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm run test        # Run Vitest unit test suite
npm run validate    # Validate src/decks/*.json & src/i18n/translations.ts parity
npm run build       # Typecheck + production bundle in dist/
npm run preview     # Preview production dist/ build locally
```

### Manage & Re-Index Cards

Interactively remove cards by ID from `src/decks/tr.json` or `src/decks/en.json` and re-index IDs sequentially from `1`:

```bash
python3 scripts/delete_cards.py
```

### Build for Android with Capacitor

`capacitor.config.json` points `webDir` to `dist` (`appId: com.mkagankocaman.hushword`):

```bash
# Build production web assets and sync Android project
npm run cap:sync

# Open in Android Studio (after first-time `npx cap add android`)
npx cap open android
```

---

## Contributing & Adding Languages

Contributions of all kinds are welcome — especially new original word cards, additional language translations, accessibility improvements, and bug fixes!

- See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, the JSON card schema (`src/decks/*.json`), original-content guidelines, adding a new language, and PR conventions.
- See [ROADMAP.md](ROADMAP.md) for completed milestones and upcoming feature ideas.
- See [SECURITY.md](SECURITY.md) for our privacy posture and private vulnerability reporting process.

---

## Third-Party Credits

- **Sound Effects:** Derived from **[Kenney — Interface Sounds](https://kenney.nl/assets/interface-sounds)** — **CC0 1.0 Universal (Public Domain)** (see [`public/sounds/LICENSE.txt`](public/sounds/LICENSE.txt)).
- **Icons:** **[Lucide Icons](https://lucide.dev/)** — ISC License.
- **Typography:** **[Fraunces](https://fraunces.undercase.xyz/)** & **[Inter](https://rsms.me/inter/)** bundled locally via **[Fontsource](https://fontsource.org/)** — SIL Open Font License 1.1.
- **Animations:** **[Motion](https://motion.dev/)** — MIT License.

---

## Trademark & Non-Affiliation Disclaimer

HushWord is an independent, community-driven, open-source word-guessing party game. It is **not affiliated with, endorsed by, sponsored by, or associated with Hasbro, Inc.** or the **Taboo** trademark in any way. All card datasets and original brand assets in this repository are independently authored.

---

## License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for full details.
