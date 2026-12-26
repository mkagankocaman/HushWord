import type { Language } from '../types';

export interface TranslationDict {
  appTitle: string;
  teamsSectionTitle: string;
  teamCountLabel: string;
  teamDefaultName: (n: number) => string;
  teamNamePlaceholder: (n: number) => string;
  addPlayerBtn: string;
  playerPlaceholder: (n: number) => string;
  playersBadge: (n: number) => string;
  noPlayersLabel: string;
  removePlayerLabel: string;
  shuffleTeamsBtn: string;
  shufflerModalTitle: string;
  shufflerInputLabel: string;
  shufflerInputPlaceholder: string;
  shufflerPreviewSummary: (players: number, teams: number, breakdown: string) => string;
  shufflerEmptyHint: string;
  shufflerApplyBtn: string;
  gameSettings: string;
  turnDurationLabel: string;
  secondsUnit: string;
  secondsShortUnit: string;
  totalRoundsLabel: string;
  roundsUnit: string;
  roundsPerPlayerExact: (totalTurns: number, perPlayer: number) => string;
  roundsPerPlayerRange: (totalTurns: number, minPer: number, maxPer: number) => string;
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
  getReadyDescriber: (describer: string) => string;
  describerLabel: string;
  describerPickerTitle: string;
  changeDescriberTooltip: string;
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
  endTurnConfirmBtn: string;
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
  summaryTeamDescriberSubtitle: (team: string, describer: string) => string;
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
  drawTeamsBanner: (names: string) => string;
  finalScoresTitle: string;
  bestDescriberTitle: string;
  playerStatsTitle: string;
  pointsSuffix: string;
  newGameBtn: string;

  // How to Play Guide Modal
  guideBtnTooltip: string;
  guideModalTitle: string;
  guideGesturesHeading: string;
  guideGestureCorrect: string;
  guideGestureForbidden: string;
  guideGesturePass: string;
  guideRulesHeading: string;
  guideRule1: string;
  guideRule2: string;
  guideRule3: string;
  guideDoneBtn: string;
}

export type TranslationKey = keyof TranslationDict;

