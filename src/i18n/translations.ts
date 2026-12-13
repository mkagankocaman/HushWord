import type { Language } from '../types';

export interface TranslationDict {
  appTitle: string;
  teamsSectionTitle: string;
  gameSettings: string;
  team1Label: string;
  team2Label: string;
  team1Default: string;
  team2Default: string;
  team1Placeholder: string;
  team2Placeholder: string;
  turnDurationLabel: string;
  secondsUnit: string;
  secondsShortUnit: string;
  totalRoundsLabel: string;
  roundsUnit: string;
  forbiddenPenaltyLabel: string;
  penaltyUnit: string;
  passLimitLabel: string;
  passUnit: string;
  settingsSummary: (time: string, rounds: string, pass: string, penalty: string) => string;
  remainingCards: string;
  resetDeckBtn: string;
  deckResetSuccess: string;
  startGameBtn: string;
  infinite: string;
  penaltyValueText: (p: number) => string;

  // Tooltips
  tooltipPenaltyMinus: string;
  tooltipPenaltyPlus: string;
  tooltipSoundSetup: string;
  tooltipHapticsSetup: string;
  tooltipResetDeck: string;
  tooltipFinishTurn: string;
  tooltipPause: string;
  tooltipSoundPause: string;
  tooltipHapticsPause: string;

  // Audio & Haptics Settings
  soundEffectsLabel: string;
  hapticsLabel: string;
  soundLabelShort: string;
  hapticsLabelShort: string;

  // Navigation & Confirmations
  exitConfirm: string;

  // Ready Screen
  roundBadge: (r: number, total: number) => string;
  readySubtitle: string;
  startTurnBtn: string;
  getReadyTitle: (team: string) => string;
  countdownStart: string;

  // Play Screen & Swipe Stamps
  pauseTitle: string;
  pauseSubtitle: string;
  resumeBtn: string;
  mainMenuBtn: string;
  pauseExitConfirmBtn: string;
  pauseScoreLabel: string;
  endTurnBtn: string;
  endTurnShortBtn: string;
  undoBtn: string;
  undoTitle: string;
  forbiddenBtn: (p: number) => string;
  passBtn: (p: number) => string;
  correctBtn: string;
  statCorrect: string;
  statForbidden: string;
  statPass: string;
  stampCorrect: string;
  stampForbidden: string;
  stampPass: string;
  stampNoPass: string;
  swipeHint: string;

  // Summary Screen & Review Modal
  summaryTitle: string;
  summaryTeamSubtitle: (team: string) => string;
  summaryNetLabel: string;
  summaryCorrectLabel: string;
  summaryForbiddenLabel: string;
  summaryPassLabel: string;
  reviewWordsBtn: (n: number) => string;
  reviewModalTitle: string;
  reviewDraftScoreLabel: string;
  reviewCancelBtn: string;
  reviewSaveBtn: string;
  reviewNoChangesHint: string;
  playedWordsTitle: string;
  reviewHint: string;
  noWordsPlayed: string;
  forbiddenWordsLabel: string;
  reviewCorrect: string;
  reviewForbidden: (p: number) => string;
  reviewPass: string;
  nextTurnBtn: string;

  // Game Over Screen
  gameOverTitle: string;
  winnerBanner: (team: string) => string;
  drawBanner: string;
  finalScoresTitle: string;
  pointsSuffix: string;
  newGameBtn: string;
}

export type TranslationKey = keyof TranslationDict;

