import assert from 'node:assert/strict';
import { hashPath, mulberry32, normalizeLostPath } from '../js/prng.js';
import { generateChunk, getMinRowGap } from '../js/chunks.js';
import { ROUTES, suggestRoute } from '../js/routes.js';

// Reachability verifier:
// Models player lane transitions and posture recovery between consecutive obstacle rows.
const LANE_SWITCH_TIME = 0.18;
const ACTION_RECOVERY_TIME = 0.55;

function canClearRowLane(obstacle, action) {
  if (!obstacle) return action === 'run' || action === 'jump' || action === 'slide';
  if (obstacle.kind === 'low') return action === 'jump';
  if (obstacle.kind === 'high') return action === 'slide';
  return false; // full-block obstacle cannot be cleared in its lane
}

function isChunkPassable(chunk, speed) {
  let reachableLanes = new Set([0, 1, 2]);
  let prevZ = 0;

  for (let i = 0; i < chunk.rows.length; i++) {
    const row = chunk.rows[i];
    const dt = (row.z - prevZ) / speed;

    // Must have enough vertical spacing for recovery + lane switching
    assert.ok(
      row.z - prevZ >= getMinRowGap(speed) * 0.8 - 1e-6,
      `Row spacing too tight at speed ${speed}: ${row.z - prevZ}`
    );

    const maxLaneDelta = i === 0 ? 2 : Math.floor(Math.max(0, dt - 0.15) / LANE_SWITCH_TIME);
    const canRecoverPosture = i === 0 || dt >= ACTION_RECOVERY_TIME;
    assert.ok(canRecoverPosture, `Insufficient recovery time dt=${dt} at speed=${speed}`);

    const nextReachable = new Set();
    for (const fromLane of reachableLanes) {
      for (let toLane = 0; toLane < 3; toLane++) {
        if (Math.abs(toLane - fromLane) > maxLaneDelta) continue;
        const obs = row.lanes[toLane];
        // Valid if clear (run) or dodgeable (jump/slide)
        if (
          canClearRowLane(obs, 'run') ||
          canClearRowLane(obs, 'jump') ||
          canClearRowLane(obs, 'slide')
        ) {
          nextReachable.add(toLane);
        }
      }
    }

    assert.ok(
      nextReachable.size > 0,
      `Unavoidable obstacle row ${i} at speed=${speed}: ${JSON.stringify(row.lanes)}`
    );

    reachableLanes = nextReachable;
    prevZ = row.z;
  }

  return true;
}

// 1. Fuzz 5,000 generated chunks across all tiers and speeds
const speeds = [16, 22, 28, 36, 44];
const tiers = [1, 2, 3, 4];
let testedChunks = 0;

for (let i = 0; i < 5000; i++) {
  const seed = hashPath(`/fuzz-route-${i}/nested-${i % 17}`);
  const rng = mulberry32(seed);
  const tier = tiers[i % tiers.length];
  const speed = speeds[i % speeds.length];
  const chunk = generateChunk(0, tier, speed, rng, true);

  assert.ok(chunk.rows.length >= 3, 'Chunk must contain obstacle rows');
  assert.ok(isChunkPassable(chunk, speed), `Chunk ${i} must be passable`);
  testedChunks++;
}

// 2. Determinism check: identical URL yields identical chunk sequence
const rngA = mulberry32(normalizeLostPath('/ghost').seed);
const rngB = mulberry32(normalizeLostPath('/ghost/').seed);
const chunkA = generateChunk(0, 3, 24, rngA, true);
const chunkB = generateChunk(0, 3, 24, rngB, true);
assert.deepEqual(chunkA, chunkB, 'Trailing slash should normalize to identical seeded layout');

// 3. Fuzzy route check
assert.equal(suggestRoute('/abotu', ROUTES), '/about/');
assert.equal(suggestRoute('/abot', ROUTES), '/about/');
assert.equal(suggestRoute('/completely-random-page', ROUTES), null);

console.log(`PASS: fuzzed ${testedChunks} chunks across tiers 1-4 and speeds [${speeds.join(', ')}] — 100% passable.`);
console.log('PASS: deterministic path seeding and fuzzy route matching verified.');
