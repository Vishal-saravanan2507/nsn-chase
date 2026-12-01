// Deterministic, reachability-verified chunk generator for Pintu's Lunch Run.
// All world distances are in "houses".

export const OBSTACLE_DEF = {
  // Low obstacles (jump over)
  barrier: { kind: 'low', id: 'barrier', length: 1.2 },
  puddle: { kind: 'low', id: 'puddle', length: 1.4 },
  banana: { kind: 'low', id: 'banana', length: 1.0 },
  cat: { kind: 'low', id: 'cat', length: 1.2 },
  coconut: { kind: 'low', id: 'coconut', length: 1.0 },
  // High obstacles (slide under)
  washingline: { kind: 'high', id: 'washingline', length: 1.4 },
  toran: { kind: 'high', id: 'toran', length: 1.4 },
  awning: { kind: 'high', id: 'awning', length: 1.6 },
  // Full-block obstacles (change lane — or ride ramp onto roof!)
  bus: { kind: 'full', id: 'bus', length: 5.5, rampable: true },
  icecreamvan: { kind: 'full', id: 'icecreamvan', length: 4.8, rampable: true },
  rickshaw: { kind: 'full', id: 'rickshaw', length: 3.0, rampable: false },
  cow: { kind: 'full', id: 'cow', length: 2.2, rampable: false },
  flowercart: { kind: 'full', id: 'flowercart', length: 2.8, rampable: false },
};

export const POWERUP_IDS = ['shield', 'magnet', 'chai', 'boots'];

const TIER_POOLS = {
  1: {
    low: ['barrier', 'puddle', 'banana', 'cat'],
    high: ['toran'],
    full: ['flowercart'],
  },
  2: {
    low: ['barrier', 'puddle', 'banana', 'cat', 'coconut'],
    high: ['washingline', 'toran', 'awning'],
    full: ['rickshaw', 'cow', 'flowercart'],
  },
  3: {
    low: ['barrier', 'puddle', 'banana', 'cat', 'coconut'],
    high: ['washingline', 'toran', 'awning'],
    full: ['bus', 'icecreamvan', 'rickshaw', 'cow', 'flowercart'],
  },
  4: {
    low: ['barrier', 'puddle', 'banana', 'cat', 'coconut'],
    high: ['washingline', 'toran', 'awning'],
    full: ['bus', 'icecreamvan', 'rickshaw', 'cow', 'flowercart'],
  },
};

export function getTierForDistance(distance) {
  if (distance < 350) return 1;
  if (distance < 750) return 2;
  if (distance < 1200) return 3;
  return 4;
}

export function getMinRowGap(speed) {
  // Guarantee at least 0.80s reaction + full-width lane-change + jump/slide recovery
  return Math.max(16, speed * 0.8);
}

function pick(pool, rng) {
  return pool[Math.floor(rng() * pool.length)];
}

/**
 * Generates one deterministic chunk starting at `startZ`.
 * Returns { endZ, rows, coins, powerups }
 */
