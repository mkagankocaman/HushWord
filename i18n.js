/**
 * HUSHWORD - LOCALIZATION DICTIONARIES (i18n)
 */

const TRANSLATIONS = {
  tr: {
    appTitle: "HUSHWORD",
    teamsSectionTitle: "TAKIMLAR",
    gameSettings: "OYUN AYARLARI",
    team1Label: "1. Takım Adı",
    team2Label: "2. Takım Adı",
    team1Default: "Kırmızı Takım",
    team2Default: "Mavi Takım",
    turnDurationLabel: "Tur Süresi",
    secondsUnit: "saniye",
    totalRoundsLabel: "Toplam Tur Sayısı",
    roundsUnit: "Tur",
    forbiddenPenaltyLabel: "Yasak Kelime Cezası",
    penaltyUnit: "Puan",
    passLimitLabel: "Her Turdaki Pas Hakkı",
    passUnit: "Pas",
    remainingCards: "Kalan Kart",
    resetDeckBtn: "Desteyi Yenile",
    deckResetSuccess: "Sıfırlandı!",
    startGameBtn: "Oyunu Başlat",
    infinite: "Sonsuz (∞)",
    penaltyValueText: (p) => p === 0 ? "0 Puan (Cezasız)" : `-${p} Puan`,

    // Tooltips
    tooltipPenaltyMinus: "Ceza puanını azalt",
    tooltipPenaltyPlus: "Ceza puanını artır",
    tooltipSoundSetup: "Ses efektlerini aç/kapat",
    tooltipHapticsSetup: "Titreşimi aç/kapat",
    tooltipResetDeck: "Oynanmış kart geçmişini sıfırla",
    tooltipFinishTurn: "Turu Bitir",
    tooltipPause: "Oyunu Durdur",
    tooltipSoundPause: "Sesi aç/kapat",
    tooltipHapticsPause: "Titreşimi aç/kapat",

    // Audio & Haptics Settings
    soundEffectsLabel: "Ses Efektleri",
    hapticsLabel: "Titreşim",
    soundLabelShort: "Ses",
    hapticsLabelShort: "Titreşim",

    // PWA & Mobile
    pwaInstallTitle: "Uygulamayı Cihazına Yükle",
    pwaInstallDesc: "İnternet bağlantısı olmadan tam ekran oynamak için ana ekranına ekle.",
    pwaInstallBtn: "Ana Ekrana Ekle",
    exitConfirm: "Aktif oyundan çıkmak ve ana menüye dönmek istediğinize emin misiniz?",

    // Ready Screen
    roundBadge: (r, t) => t === Infinity ? `Tur ${r} / ∞` : `Tur ${r} / ${t}`,
    readySubtitle: "Sıra sizde! Anlatıcı cihazı eline alsın.",
    startTurnBtn: "Süreyi Başlat",
    getReadyTitle: (team) => `${team} Hazırlan!`,
    countdownStart: "BAŞLA!",

    // Play Screen
    pauseTitle: "Oyun Durduruldu",
    pauseSubtitle: "Kartlar gizlendi. Hazır olduğunuzda devam edin.",
    resumeBtn: "Devam Et",
    mainMenuBtn: "Ana Menü",
    endTurnBtn: "Turu Bitir",
    undoBtn: "Geri Al",
    undoTitle: "Son yapılan hareketi geri al ve süreyi durdur",
    forbiddenBtn: (p) => p === 0 ? "YASAK (0)" : `YASAK (-${p})`,
    passBtn: (p) => p === Infinity ? "PAS (∞)" : `PAS (${p})`,
    correctBtn: "DOĞRU (+1)",
    statCorrect: "Doğru",
    statForbidden: "Yasak",
    statPass: "Kalan Pas",

    // Summary Screen
    summaryTitle: "Tur Tamamlandı!",
    summaryTeamSubtitle: (team) => `${team} Sonuçları`,
    summaryNetLabel: "Bu Turda Kazanılan Net Puan",
    playedWordsTitle: "Oynanan Kelimeler:",
    reviewHint: "Sonuçları düzeltmek için tıklayın",
    noWordsPlayed: "Bu turda kelime oynanmadı.",
    forbiddenWordsLabel: "YASAKLI KELİMELER",
    reviewCorrect: "+1 Doğru",
    reviewForbidden: (p) => p === 0 ? "0 Yasak" : `-${p} Yasak`,
    reviewPass: "0 Pas",
    nextTurnBtn: "Sonraki Tura Geç",

    // Game Over Screen
    gameOverTitle: "Oyun Bitti!",
    winnerBanner: (team) => `🏆 ${team} Kazandı!`,
    drawBanner: "🤝 Berabere Bitti!",
    finalScoresTitle: "FİNAL SKORLARI",
    pointsSuffix: "Puan",
    newGameBtn: "Yeni Oyun Başlat"
  },

  en: {
    appTitle: "HUSHWORD",
    teamsSectionTitle: "TEAMS",
    gameSettings: "GAME SETTINGS",
    team1Label: "Team 1 Name",
    team2Label: "Team 2 Name",
    team1Default: "Red Team",
    team2Default: "Blue Team",
    turnDurationLabel: "Turn Duration",
    secondsUnit: "seconds",
    totalRoundsLabel: "Total Rounds",
    roundsUnit: "Rounds",
    forbiddenPenaltyLabel: "Forbidden Word Penalty",
    penaltyUnit: "Points",
    passLimitLabel: "Pass Limit Per Turn",
    passUnit: "Passes",
    remainingCards: "Remaining Cards",
    resetDeckBtn: "Reset Deck",
    deckResetSuccess: "Reset!",
    startGameBtn: "Start Game",
    infinite: "Infinite (∞)",
    penaltyValueText: (p) => p === 0 ? "0 Points (No penalty)" : `-${p} Points`,

    // Tooltips
    tooltipPenaltyMinus: "Decrease penalty points",
    tooltipPenaltyPlus: "Increase penalty points",
    tooltipSoundSetup: "Toggle sound effects",
    tooltipHapticsSetup: "Toggle haptic feedback",
    tooltipResetDeck: "Reset played card history",
    tooltipFinishTurn: "End Turn",
    tooltipPause: "Pause Game",
    tooltipSoundPause: "Toggle sound",
    tooltipHapticsPause: "Toggle haptics",

    // Audio & Haptics Settings
    soundEffectsLabel: "Sound Effects",
    hapticsLabel: "Haptic Feedback",
    soundLabelShort: "Sound",
    hapticsLabelShort: "Haptics",

    // PWA & Mobile
    pwaInstallTitle: "Install App on Device",
    pwaInstallDesc: "Add to home screen for full-screen offline gameplay.",
    pwaInstallBtn: "Add to Home Screen",
    exitConfirm: "Are you sure you want to exit the game and return to the main menu?",

    // Ready Screen
    roundBadge: (r, t) => t === Infinity ? `Round ${r} / ∞` : `Round ${r} / ${t}`,
    readySubtitle: "Your turn! The describer should take the device.",
    startTurnBtn: "Start Timer",
    getReadyTitle: (team) => `${team} Get Ready!`,
    countdownStart: "GO!",

    // Play Screen
    pauseTitle: "Game Paused",
    pauseSubtitle: "Cards hidden. Resume when you are ready.",
    resumeBtn: "Resume",
    mainMenuBtn: "Main Menu",
    endTurnBtn: "End Turn",
    undoBtn: "Undo",
    undoTitle: "Undo the last action and pause the timer",
    forbiddenBtn: (p) => p === 0 ? "FORBIDDEN (0)" : `FORBIDDEN (-${p})`,
    passBtn: (p) => p === Infinity ? "PASS (∞)" : `PASS (${p})`,
    correctBtn: "CORRECT (+1)",
    statCorrect: "Correct",
    statForbidden: "Forbidden",
    statPass: "Passes Left",

    // Summary Screen
    summaryTitle: "Turn Complete!",
    summaryTeamSubtitle: (team) => `${team} Results`,
    summaryNetLabel: "Net Points Earned This Turn",
    playedWordsTitle: "Played Words:",
    reviewHint: "Click buttons to adjust results",
    noWordsPlayed: "No words were played this turn.",
    forbiddenWordsLabel: "FORBIDDEN WORDS",
    reviewCorrect: "+1 Correct",
    reviewForbidden: (p) => p === 0 ? "0 Forbidden" : `-${p} Forbidden`,
    reviewPass: "0 Pass",
    nextTurnBtn: "Next Turn",

    // Game Over Screen
    gameOverTitle: "Game Over!",
    winnerBanner: (team) => `🏆 ${team} Won!`,
    drawBanner: "🤝 It's a Tie!",
    finalScoresTitle: "FINAL SCORES",
    pointsSuffix: "Pts",
    newGameBtn: "Start New Game"
  }
};
