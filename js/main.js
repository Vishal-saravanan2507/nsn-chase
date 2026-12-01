import { normalizeLostPath } from './prng.js';
import { suggestRoute } from './routes.js';
import { getCharactersForSeed } from './speech.js';
import { formatT } from './i18n.js';
import { SoundEngine } from './audio.js';
import { getBestScore, saveBestScore, getStickers, unlockSticker } from './storage.js';
import { attachInputHandlers } from './input.js';
import { OopsRunnerGame } from './game.js';
import { RunnerRenderer } from './render.js';

const el = {
  pageTitle: document.getElementById('page-title'),
  pageSubtitle: document.getElementById('page-subtitle'),
  didYouMean: document.getElementById('did-you-mean'),
  dymPrefix: document.getElementById('dym-prefix'),
  dymLink: document.getElementById('dym-link'),
  homeLink: document.getElementById('home-link'),
  goBackBtn: document.getElementById('go-back-btn'),
  canvas: document.getElementById('game-canvas'),
  overlayStart: document.getElementById('overlay-start'),
  overlayPause: document.getElementById('overlay-pause'),
  overlayEnd: document.getElementById('overlay-end'),
  overlaySecret: document.getElementById('overlay-secret'),
  signpostText: document.getElementById('signpost-text'),
  panSecretBtn: document.getElementById('pan-secret-btn'),
  startTitle: document.getElementById('start-title'),
  startCopy: document.getElementById('start-copy'),
  missionsStrip: document.getElementById('missions-strip'),
  controlsNote: document.getElementById('controls-note'),
  btnStart: document.getElementById('btn-start'),
  pauseTitle: document.getElementById('pause-title'),
  pauseCopy: document.getElementById('pause-copy'),
  btnResume: document.getElementById('btn-resume'),
  pauseHomeLink: document.getElementById('pause-home-link'),
  endTitle: document.getElementById('end-title'),
  endCopy: document.getElementById('end-copy'),
  labelScore: document.getElementById('label-score'),
  labelBest: document.getElementById('label-best'),
  labelCoins: document.getElementById('label-coins'),
  endScore: document.getElementById('end-score'),
  endBest: document.getElementById('end-best'),
  endCoins: document.getElementById('end-coins'),
  btnAgain: document.getElementById('btn-again'),
  endHomeLink: document.getElementById('end-home-link'),
  secretTitle: document.getElementById('secret-title'),
  secretCopy: document.getElementById('secret-copy'),
  btnSecretClose: document.getElementById('btn-secret-close'),
  btnPause: document.getElementById('btn-pause'),
  btnSound: document.getElementById('btn-sound'),
  btnChill: document.getElementById('btn-chill'),
  touchLeft: document.getElementById('touch-left'),
  touchUp: document.getElementById('touch-up'),
  touchDown: document.getElementById('touch-down'),
  touchRight: document.getElementById('touch-right'),
  srStatus: document.getElementById('sr-status'),
  langSelect: document.getElementById('lang-select'),
};

const pathInfo = normalizeLostPath(window.location.pathname);
const characters = getCharactersForSeed(pathInfo.seed);
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

let currentLang = 'en';
let panTapCount = 0;
let rafId = 0;
let lastFrameTime = 0;
let lastAriaTime = 0;

const sound = new SoundEngine();

function announce(message) {
  if (!el.srStatus) return;
  el.srStatus.textContent = '';
  window.setTimeout(() => {
    if (el.srStatus) el.srStatus.textContent = message;
  }, 20);
}

// Personalise signpost safely via textContent ONLY
if (el.signpostText) {
  el.signpostText.textContent = pathInfo.displayPath;
}

// Go back button shown only when history.length > 1
if (el.goBackBtn) {
  if (window.history.length > 1) {
    el.goBackBtn.hidden = false;
    el.goBackBtn.addEventListener('click', () => {
      window.history.back();
    });
  } else {
    el.goBackBtn.hidden = true;
  }
}

// Fuzzy route match
const suggested = suggestRoute(pathInfo.cleanPath);
if (suggested && el.didYouMean && el.dymLink) {
  el.dymLink.textContent = suggested;
  el.dymLink.setAttribute('href', suggested);
  el.didYouMean.hidden = false;
}

function renderMissions() {
  if (!el.missionsStrip) return;
  const stickers = getStickers();
  const rows = [
    { key: 'missionCoins', done: stickers.coins50 },
    { key: 'missionDodge', done: stickers.dodge10 },
    { key: 'missionHouses', done: stickers.houses800 },
  ];

  el.missionsStrip.textContent = '';
  for (const row of rows) {
    const item = document.createElement('div');
    item.className = 'mission-item';

    const label = document.createElement('span');
    label.textContent = formatT(currentLang, row.key);

    const mark = document.createElement('span');
    mark.className = 'mission-mark';
    mark.textContent = row.done
      ? formatT(currentLang, 'stickerDone')
      : formatT(currentLang, 'stickerTodo');

    item.appendChild(label);
    item.appendChild(mark);
    el.missionsStrip.appendChild(item);
  }
}

