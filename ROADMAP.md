# 🗺️ HushWord — Development Roadmap

This document outlines the completed milestones and planned future stages for **HushWord**, an open-source, offline-first word-guessing party game.

---

## ✅ Stage 1: Interactive Round Review UI [Completed]

- **Goal:** Let players and referees inspect played words and resolve disputes or accidental taps cleanly after each round.
- **Completed Features:**
  - Added a 3-way inline action group (`[+1 Correct]`, `[-Forbidden]`, `[0 Pass]`) to every played card row.
  - Added immediate click audio feedback, net-score pop animation, and live score recalculation whenever a card's status is changed.
  - Added an expandable card accordion showing all 5 forbidden words directly inside the summary list.
  - Finalizes the adjusted round score only when confirming **"Next Turn"**.

---

## ✅ Stage 2: Multi-Language Support (i18n) & English Deck [Completed]

- **Goal:** Make HushWord globally accessible with modular localization and multi-language card decks.
- **Completed Features:**
  - Centralized all UI copy and tooltips in a standalone localization dictionary (`i18n.js`).
  - Authored a 50-card curated English deck (`cards_en.js`) alongside the 483-card Turkish deck (`cards_tr.js`) under a unified English schema (`window.HUSHWORD_CARDS` with `id`, `word`, and `forbidden`).
  - Automatic browser language detection (`navigator.language`) with English as the global default fallback.
  - On-demand lazy deck loading so only the active language's card script is fetched and parsed.
  - One-tap language switcher on the setup screen (🇬🇧 English / 🇹🇷 Türkçe).
  - Language-isolated played-card persistence (`hushword_played_card_ids_en` and `hushword_played_card_ids_tr`) with seamless migration from legacy keys.

---

## ✅ Stage 3: Hybrid Mobile Strategy (PWA + Capacitor & Play Store Readiness) [Completed]

- **Goal:** Deliver a reliable offline PWA in mobile and desktop browsers while packaging cleanly for Android via Capacitor with zero bundler overhead.
- **Completed Features:**
  - **PWA Manifest & Original Icons:** Configured `manifest.json` (standalone display, portrait orientation, `#020617` dark theme) with an original lightweight vector `icons/icon.svg` plus `192x192` and `512x512` raster PNG icons (`any` and `maskable`).
  - **Offline Service Worker (`sw.js`):** Same-origin precaching of all runtime assets, icons, and card decks (`cards_en.js`, `cards_tr.js`), using **Network-First** for HTML navigation requests (with reliable offline fallback) and **Stale-While-Revalidate** for static assets.
  - **Smart Screen Wake Lock:** Keeps the screen awake strictly during active gameplay turns, auto-pauses when the tab loses visibility so time never drains unnoticed, and safely re-acquires the lock upon resume.
  - **Hardware Back-Button & Popstate Guard:** Intercepts back navigation during active turns to pause the game immediately and prompt before exiting to the setup screen.
  - **Procedural Arcade Web Audio Synthesizer & DSP Filtering:** Zero external audio assets — bright C5–C6 major arpeggio chime (`CORRECT`), dual detuned sawtooth low-pass buzzer (`FORBIDDEN`), swept filtered white-noise whoosh (`PASS`), tape-rewind chirp (`Undo`), woodblock ticks (10s–4s), high-tension double-ping sprint (3–2–1), triple referee whistle (time up), and rising 3-2-1 start countdown.
  - **Bi-Directional Sound & Haptics Toggles:** Instant sound and vibration toggles synchronized between the setup screen and in-game pause menu with `localStorage` persistence.
  - **Hybrid Haptics Engine (`HapticManager`):** Distinct tactile patterns per action across Web (`navigator.vibrate`) and Android (`@capacitor/haptics`).
  - **In-App PWA Install Banner:** Clean `beforeinstallprompt` install prompt on the setup screen that automatically hides once installed.
  - **Isolated Capacitor Packaging:** Zero-bundler `npm run build:mobile` staging script copying only runtime web assets into `dist/` for `com.mkagankocaman.hushword`.

---

## 🗂️ Stage 4: Categories & Custom Deck Selection [Planned]

- **Goal:** Let groups tailor game nights to their favorite topics and create their own house decks.
- **Planned Features:**
  - Tag cards with optional categories (`General`, `Movies & TV`, `Sports`, `History & Geography`, `Pop Culture`, `Kids / Easy`).
  - Add category filtering and multi-category mixing on the setup screen.
  - Add a browser-side **"Create Custom Cards"** editor persisted in `localStorage` with JSON import/export support.

---

## ⚙️ Stage 5: Advanced Game Modes & Analytics [Planned]

- **Goal:** Expand replayability for larger groups and competitive game nights.
- **Planned Features:**
  - **Sudden Death Mode:** Single-card tie-breaker round when teams finish level.
  - **3 & 4 Team Support:** Expandable team roster beyond the classic 2-team matchup.
  - **Post-Game Statistics:** End-of-match breakdown showing top-scoring team, average guesses per turn, pass rate, and fastest rounds.
