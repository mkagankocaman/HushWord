# HushWord — Development Roadmap

This document outlines the completed milestones and planned future stages for **HushWord**, an open-source, offline-first word-guessing party game.

---

## Stage 1: Interactive Round Review UI [Completed]

- **Goal:** Let players and referees inspect played words and resolve disputes or accidental taps cleanly after each round.
- **Completed Features:**
  - Added a 3-way inline action group (`+1 Correct`, `-Forbidden`, `0 Pass`) to every played card row.
  - Added immediate click audio feedback, net-score animation, and live score recalculation whenever a card's status is changed.
  - Added an expandable card accordion showing all 5 forbidden words directly inside the summary list.
  - Finalizes the adjusted round score only when confirming **"Next Turn"**.

---

## Stage 2: Multi-Language Support (i18n) & English Deck [Completed]

- **Goal:** Make HushWord globally accessible with modular localization and multi-language card decks.
- **Completed Features:**
  - Centralized all UI copy and tooltips in a typed localization dictionary (`src/i18n/translations.ts`).
  - Authored a 50-card curated English deck (`src/decks/en.json`) alongside the 483-card Turkish deck (`src/decks/tr.json`) under a unified JSON schema (`id`, `word`, `forbidden`).
  - Automatic browser language detection (`navigator.language`) with English fallback and one-tap **TR / EN** switching.
  - On-demand dynamic deck loading (`import()`) and language-isolated played-card persistence (`hushword_played_card_ids_en` / `hushword_played_card_ids_tr`) with seamless legacy key migration.

---

## Stage 3: Hybrid Mobile Strategy (PWA + Capacitor & Play Store Readiness) [Completed]

- **Goal:** Deliver a reliable offline PWA in mobile and desktop browsers while packaging cleanly for Android via Capacitor.
- **Completed Features:**
  - **PWA Manifest & Original Icons:** Configured standalone portrait PWA with original vector `icon.svg` plus `192x192` and `512x512` raster PNG icons (`any` and `maskable`).
  - **Offline Service Worker:** Precaches all runtime assets, fonts, sounds, icons, and card decks for reliable offline play.
  - **Smart Screen Wake Lock:** Keeps the screen awake strictly during active gameplay turns, auto-pauses when the tab loses visibility, and re-acquires on resume.
  - **Hardware Back-Button & Popstate Guard:** Intercepts back navigation during active turns to pause immediately before exiting.
  - **Bi-Directional Sound & Haptics Toggles:** Synchronized across setup and pause screens with `localStorage` persistence and hybrid Web/Capacitor haptics.
  - **In-App PWA Install Banner & Capacitor Packaging:** `beforeinstallprompt` install flow and clean `dist/` output for `com.mkagankocaman.hushword`.

---

## Stage 4: HushWord v2 & v2.1 — Vite + TypeScript Architecture, Warm Tabletop Redesign & Swipeable Card Deck [Completed]