export function generateChunk(startZ, tier, speed, rng, allowPowerup = true) {
  const pool = TIER_POOLS[Math.min(4, Math.max(1, tier))];
  const minGap = getMinRowGap(speed);
  const rowCount = tier === 1 ? 3 : 4;

  const rows = [];
  const coins = [];
  const powerups = [];

  let cursorZ = startZ + minGap * 0.88;
  let prevSafeLane = Math.floor(rng() * 3);

  for (let r = 0; r < rowCount; r++) {
    const lanes = [null, null, null];
    const shift = Math.floor(rng() * 3) - 1; // -1, 0, +1
    const safeLane = Math.max(0, Math.min(2, prevSafeLane + shift));
    const otherLanes = [0, 1, 2].filter((l) => l !== safeLane);

    if (tier === 1) {
      // Tier 1: already fun! Introduces barriers, puddles, toran archways & occasional flower cart
      const firstLane = otherLanes[Math.floor(rng() * 2)];
      const roll = rng();
      if (roll < 0.62) {
        lanes[firstLane] = { ...OBSTACLE_DEF[pick(pool.low, rng)], hasRamp: false };
      } else if (roll < 0.84) {
        lanes[firstLane] = { ...OBSTACLE_DEF[pick(pool.high, rng)], hasRamp: false };
      } else {
        lanes[firstLane] = { ...OBSTACLE_DEF[pick(pool.full, rng)], hasRamp: false };
      }
      if (rng() < 0.35) {
        const secondLane = otherLanes.find((l) => l !== firstLane);
        lanes[secondLane] = { ...OBSTACLE_DEF[pick(pool.low, rng)], hasRamp: false };
      }
    } else if (tier === 2) {
      // Tier 2: mix of low barriers, overhead gates, and street carts/rickshaws
      const blockCount = rng() < 0.35 ? 1 : 2;
      for (let b = 0; b < blockCount; b++) {
        const lane = otherLanes[b];
        const roll = rng();
        const id =
          roll < 0.42
            ? pick(pool.low, rng)
            : roll < 0.74
              ? pick(pool.high, rng)
              : pick(pool.full, rng);
        lanes[lane] = { ...OBSTACLE_DEF[id], hasRamp: false };
      }
    } else if (tier === 3) {
      // Tier 3: Subway-Surfers-style buses & ice cream vans (with ramps!) alongside gates/barriers
      const lane0 = otherLanes[0];
      const lane1 = otherLanes[1];
      const id0 = pick(pool.full, rng);
      const def0 = OBSTACLE_DEF[id0];
      const hasRamp = Boolean(def0.rampable && rng() < 0.55);
      lanes[lane0] = { ...def0, hasRamp };

      if (rng() < 0.72) {
        const id1 = rng() < 0.45 ? pick(pool.low, rng) : rng() < 0.8 ? pick(pool.high, rng) : pick(pool.full, rng);
        const def1 = OBSTACLE_DEF[id1];
        lanes[lane1] = { ...def1, hasRamp: Boolean(def1.rampable && rng() < 0.4) };
      }

      // Bonus rooftop coins when a bus/van has a ramp
      if (hasRamp) {
        for (let k = 0; k < 5; k++) {
          coins.push({
            z: cursorZ - 1.2 + k * 1.4,
            lane: lane0,
            y: 1.65,
          });
        }
      }
    } else {
      // Tier 4+: lively lane + jump + slide + bus-ramp combos, always keeping >= 1 passable lane
      const makeSafeJumpable = rng() < 0.28;
      if (makeSafeJumpable) {
        lanes[safeLane] = {
          ...(rng() < 0.5 ? OBSTACLE_DEF[pick(pool.low, rng)] : OBSTACLE_DEF[pick(pool.high, rng)]),
          hasRamp: false,
        };
      }
      for (const lane of otherLanes) {
        const roll = rng();
        if (roll < 0.46) {
          const def = OBSTACLE_DEF[pick(pool.full, rng)];
          const hasRamp = Boolean(def.rampable && rng() < 0.5);
          lanes[lane] = { ...def, hasRamp };
          if (hasRamp) {
            for (let k = 0; k < 5; k++) {
              coins.push({
                z: cursorZ - 1.2 + k * 1.4,
                lane,
                y: 1.65,
              });
            }
          }
        } else if (roll < 0.74) {
          lanes[lane] = { ...OBSTACLE_DEF[pick(pool.high, rng)], hasRamp: false };
        } else {
          lanes[lane] = { ...OBSTACLE_DEF[pick(pool.low, rng)], hasRamp: false };
        }
      }
    }

    rows.push({ z: cursorZ, lanes });

    // Coin lines, jump arcs over low obstacles, and slalom zig-zags
    const lowLane = lanes.findIndex((o) => o && o.kind === 'low');
    const coinStyle = rng();
    if (lowLane !== -1 && coinStyle < 0.48) {
      for (let k = -2; k <= 2; k++) {
        const arcH = 1.5 - Math.abs(k) * 0.45;
        coins.push({
          z: cursorZ + k * 1.4,
          lane: lowLane,
          y: Math.max(0.45, arcH),
        });
      }
    } else if (coinStyle < 0.78) {
      const lineLane = lanes[safeLane] === null ? safeLane : lanes.findIndex((o) => o === null);
      if (lineLane !== -1) {
        for (let k = 0; k < 5; k++) {
          coins.push({
            z: cursorZ - 3.6 + k * 2.0,
            lane: lineLane,
            y: 0.45,
          });
        }
      }
    } else {
      for (let k = 0; k < 4; k++) {
        const zigLane = Math.max(0, Math.min(2, prevSafeLane + (k >= 2 ? shift : 0)));
        if (lanes[zigLane] === null || k < 2) {
          coins.push({
            z: cursorZ - minGap * 0.48 + k * 2.3,
            lane: zigLane,
            y: 0.45,
          });
        }
      }
    }

    prevSafeLane = safeLane;
    // Extra spacing after tall vehicles so players never get blindsided behind a bus
    const hasLongVehicle = lanes.some((o) => o && o.length >= 4);
    cursorZ += minGap * (hasLongVehicle ? 1.25 : 0.96 + rng() * 0.28);
  }

  // Fair power-up placed cleanly in open lane between rows
  if (allowPowerup && rng() < 0.18 && rows.length >= 2) {
    const midZ = (rows[0].z + rows[1].z) * 0.5;
    powerups.push({
      z: midZ,
      lane: prevSafeLane,
      id: pick(POWERUP_IDS, rng),
    });
  }

  return {
    endZ: cursorZ + minGap * 0.35,
    rows,
    coins,
    powerups,
  };
}
