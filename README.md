# HushWord

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Languages: EN & TR](https://img.shields.io/badge/Languages-EN%20%26%20TR-c8643b.svg)](#contributing--adding-languages)
[![TypeScript + Vite](https://img.shields.io/badge/Stack-TypeScript%20%2B%20Vite-4f7f7a.svg)](#quick-start)

A fast, tactile, open-source word-guessing party game built with modular **TypeScript**, **Vite**, and a **warm physical tabletop** design system. Designed for game nights on phones, tablets, and desktops, **HushWord** runs cleanly in any modern browser and builds for Android via Capacitor.

**[Play the Live Demo](https://hushhword.vercel.app)**

---

## Key Features

- **Physical Card Deck & Smooth Swipe Physics:**
  - Drag and fling cards freely in 2D using Pointer Events and `motion` spring physics: **Swipe Right** for Correct (`+1`), **Swipe Left** for Forbidden (`-penalty`), and **Swipe Up/Down** for Pass.
  - **Calibrated Glide & Flat Deck-Advance Reveal:** Outgoing cards reparent into an unclipped body-level fly-layer and glide smoothly off-screen (`0.50–0.62s`), while the next card slides forward face-down from the stack and cross-fades cleanly once seated (zero 3D flip).
  - **Directional Edge Glow & Stamps:** Viewport-edge radial lights (green, red, amber) intensify as you approach the commit threshold, paired with crisp card stamps and single-tap threshold haptics.
  - **Rubber-Band Pass Guard:** When passes reach `0`, vertical drags resist with rubber-band physics, suppress amber glow, and spring back with a subtle muted cue.
  - **Privacy-First Card Stack:** Underneath the active card sit two patterned HushWord card backs with zero next-word DOM content until revealed.
  - **Unified Controls:** Compact action buttons and desktop keyboard shortcuts (`ArrowRight`, `ArrowLeft`, `ArrowUp`/`ArrowDown`, `Space`/`Escape`, `Z`/`Backspace`) trigger the exact same fling animation pipeline as touch gestures.
- **Warm Physical Tabletop Aesthetic:**
  - Deep espresso tabletop background with CSP-safe inline SVG grain texture, matte dark panels, muted warm-sand matte paper cards (`#d9ccb0`), matte warm brass CTAs (`#b88a4a`), terracotta & petrol/sage team accents, **Fraunces** display + **Inter** body local variable fonts (full Turkish glyph support), and crisp **Lucide** SVG icons.
  - Collapsible **Game Settings** card on setup (collapsed by default with a live one-line summary), container-query (`cqi`) responsive wordmarks that never overflow narrow screens (320px+), and a full-viewport blurred pause overlay with masked cards and two-tap exit confirmation.
- **Protected Round Review Modal:**
  - After each turn, the Summary screen displays the net score and a read-only Correct / Forbidden / Pass breakdown.
  - Tap **Review / Edit Words** to inspect forbidden words and adjust results in a draft modal — changes never alter live scores until you explicitly confirm **Save Changes** (Cancel / Escape / backdrop discards cleanly).
- **Multi-Language Support (EN & TR):**
  - Ships with **483 Turkish cards** (`src/decks/tr.json`) and **50 English cards** (`src/decks/en.json`), dynamically imported on demand (`import()`).
  - Automatic browser-locale detection, one-tap **TR / EN** segmented switching, clean default team names (`1. Takım` / `2. Takım` and `Team 1` / `Team 2`) that preserve custom saved names, and language-isolated played-card history.
- **Minimal UI Web Audio & Mobile Protections:**
  - Pre-decoded `AudioBuffer` Web Audio engine (`SoundManager`) with zero-latency playback using subtle CC0 tactile interface sounds (`.webm` Opus with automatic `.mp3` fallback for Safari/iOS).
  - Synchronized vibration feedback across Web (`navigator.vibrate`) and Capacitor Android (`@capacitor/haptics`), Screen Wake Lock during active turns, automatic pause on background/tab switch, hardware back-button / `popstate` guard, and instant **Undo**.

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

1. **Configure the Match:** Choose **TR** or **EN**, customize team names, expand **Game Settings** to adjust turn duration, total rounds, forbidden-word penalty, or pass limit, and toggle sound or haptics.
2. **Describe the Word:** One clue-giver describes the target word at the top of the card to their teammates without saying the word itself or any of the **5 forbidden words** below it.
3. **Score Each Card (Swipe, Tap, or Keyboard):**
   - **CORRECT (+1):** Swipe **Right**, tap Correct, or press `→`.
   - **FORBIDDEN (-penalty):** Swipe **Left**, tap Forbidden, or press `←`.
   - **PASS:** Swipe **Up / Down**, tap Pass, or press `↑` / `↓` (subject to pass limit).
   - **Undo:** Tap the card's **Undo** button (or `Z` / `Backspace`) to bring back the previous card and pause the timer without hiding the card.
   - **Pause:** Tap the pause button (or `Space` / `Escape`) to mask cards behind the full-screen waiting overlay.
4. **Review & Win:** Check the turn's net score and breakdown on the Summary screen; optionally open **Review / Edit Words** to inspect forbidden words or reclassify results (confirmed only via **Save Changes**) before passing the device to the next team.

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
│   ├── types.ts                      # Shared TypeScript interfaces & global declarations
│   ├── audio/SoundManager.ts         # Web Audio API pre-decoded AudioBuffer engine
│   ├── deck/deckManager.ts           # Dynamic JSON deck loader, Fisher-Yates shuffle & history
│   ├── decks/{tr,en}.json            # 483 Turkish cards & 50 English cards
│   ├── game/{scoring,timer,turn}.ts  # Pure scoring/draft logic, countdown/turn timers & turn engine
│   ├── i18n/{translations,index}.ts  # EN/TR localization dictionary (91 keys) & helpers
│   ├── platform/{haptics,wakeLock,navigation}.ts
│   ├── state/{gameState,storage,preferences}.ts
│   ├── styles/                       # Tabletop tokens, base, controls, overlays, card-deck & screens
│   └── ui/
│       ├── icons.ts                  # Tree-shaken Lucide SVG icon helper
│       ├── card/{CardStack,SwipeController,EdgeGlow,swipeMath}.ts
│       └── screens/{splash,setup,ready,countdown,play,pause,summary,gameover}.ts
├── scripts/
│   ├── validate_decks.mjs            # Validates JSON card decks & TS i18n key/type parity
│   └── delete_cards.py               # Interactive card removal & sequential ID re-indexing
└── tests/
    ├── cardTiming.test.ts            # Card exit duration & advance lock timing tests
    ├── deckManager.test.ts           # Deck loading, persistence, undo & auto-recycle tests
    ├── scoring.test.ts               # Pure scoring, draft review isolation & progression tests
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