- **Goal:** Modernize the codebase into strict TypeScript modules with Vite, fix mobile layout edge cases, craft an original tactile visual language, and introduce physical drag-and-fling card gameplay with refined minimal UI audio.
- **Completed Features:**
  - **Vite 8 + Strict TypeScript Architecture:** Split monolithic `app.js`/`style.css` into focused modules under `src/` (`i18n`, `state`, `platform`, `audio`, `deck`, `game`, `ui/card`, `ui/screens`, `styles`), migrated card decks to dynamic JSON (`src/decks/{tr,en}.json`), and added Vitest unit tests (`swipeMath`, `cardTiming`, `deckManager`, `scoring`).
  - **Physical Card Deck, Unclipped Fly-Off & Deck-Advance Reveal (v2.1):** Built Pointer-Events-driven 2D free drag (`SwipeController`) + `motion` spring physics (`CardStack`) with 2 privacy-safe patterned card-back layers underneath, unclipped body-level fixed `.card-fly-layer` off-screen fly-out (`computeExitVector`), flat deck-advance reveal (next card slides face-down from `deck-slot-1` and cross-fades to front with zero 3D flip), viewport-fixed directional edge glow (`EdgeGlow`), rubber-band resistance when passes are exhausted, unified button/keyboard fling animations, and spring Undo return.
  - **Warm Physical Tabletop & Muted Matte Palette (v2.1):** Replaced dark glassmorphism/emoji UI with deep espresso matte surfaces + CSP-safe inline SVG grain, muted warm-sand matte paper cards (`#d9ccb0` / `#cbbc9a` with `#2a1f17` ink), matte warm brass CTAs (`#b88a4a` / `#a37839`), softened tabletop copy (`#e9dfc9`), terracotta & petrol/sage team tones, local variable **Fraunces** + **Inter** fonts (`@fontsource-variable`), and tree-shaken **Lucide** SVG icons.
  - **Critical Layout & UX Fixes:** Container-query (`cqi`) splash & setup wordmarks that never overflow on 320px viewports; full-viewport `fixed inset: 0` blurred pause overlay with masked underlying cards, card-back waiting card, and two-tap exit confirmation; updated default team names (`1. Takım` / `2. Takım` and `Team 1` / `Team 2`) with seamless legacy default migration and custom-name persistence.
  - **Minimal UI Audio Engine:** Replaced arcade oscillator synthesis with pre-decoded Web Audio `AudioBuffer` playback of subtle tactile interface sounds derived from **Kenney.nl Interface Sounds (CC0)** in `.webm` (Opus) + `.mp3` fallback.

---

## Stage 5: HushWord v2.2 — Calibrated Card Glide, Protected Review Modal, Collapsible Settings & PWA Removal [Completed]

- **Goal:** Refine card animation pacing, eliminate mobile header crowding and accidental summary edits, declutter setup, and remove unused PWA overhead.
- **Completed Features:**
  - **Calibrated Card Glide & Weighted Springs:** Fixed the 2× exit-distance overshoot in `computeExitVector` (true centered-card clearance), slowed fly-off to a smooth organic deceleration (`0.50–0.62s`, `ease: [0.16, 1, 0.3, 1]`), and softened deck-advance, deck-shift, undo, and cancelled-drag springs while keeping directional `EdgeGlow` unchanged.
  - **Play Header End-Turn Slot Swap:** In Infinite Turn Duration mode, `#btn-finish-turn` cleanly replaces the hidden `#timer-box` in the exact same right-hand slot so team names never truncate even at 320px.
  - **Protected Draft Round Review Modal:** Simplified `#screen-summary` to Net Score + read-only 3-chip breakdown + **Review / Edit Words** button; word adjustments happen inside a full-viewport draft modal (`#review-modal`) that never mutates live history or team scores unless explicitly confirmed via **Save Changes**.
  - **Collapsible Game Settings:** Made the `OYUN AYARLARI` setup card collapsible via CSS `grid-template-rows` (collapsed by default) with a live one-line parameter summary in its header trigger.
  - **Complete PWA Removal & Legacy SW Cleanup:** Removed `vite-plugin-pwa`, Service Worker generation, manifest, install banner, and PWA icons (`icon.svg` favicon and `capacitor.config.json` preserved), and added non-blocking legacy SW & cache cleanup on startup so returning visitors never get stuck on stale caches.

---

## Stage 6: HushWord v2.3 — Auto-Fit Card Words, Rolling Linear Timer, Confirmed End-Turn & 2–4 Teams with Player Rosters [Completed]