export const TRANSLATIONS: Record<Language, TranslationDict> = {
  tr: {
    appTitle: 'HUSHWORD',
    teamsSectionTitle: 'TAKIMLAR',
    teamCountLabel: 'Takım Sayısı',
    teamDefaultName: (n: number) => `${n}. Takım`,
    teamNamePlaceholder: (n: number) => `${n}. Takım`,
    addPlayerBtn: 'Oyuncu Ekle',
    playerPlaceholder: (n: number) => `${n}. Oyuncu`,
    playersBadge: (n: number) => `${n} oyuncu`,
    noPlayersLabel: 'Oyuncu yok',
    removePlayerLabel: 'Oyuncuyu sil',
    shuffleTeamsBtn: 'Dağıt',
    shufflerModalTitle: 'Takımları Rastgele Dağıt',
    shufflerInputLabel: 'Oyuncu İsimleri (her satıra veya virgülle)',
    shufflerInputPlaceholder: 'Can\nDeniz\nBora\nMert...',
    shufflerPreviewSummary: (players: number, teams: number, breakdown: string) =>
      `${players} oyuncu · ${teams} takıma (${breakdown})`,
    shufflerEmptyHint: 'Dağıtmak için en az 1 oyuncu adı yazın',
    shufflerApplyBtn: 'Takımlara Dağıt',
    gameSettings: 'OYUN AYARLARI',
    turnDurationLabel: 'Tur Süresi',
    secondsUnit: 'saniye',
    secondsShortUnit: 'sn',
    totalRoundsLabel: 'Toplam Tur Sayısı',
    roundsUnit: 'Tur',
    roundsPerPlayerExact: (totalTurns: number, perPlayer: number) =>
      `Toplam ${totalTurns} el · kişi başı ${perPlayer} anlatım`,
    roundsPerPlayerRange: (totalTurns: number, minPer: number, maxPer: number) =>
      `Toplam ${totalTurns} el · kişi başı ${minPer}–${maxPer} anlatım`,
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
    getReadyDescriber: (describer: string) => `Anlatıcı: ${describer}`,
    describerLabel: 'Anlatıcı',
    describerPickerTitle: 'Bu tur kim anlatsın? (Bu turda anlatmayanlar)',
    changeDescriberTooltip: 'Anlatıcıyı değiştir',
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
    endTurnConfirmBtn: 'Emin misin?',
    undoBtn: 'Geri Al',
    undoTitle: 'Son yapılan hareketi geri al ve süreyi durdur',
    forbiddenBtn: (p: number) => (p === 0 ? 'Yasak 0' : `Yasak -${p}`),
    passBtn: (p: number) => (p === Infinity ? 'Pas ∞' : `Pas ${p}`),
    correctBtn: 'Doğru +1',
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
    summaryTeamDescriberSubtitle: (team: string, describer: string) => `${team} · ${describer} Sonuçları`,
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
    drawTeamsBanner: (names: string) => `${names} Berabere!`,
    finalScoresTitle: 'FİNAL SKORLARI',
    bestDescriberTitle: 'EN İYİ ANLATICI',
    playerStatsTitle: 'Oyuncu İstatistikleri',
    pointsSuffix: 'Puan',
    newGameBtn: 'Yeni Oyun Başlat',

    // How to Play Guide Modal
    guideBtnTooltip: 'Nasıl Oynanır?',
    guideModalTitle: 'Nasıl Oynanır?',
    guideGesturesHeading: 'Kaydırma Yönleri',
    guideGestureCorrect: 'Sağa kaydır → Doğru (+1)',
    guideGestureForbidden: 'Sola kaydır → Yasak (-Ceza)',
    guideGesturePass: 'Yukarı / aşağı kaydır → Pas (0)',
    guideRulesHeading: 'Temel Kurallar',
    guideRule1: '5 yasaklı kelimeyi kullanmadan ana kelimeyi takımına anlat.',
    guideRule2: 'Anlatıcılar her döngüde sırayla değişir; Hazır ekranından henüz anlatmamış kişi seçilebilir.',
    guideRule3: 'Tur sonunda oynanan kelimeleri korumalı düzenleme ekranından güncelleyebilirsin.',
    guideDoneBtn: 'Anladım',
  },

  en: {
    appTitle: 'HUSHWORD',
    teamsSectionTitle: 'TEAMS',
    teamCountLabel: 'Teams',
    teamDefaultName: (n: number) => `Team ${n}`,
    teamNamePlaceholder: (n: number) => `Team ${n}`,
    addPlayerBtn: 'Add Player',
    playerPlaceholder: (n: number) => `Player ${n}`,
    playersBadge: (n: number) => (n === 1 ? '1 player' : `${n} players`),
    noPlayersLabel: 'No players',
    removePlayerLabel: 'Remove player',
    shuffleTeamsBtn: 'Shuffle',
    shufflerModalTitle: 'Randomize Teams',
    shufflerInputLabel: 'Player Names (one per line or comma-separated)',
    shufflerInputPlaceholder: 'Alex\nJordan\nSam\nTaylor...',
    shufflerPreviewSummary: (players: number, teams: number, breakdown: string) =>
      `${players} players · ${teams} teams (${breakdown})`,
    shufflerEmptyHint: 'Enter at least 1 player name to shuffle',
    shufflerApplyBtn: 'Assign to Teams',
    gameSettings: 'GAME SETTINGS',
    turnDurationLabel: 'Turn Duration',
    secondsUnit: 'seconds',
    secondsShortUnit: 's',
    totalRoundsLabel: 'Total Rounds',
    roundsUnit: 'Rounds',
    roundsPerPlayerExact: (totalTurns: number, perPlayer: number) =>
      `${totalTurns} turns total · ${perPlayer} per player`,
    roundsPerPlayerRange: (totalTurns: number, minPer: number, maxPer: number) =>
      `${totalTurns} turns total · ${minPer}–${maxPer} per player`,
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
    getReadyDescriber: (describer: string) => `Describer: ${describer}`,
    describerLabel: 'Describer',
    describerPickerTitle: 'Pick describer (not yet described this cycle)',
    changeDescriberTooltip: 'Change describer',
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
    endTurnConfirmBtn: 'Sure?',
    undoBtn: 'Undo',
    undoTitle: 'Undo the last action and pause the timer',
    forbiddenBtn: (p: number) => (p === 0 ? 'Forbidden 0' : `Forbidden -${p}`),
    passBtn: (p: number) => (p === Infinity ? 'Pass ∞' : `Pass ${p}`),
    correctBtn: 'Correct +1',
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
    summaryTeamDescriberSubtitle: (team: string, describer: string) => `${team} · ${describer} Results`,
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
    drawTeamsBanner: (names: string) => `Tie: ${names}!`,
    finalScoresTitle: 'FINAL SCORES',
    bestDescriberTitle: 'BEST DESCRIBER',
    playerStatsTitle: 'Player Stats',
    pointsSuffix: 'Pts',
    newGameBtn: 'Start New Game',

    // How to Play Guide Modal
    guideBtnTooltip: 'How to Play',
    guideModalTitle: 'How to Play',
    guideGesturesHeading: 'Swipe Controls',
    guideGestureCorrect: 'Swipe right → Correct (+1)',
    guideGestureForbidden: 'Swipe left → Forbidden (-Penalty)',
    guideGesturePass: 'Swipe up / down → Pass (0)',
    guideRulesHeading: 'Core Rules',
    guideRule1: 'Describe the target word to your team without using any of the 5 forbidden words.',
    guideRule2: 'Describers rotate each cycle; pick any eligible teammate on the Ready screen.',
    guideRule3: 'Adjust any disputed words safely inside the round review modal after each turn.',
    guideDoneBtn: 'Got It',
  },
};

const LEGACY_DEFAULT_TEAM_NAMES: readonly ReadonlySet<string>[] = [
  new Set(['Kırmızı Takım', 'Red Team']),
  new Set(['Mavi Takım', 'Blue Team']),
];

/**
 * Checks whether a team name matches any built-in default (current TR/EN or legacy v1)
 * for the given 0-based team slot (0..3), so language switching & v1->v2.3 migration
 * only replace default names while preserving custom user-entered names.
 */
export function isDefaultTeamName(name: string, teamIndex: number): boolean {
  const trimmed = name.trim();
  if (!trimmed) return true;
  const num = teamIndex + 1;
  if (trimmed === `${num}. Takım` || trimmed === `Team ${num}`) {
    return true;
  }
  const legacySet = LEGACY_DEFAULT_TEAM_NAMES[teamIndex];
  return legacySet ? legacySet.has(trimmed) : false;
}
