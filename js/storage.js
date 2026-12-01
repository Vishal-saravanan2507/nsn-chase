const KEY_SCORES = 'oops_lane_best_scores_v1';
const KEY_STICKERS = 'oops_lane_stickers_v1';

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors (private mode / quota / disabled)
  }
}

export function getBestScore(seedKey) {
  const map = readJson(KEY_SCORES, {});
  const val = map[String(seedKey)];
  return typeof val === 'number' && Number.isFinite(val) ? val : 0;
}

export function saveBestScore(seedKey, score) {
  const map = readJson(KEY_SCORES, {});
  const prev = typeof map[String(seedKey)] === 'number' ? map[String(seedKey)] : 0;
  if (score > prev) {
    map[String(seedKey)] = score;
    writeJson(KEY_SCORES, map);
    return score;
  }
  return prev;
}

export function getStickers() {
  const data = readJson(KEY_STICKERS, {});
  return {
    coins50: Boolean(data.coins50),
    dodge10: Boolean(data.dodge10),
    houses800: Boolean(data.houses800),
    goldenPan: Boolean(data.goldenPan),
  };
}

const KEY_COUPLE = 'oops_lane_couple_v1';

export function getSavedCoupleId() {
  try {
    return window.localStorage.getItem(KEY_COUPLE) || 'bheem_chutki';
  } catch {
    return 'bheem_chutki';
  }
}

export function saveCoupleId(id) {
  try {
    window.localStorage.setItem(KEY_COUPLE, String(id));
  } catch {
    // Ignore storage errors
  }
}

export function unlockSticker(id) {
  const current = getStickers();
  if (current[id]) return current;
  current[id] = true;
  writeJson(KEY_STICKERS, current);
  return current;
}