const renderer = new RunnerRenderer(el.canvas, () => {
  renderer.render(game);
});

const game = new OopsRunnerGame({
  seed: pathInfo.seed,
  characters,
  reducedMotion: reducedMotionQuery.matches,
  sound,
  onStateChange(state) {
    syncOverlays(state);
    updateToolbarText();
    if (state === 'INTRO' || state === 'PLAYING' || state === 'BONK_ANIM' || (state === 'IDLE' && !game.reducedMotion)) {
      startLoop();
    } else {
      renderer.render(game);
    }
  },
  onAnnounce(msg) {
    announce(msg);
  },
  onMissionUnlock(id, missionLabel) {
    unlockSticker(id);
    sound.playSticker();
    renderMissions();
    announce(formatT(currentLang, 'srMission', { name: missionLabel }));
  },
  onRunEnd(stats) {
    const best = saveBestScore(pathInfo.seed, stats.score);
    if (el.endScore) el.endScore.textContent = String(stats.score);
    if (el.endBest) el.endBest.textContent = String(best);
    if (el.endCoins) el.endCoins.textContent = String(stats.coins);
    renderMissions();
  },
});

function syncOverlays(state) {
  if (!el.overlayStart || !el.overlayPause || !el.overlayEnd) return;
  el.overlayStart.hidden = state !== 'IDLE';
  el.overlayPause.hidden = state !== 'PAUSED';
  el.overlayEnd.hidden = state !== 'ENDED';

  if (state === 'PAUSED') {
    el.btnResume?.focus();
  } else if (state === 'ENDED') {
    el.btnAgain?.focus();
  }
}

function updateToolbarText() {
  if (el.btnPause) {
    const paused = game.state === 'PAUSED';
    el.btnPause.textContent = formatT(currentLang, paused ? 'playBtn' : 'pauseBtn');
    el.btnPause.disabled = game.state !== 'PLAYING' && game.state !== 'PAUSED';
  }
  if (el.btnSound) {
    el.btnSound.setAttribute('aria-pressed', String(sound.enabled));
    el.btnSound.textContent = formatT(currentLang, sound.enabled ? 'soundOn' : 'soundOff');
  }
  if (el.btnChill) {
    el.btnChill.setAttribute('aria-pressed', String(game.chillMode));
    el.btnChill.textContent = formatT(currentLang, game.chillMode ? 'chillOn' : 'chillOff');
  }
}

function applyLanguage(lang) {
  currentLang = lang;
  document.documentElement.lang = lang;
  game.setLanguage(lang);

  const subKey = pathInfo.depth >= 2 ? 'subtitleNested' : 'subtitleDefault';
  const subVars = {
    path: pathInfo.displayPath,
    depth: pathInfo.depth,
    ...characters,
  };

  if (el.pageTitle) el.pageTitle.textContent = formatT(lang, 'pageTitle');
  if (el.pageSubtitle) el.pageSubtitle.textContent = formatT(lang, subKey, subVars);
  if (el.dymPrefix) el.dymPrefix.textContent = formatT(lang, 'didYouMean');
  if (el.homeLink) el.homeLink.textContent = formatT(lang, 'homeBtn');
  if (el.goBackBtn) el.goBackBtn.textContent = formatT(lang, 'backBtn');
  if (el.startTitle) el.startTitle.textContent = formatT(lang, 'startTitle', characters);
  if (el.startCopy) el.startCopy.textContent = formatT(lang, 'startCopy', characters);
  if (el.controlsNote) el.controlsNote.textContent = formatT(lang, 'controlsNote');
  if (el.btnStart) el.btnStart.textContent = formatT(lang, 'startBtn');
  if (el.pauseTitle) el.pauseTitle.textContent = formatT(lang, 'pauseTitle');
  if (el.pauseCopy) el.pauseCopy.textContent = formatT(lang, 'pauseCopy');
  if (el.btnResume) el.btnResume.textContent = formatT(lang, 'resumeBtn');
  if (el.pauseHomeLink) el.pauseHomeLink.textContent = formatT(lang, 'homeBtn');
  if (el.endTitle) el.endTitle.textContent = formatT(lang, 'endTitle');
  if (el.endCopy) el.endCopy.textContent = formatT(lang, 'endCopy', characters);
  if (el.labelScore) el.labelScore.textContent = formatT(lang, 'scoreLabel');
  if (el.labelBest) el.labelBest.textContent = formatT(lang, 'bestLabel');
  if (el.labelCoins) el.labelCoins.textContent = formatT(lang, 'coinsLabel');
  if (el.btnAgain) el.btnAgain.textContent = formatT(lang, 'againBtn');
  if (el.endHomeLink) el.endHomeLink.textContent = formatT(lang, 'homeBtn');
  if (el.secretTitle) el.secretTitle.textContent = formatT(lang, 'secretTitle', characters);
  if (el.secretCopy) el.secretCopy.textContent = formatT(lang, 'secretCopy');
  if (el.btnSecretClose) el.btnSecretClose.textContent = formatT(lang, 'secretCloseBtn');
  if (el.panSecretBtn) el.panSecretBtn.setAttribute('aria-label', formatT(lang, 'panBtnLabel', characters));

  renderMissions();
  updateToolbarText();
  updateCanvasAria();
}