- **Goal:** Prevent awkward mid-word line breaks, elevate timer smoothness and infinite-mode safety, eliminate setup scrollbar layout shifts, and generalize HushWord from 2 fixed teams to 2–4 teams with optional player rosters, rotating describers, and end-of-game player statistics.
- **Completed Features:**
  - **Auto-Fit Target Word Sizing (`src/ui/card/fitText.ts`):** Binary-search font sizing (`15px` floor) with atomic non-breaking word tokens guarantees single words never split mid-word while multi-word phrases stay within at most 2 lines across viewport widths and font loads.
  - **Confirmed Infinite-Mode "End Turn" Button:** Added 2-tap inline confirmation (`Emin misin?` / `Sure?` crimson highlight with 3s auto-reset, reset on pause/commit/undo/turn transitions) so players cannot accidentally end an infinite turn.
  - **Rolling-Digit Timer & Continuous Linear WAAPI Ring (`rollingNumber.ts`, `timerRing.ts`, `timer.ts`):** Vertical compositor-only rolling digits paired with a single continuous linear WAAPI shrinking ring and exact millisecond pause/resume tracking (`remainingMs`) so resuming never grants free rounded-up fractional seconds.
  - **Layout-Shift-Free Setup Scrolling:** Hid `.setup-form-panel` scrollbars (`scrollbar-width: none`) with a dynamic 22px bottom fade indicator so expanding Game Settings or Team cards never shifts horizontal layout width.
  - **2–4 Teams, Optional Player Rosters (0–10/team), Describer Rotation & Best Describer:** Generalized state, storage (with automatic legacy `team1`/`team2` migration), Ready/Countdown/Play/Pause/Summary/Game Over screens, N-team competition ranking (`rankTeams`), post-summary per-player stats (`applyTurnToPlayerStats`), and a **Best Describer** trophy card (`bestDescriber`).

---

## Stage 7: HushWord v2.4 — Mobile 60fps GPU-Compositor Card Engine, Setup Turn/Player Hint & Repo Hygiene [Completed]

- **Goal:** Eliminate card-drag and fly-out frame drops on mid-range mobile Chromium & Firefox (Gecko) browsers, surface live per-player turn counts on setup, and keep local AI memory-bank notes out of git history.
- **Completed Features:**
  - **100% Native WAAPI GPU-Composited Card Animations (`compositorAnim.ts`, `SwipeController.ts`, `CardStack.ts`):** Moved all card hot-path transitions (fly-off, spring-back, deck advance, deck shift, cross-fade, undo, no-pass nudge) off the JS main thread to native WAAPI (`transform` & `opacity` only) using analytical damped-harmonic spring keyframes (`buildSpringKeyframes`), preserving exact calibrated feel and `prefers-reduced-motion`.
  - **Zero Frame-0 Reflows & Zero 60Hz Style Recalcs:** Removed the full-viewport `body::before` SVG `feTurbulence` grain overlay, removed `.deck-slot-2` `filter: brightness(0.9)` and multi-layer shadow repaints, added `contain: layout style`, cached `stageRect` via `ResizeObserver`, deferred `'advance'` `fitCardWord` by `50ms` while safely masked behind `.card-back-face`, replaced `--swipe-intensity` CSS custom property writes with direct cached `undoBtn.style.opacity`, guarded drag DOM writes, optimized `EdgeGlow` to touch only the active edge, and debounced `savePlayedCardIds` (`250ms` + `flushPlayedCardsSave` on `pagehide`/`visibilitychange`/`onTurnEnd`).
  - **Live Setup Turn/Player Hint (`scoring.ts`, `setup.ts`, `translations.ts`):** Added `computeMatchTurnSummary` and a subtle live hint beneath the Total Rounds slider showing total match turns and exact or min–max describing turns per player whenever players are configured.
  - **Repository Hygiene:** Added `memory-bank/` to `.gitignore` and scrubbed it from local commit history (`a9f2d89..HEAD`) while preserving local files on disk.

---

## HushWord v2.5 — Unified Play Console, Circular Tokens & Clickable Game Over Cards [Completed]

- **Goal:** Simplify the active gameplay HUD, match tactile tabletop token controls, and make end-of-game player statistics easier to inspect.
- **Completed Features:**
  - **Unified Play Top Console:** Consolidated the play header and live turn stats into a single `.play-top-console` strip with mixed-case action labels (`Doğru +1` / `Correct +1`).
  - **Circular Tabletop Token Controls:** Replaced rectangular action bars with circular `.action-token` discs aligned to the swipe directions.
  - **Full-Area Clickable Game Over Score Cards:** Converted multi-player team cards on Game Over into full-area `<button>` triggers for expanding per-player statistics.

---

## HushWord v2.6 — Native WAAPI Engine, Font Subsetting & Core Runtime Optimizations [Completed]