export const TRANSLATIONS: Record<Language, TranslationDict> = {
  tr: {
    appTitle: 'HUSHWORD',
    teamsSectionTitle: 'TAKIMLAR',
    gameSettings: 'OYUN AYARLARI',
    team1Label: '1. Takım Adı',
    team2Label: '2. Takım Adı',
    team1Default: '1. Takım',
    team2Default: '2. Takım',
    team1Placeholder: '1. Takım',
    team2Placeholder: '2. Takım',
    turnDurationLabel: 'Tur Süresi',
    secondsUnit: 'saniye',
    secondsShortUnit: 'sn',
    totalRoundsLabel: 'Toplam Tur Sayısı',
    roundsUnit: 'Tur',
    forbiddenPenaltyLabel: 'Yasak Kelime Cezası',
    penaltyUnit: 'Puan',
    passLimitLabel: 'Her Turdaki Pas Hakkı',
    passUnit: 'Pas',
    settingsSummary: (time: string, rounds: string, pass: string, penalty: string) =>
      `${time} · ${rounds} · ${pass} · ${penalty}`,
    remainingCards: 'Kalan Kart',
    resetDeckBtn: 'Desteyi Yenile',
    deckResetSuccess: 'Sıfırlandı!',
    startGameBtn: 'Oyunu Başlat',
    infinite: 'Sonsuz (∞)',
    penaltyValueText: (p: number) => (p === 0 ? '0 Puan (Cezasız)' : `-${p} Puan`),

    // Tooltips
    tooltipPenaltyMinus: 'Ceza puanını azalt',
    tooltipPenaltyPlus: 'Ceza puanını artır',
    tooltipSoundSetup: 'Ses efektlerini aç/kapat',
    tooltipHapticsSetup: 'Titreşimi aç/kapat',
    tooltipResetDeck: 'Oynanmış kart geçmişini sıfırla',
    tooltipFinishTurn: 'Turu Bitir',
    tooltipPause: 'Oyunu Durdur',
    tooltipSoundPause: 'Sesi aç/kapat',
    tooltipHapticsPause: 'Titreşimi aç/kapat',

    // Audio & Haptics Settings
    soundEffectsLabel: 'Ses Efektleri',
    hapticsLabel: 'Titreşim',
    soundLabelShort: 'Ses',
    hapticsLabelShort: 'Titreşim',

    // Navigation & Confirmations
    exitConfirm: 'Aktif oyundan çıkmak ve ana menüye dönmek istediğinize emin misiniz?',

    // Ready Screen
    roundBadge: (r: number, total: number) => (total === Infinity ? `Tur ${r} / ∞` : `Tur ${r} / ${total}`),
    readySubtitle: 'Sıra sizde! Anlatıcı cihazı eline alsın.',
    startTurnBtn: 'Süreyi Başlat',
    getReadyTitle: (team: string) => `${team} Hazırlan!`,
    countdownStart: 'BAŞLA!',

    // Play Screen & Swipe Stamps
    pauseTitle: 'Oyun Durduruldu',
    pauseSubtitle: 'Kartlar gizlendi. Hazır olduğunuzda devam edin.',
    resumeBtn: 'Devam Et',
    mainMenuBtn: 'Ana Menü',
    pauseExitConfirmBtn: 'Emin misin? Çık',
    pauseScoreLabel: 'Skor',
    endTurnBtn: 'Turu Bitir',
    endTurnShortBtn: 'Bitir',
    undoBtn: 'Geri Al',
    undoTitle: 'Son yapılan hareketi geri al ve süreyi durdur',
    forbiddenBtn: (p: number) => (p === 0 ? 'YASAK (0)' : `YASAK (-${p})`),
    passBtn: (p: number) => (p === Infinity ? 'PAS (∞)' : `PAS (${p})`),
    correctBtn: 'DOĞRU (+1)',
    statCorrect: 'Doğru',
    statForbidden: 'Yasak',
    statPass: 'Kalan Pas',
    stampCorrect: 'DOĞRU',
    stampForbidden: 'YASAK',
    stampPass: 'PAS',
    stampNoPass: 'PAS YOK',
    swipeHint: 'Kaydır veya dokun',

    // Summary Screen & Review Modal
    summaryTitle: 'Tur Tamamlandı!',
    summaryTeamSubtitle: (team: string) => `${team} Sonuçları`,
    summaryNetLabel: 'Bu Turda Kazanılan Net Puan',
    summaryCorrectLabel: 'Doğru',
    summaryForbiddenLabel: 'Yasak',
    summaryPassLabel: 'Pas',
    reviewWordsBtn: (n: number) => `Kelimeleri İncele / Düzenle (${n})`,
    reviewModalTitle: 'Oynanan Kelimeler',
    reviewDraftScoreLabel: 'Taslak Net Puan',
    reviewCancelBtn: 'Vazgeç',
    reviewSaveBtn: 'Değişiklikleri Kaydet',
    reviewNoChangesHint: 'Kaydetmek için bir sonuç değiştirin',
    playedWordsTitle: 'Oynanan Kelimeler:',
    reviewHint: 'Sonuçları düzeltmek için tıklayın',
    noWordsPlayed: 'Bu turda kelime oynanmadı.',
    forbiddenWordsLabel: 'YASAKLI KELİMELER',
    reviewCorrect: '+1 Doğru',
    reviewForbidden: (p: number) => (p === 0 ? '0 Yasak' : `-${p} Yasak`),
    reviewPass: '0 Pas',
    nextTurnBtn: 'Sonraki Tura Geç',

    // Game Over Screen
    gameOverTitle: 'Oyun Bitti!',
    winnerBanner: (team: string) => `${team} Kazandı!`,
    drawBanner: 'Berabere Bitti!',
    finalScoresTitle: 'FİNAL SKORLARI',
    pointsSuffix: 'Puan',
    newGameBtn: 'Yeni Oyun Başlat',
  },

  en: {
    appTitle: 'HUSHWORD',
    teamsSectionTitle: 'TEAMS',
    gameSettings: 'GAME SETTINGS',
    team1Label: 'Team 1 Name',
    team2Label: 'Team 2 Name',
    team1Default: 'Team 1',
    team2Default: 'Team 2',
    team1Placeholder: 'Team 1',
    team2Placeholder: 'Team 2',
    turnDurationLabel: 'Turn Duration',
    secondsUnit: 'seconds',
    secondsShortUnit: 's',
    totalRoundsLabel: 'Total Rounds',
    roundsUnit: 'Rounds',
    forbiddenPenaltyLabel: 'Forbidden Word Penalty',
    penaltyUnit: 'Points',
    passLimitLabel: 'Pass Limit Per Turn',
    passUnit: 'Passes',
    settingsSummary: (time: string, rounds: string, pass: string, penalty: string) =>
      `${time} · ${rounds} · ${pass} · ${penalty}`,
    remainingCards: 'Remaining Cards',
    resetDeckBtn: 'Reset Deck',
    deckResetSuccess: 'Reset!',
    startGameBtn: 'Start Game',
    infinite: 'Infinite (∞)',
    penaltyValueText: (p: number) => (p === 0 ? '0 Points (No penalty)' : `-${p} Points`),

    // Tooltips
    tooltipPenaltyMinus: 'Decrease penalty points',
    tooltipPenaltyPlus: 'Increase penalty points',
    tooltipSoundSetup: 'Toggle sound effects',
    tooltipHapticsSetup: 'Toggle haptic feedback',
    tooltipResetDeck: 'Reset played card history',
    tooltipFinishTurn: 'End Turn',
    tooltipPause: 'Pause Game',
    tooltipSoundPause: 'Toggle sound',
    tooltipHapticsPause: 'Toggle haptics',

    // Audio & Haptics Settings
    soundEffectsLabel: 'Sound Effects',
    hapticsLabel: 'Haptic Feedback',
    soundLabelShort: 'Sound',
    hapticsLabelShort: 'Haptics',

    // Navigation & Confirmations
    exitConfirm: 'Are you sure you want to exit the game and return to the main menu?',

    // Ready Screen
    roundBadge: (r: number, total: number) => (total === Infinity ? `Round ${r} / ∞` : `Round ${r} / ${total}`),
    readySubtitle: 'Your turn! The describer should take the device.',
    startTurnBtn: 'Start Timer',
    getReadyTitle: (team: string) => `${team} Get Ready!`,
    countdownStart: 'GO!',

    // Play Screen & Swipe Stamps
    pauseTitle: 'Game Paused',
    pauseSubtitle: 'Cards hidden. Resume when you are ready.',
    resumeBtn: 'Resume',
    mainMenuBtn: 'Main Menu',
    pauseExitConfirmBtn: 'Confirm Exit',
    pauseScoreLabel: 'Score',
    endTurnBtn: 'End Turn',
    endTurnShortBtn: 'End',
    undoBtn: 'Undo',
    undoTitle: 'Undo the last action and pause the timer',
    forbiddenBtn: (p: number) => (p === 0 ? 'FORBIDDEN (0)' : `FORBIDDEN (-${p})`),
    passBtn: (p: number) => (p === Infinity ? 'PASS (∞)' : `PASS (${p})`),
    correctBtn: 'CORRECT (+1)',
    statCorrect: 'Correct',
    statForbidden: 'Forbidden',
    statPass: 'Passes Left',
    stampCorrect: 'CORRECT',
    stampForbidden: 'FORBIDDEN',
    stampPass: 'PASS',
    stampNoPass: 'NO PASSES',
    swipeHint: 'Swipe or tap',

    // Summary Screen & Review Modal
    summaryTitle: 'Turn Complete!',
    summaryTeamSubtitle: (team: string) => `${team} Results`,
    summaryNetLabel: 'Net Points Earned This Turn',
    summaryCorrectLabel: 'Correct',
    summaryForbiddenLabel: 'Forbidden',
    summaryPassLabel: 'Pass',
    reviewWordsBtn: (n: number) => `Review / Edit Words (${n})`,
    reviewModalTitle: 'Played Words',
    reviewDraftScoreLabel: 'Draft Net Score',
    reviewCancelBtn: 'Cancel',
    reviewSaveBtn: 'Save Changes',
    reviewNoChangesHint: 'Adjust a word to enable saving',
    playedWordsTitle: 'Played Words:',
    reviewHint: 'Click buttons to adjust results',
    noWordsPlayed: 'No words were played this turn.',
    forbiddenWordsLabel: 'FORBIDDEN WORDS',
    reviewCorrect: '+1 Correct',
    reviewForbidden: (p: number) => (p === 0 ? '0 Forbidden' : `-${p} Forbidden`),
    reviewPass: '0 Pass',
    nextTurnBtn: 'Next Turn',

    // Game Over Screen
    gameOverTitle: 'Game Over!',
    winnerBanner: (team: string) => `${team} Won!`,
    drawBanner: "It's a Tie!",
    finalScoresTitle: 'FINAL SCORES',
    pointsSuffix: 'Pts',
    newGameBtn: 'Start New Game',
  },
};

const KNOWN_DEFAULT_TEAM_NAMES: readonly [ReadonlySet<string>, ReadonlySet<string>] = [
  new Set(['1. Takım', 'Team 1', 'Kırmızı Takım', 'Red Team']),
  new Set(['2. Takım', 'Team 2', 'Mavi Takım', 'Blue Team']),
];

/**
 * Checks whether a team name matches any built-in default (current or legacy v1)
 * for the given team slot, so language switching & v1->v2 migration only replace
 * default names while preserving custom user-entered names.
 */
export function isDefaultTeamName(name: string, teamIndex: 0 | 1): boolean {
  const trimmed = name.trim();
  if (!trimmed) return true;
  return KNOWN_DEFAULT_TEAM_NAMES[teamIndex].has(trimmed);
}