function updateCanvasAria() {
  if (!el.canvas) return;
  if (game.state === 'IDLE') {
    el.canvas.setAttribute('aria-label', formatT(currentLang, 'canvasIdleAria'));
  } else {
    el.canvas.setAttribute(
      'aria-label',
      formatT(currentLang, 'canvasPlayAria', {
        coins: game.coinsCount,
        distance: Math.floor(game.distance),
        hearts: game.getHearts(),
      })
    );
  }
}

let lastFocusBeforeSecret = null;

function revealSecretRecipe() {
  lastFocusBeforeSecret = document.activeElement;
  unlockSticker('goldenPan');
  sound.playSticker();
  if (el.overlaySecret) {
    el.overlaySecret.hidden = false;
  }
  el.btnSecretClose?.focus();
  announce(formatT(currentLang, 'srSecret'));
}

// Button listeners
el.btnStart?.addEventListener('click', () => {
  game.startRun();
  el.canvas.focus?.();
});

el.btnResume?.addEventListener('click', () => {
  game.resumeRun();
  el.canvas.focus?.();
});

el.btnAgain?.addEventListener('click', () => {
  game.startRun();
  el.canvas.focus?.();
});

el.btnPause?.addEventListener('click', () => {
  game.togglePause();
});

el.btnSound?.addEventListener('click', () => {
  sound.setEnabled(!sound.enabled);
  updateToolbarText();
});

el.btnChill?.addEventListener('click', () => {
  game.setChillMode(!game.chillMode);
  updateToolbarText();
});

el.panSecretBtn?.addEventListener('click', () => {
  panTapCount++;
  if (panTapCount >= 3) {
    panTapCount = 0;
    revealSecretRecipe();
  }
});

el.btnSecretClose?.addEventListener('click', () => {
  if (el.overlaySecret) el.overlaySecret.hidden = true;
  if (lastFocusBeforeSecret && typeof lastFocusBeforeSecret.focus === 'function') {
    lastFocusBeforeSecret.focus();
  }
});

el.langSelect?.addEventListener('change', (e) => {
  applyLanguage(e.target.value);
});

reducedMotionQuery.addEventListener?.('change', (e) => {
  game.setReducedMotion(e.matches);
  if (e.matches) {
    game.setChillMode(true);
    updateToolbarText();
  }
});

// Input handlers (keyboard + swipe + touch buttons + secret "nsn"/"bus")
attachInputHandlers({
  canvas: el.canvas,
  touchButtons: {
    left: el.touchLeft,
    up: el.touchUp,
    down: el.touchDown,
    right: el.touchRight,
  },
  onAction: (act) => game.handleAction(act),
  onPauseToggle: () => game.togglePause(),
  onSecretWord: () => revealSecretRecipe(),
  isPlaying: () => game.state === 'PLAYING',
  isPaused: () => game.state === 'PAUSED',
});

el.canvas?.addEventListener('click', () => {
  if (game.state === 'INTRO') {
    game.skipIntro();
  }
});

window.addEventListener('keydown', (e) => {
  if (game.state === 'INTRO' && (e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault();
    game.skipIntro();
  }
});

// Pause & suspend audio + rAF when tab is hidden or game is not actively animating
function shouldAnimate() {
  if (document.hidden) return false;
  if (game.state === 'INTRO' || game.state === 'PLAYING' || game.state === 'BONK_ANIM') return true;
  if (game.state === 'IDLE' && !game.reducedMotion) return true;
  return false;
}

function startLoop() {
  if (rafId) return;
  lastFrameTime = performance.now();
  const tick = (now) => {
    if (!shouldAnimate()) {
      rafId = 0;
      return;
    }
    const dt = (now - lastFrameTime) / 1000;
    lastFrameTime = now;
    game.stepFrame(dt);
    renderer.render(game);
    if (now - lastAriaTime > 900) {
      lastAriaTime = now;
      updateCanvasAria();
    }
    rafId = window.requestAnimationFrame(tick);
  };
  rafId = window.requestAnimationFrame(tick);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (game.state === 'PLAYING') {
      game.pauseRun();
    }
    sound.suspendForHidden(true);
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  } else {
    sound.suspendForHidden(false);
    if (shouldAnimate()) {
      startLoop();
    }
  }
});

if (typeof ResizeObserver !== 'undefined') {
  const ro = new ResizeObserver(() => {
    renderer.resize();
    renderer.render(game);
  });
  ro.observe(el.canvas);
} else {
  window.addEventListener('resize', () => {
    renderer.resize();
    renderer.render(game);
  });
}

// Initial setup
if (el.endBest) {
  el.endBest.textContent = String(getBestScore(pathInfo.seed));
}
applyLanguage('en');
syncOverlays(game.state);
renderer.render(game);
startLoop();