- **Goal:** Eliminate the external `motion` runtime dependency, cut font/JS bundle weight, remove costly backdrop-filter readbacks, and optimize timer, word-fit, audio, and setup persistence paths.
- **Completed Features:**
  - **Zero Animation Library Overhead (`motionPrefs.ts`, `compositorAnim.ts`):** Migrated all remaining screen/modal transitions (`splash`, `countdown`, `pause`, `summary`, `setup`) to native GPU-composited WAAPI (`runSpring`, `runFade`), reducing main JS size by ~40% (`-76.8 KB`).
  - **TR/EN Font Subsetting (`src/styles/fonts.css`):** Subsetted Fraunces Variable and Inter Variable to `latin` + `latin-ext` `.woff2` files while retaining full Turkish glyph coverage (`ÇçĞğİıÖöŞşÜü`).
  - **GPU Overlays & Core Runtime Efficiency:** Replaced full-screen `backdrop-filter` blurs with `#17110d`-matched radial gradients, switched `timer.ts` to boundary-aligned `setTimeout`, added LRU caching + ratio estimation to `fitText.ts`, added tiered audio preload + `GainNode` pooling in `SoundManager.ts`, and added debounced setup saves + surgical player-row removal.

---

## HushWord v2.7 — Zero-Jump Collapsible Accordions, Team Shuffler & Cyclic Describer Picker [Completed]

- **Goal:** Eliminate layout jumps in collapsible menus, speed up multi-player setup with balanced random team distribution, and let teams pick the upcoming describer fairly within each cycle.
- **Completed Features:**
  - **Zero-Jump Grid Accordions:** Upgraded all 4 collapsible menus (Game Settings, Team Cards, Review Word Accordions, and Game Over Player Stats) to CSS Grid `0fr ↔ 1fr` with `*-clip` (`min-height: 0; overflow: hidden`) and static inner spacing.
  - **Random Team Shuffler (`teamShuffler.ts`, `#shuffler-modal`):** Added a Setup modal accepting newline/comma/semicolon-delimited player lists with live split previews and unbiased Fisher-Yates shuffling across players and team slots.
  - **Cyclic Describer Picker (`scoring.ts`, `turn.ts`, `ready.ts`):** Added a Ready-screen picker showing only teammates who have not yet described in the current cycle (`stats.turns === minTurns`), keeping rotation fair across manual overrides.

---

## Stage 8: Categories & Custom Deck Selection [Planned]

- **Goal:** Let groups tailor game nights to their favorite topics and create their own house decks.
- **Planned Features:**
  - Tag cards with optional categories (`General`, `Movies & TV`, `Sports`, `History & Geography`, `Pop Culture`, `Kids / Easy`).
  - Add category filtering and multi-category mixing on the setup screen.
  - Add a browser-side **"Create Custom Cards"** editor persisted in `localStorage` with JSON import/export support.

---

## Stage 9: Target Score Mode, Sudden Death & Extended Match Analytics [Planned]

- **Goal:** Expand win conditions and post-match insights for competitive game nights.
- **Planned Features:**
  - **Target Score Mode ("First to X Points Wins"):** Optional win condition where the first team to reach a configured target score (e.g., 30 / 50 / 75 points) claims victory once the current round concludes cleanly.
  - **Sudden Death Mode:** Single-card or rapid tie-breaker round when teams finish level.
  - **Extended Match Analytics:** Average guesses per turn, pass rate, and fastest rounds.

---

## Stage 10: Quick Rule Presets (Classic / Blitz / Hardcore) & Interactive "How to Play" Guide [Planned]

- **Goal:** Lower setup friction for first-time players and switch between party paces in one tap.
- **Planned Features:**
  - **Quick Rule Presets:** One-tap Setup profiles (**Classic**: 60s / 3 Passes / -1 Penalty, **Blitz**: 30s / 2 Passes / -1 Penalty, **Hardcore**: 45s / 0 Passes / -2 Penalty) alongside custom slider overrides.
  - **Interactive "How to Play" Guide:** Concise, swipeable in-app reference sheet accessible from Setup covering swipe gestures, forbidden clues, pass limits, and cyclic describer rotation.
