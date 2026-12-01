import { mulberry32 } from './prng.js';
import { generateChunk, getTierForDistance } from './chunks.js';
import { pickSpeechLine } from './speech.js';
import { formatT } from './i18n.js';

const FIXED_DT = 1 / 60;
const DRAW_DISTANCE = 70;
const PLAYER_Z = 6.4;
const JUMP_DURATION = 0.6;
const SLIDE_DURATION = 0.56;
const POWERUP_DURATION = 6.5;

function createPool(size, factory) {
  const arr = new Array(size);
  for (let i = 0; i < size; i++) {
    arr[i] = factory(i);
  }
  return arr;
}

export class OopsRunnerGame {
  constructor({ seed, characters, reducedMotion, sound, onStateChange, onAnnounce, onMissionUnlock, onRunEnd }) {
    this.baseSeed = seed;
    this.characters = characters;
    this.reducedMotion = Boolean(reducedMotion);
    this.sound = sound;
    this.onStateChange = onStateChange;
    this.onAnnounce = onAnnounce;
    this.onMissionUnlock = onMissionUnlock;
    this.onRunEnd = onRunEnd;

    this.lang = 'en';
    this.chillMode = this.reducedMotion;
    this.state = 'IDLE'; // IDLE | PLAYING | PAUSED | BONK_ANIM | ENDED

    this.obstacles = createPool(48, () => ({
      active: false,
      z: 0,
      lane: 1,
      kind: 'low',
      id: 'barrier',
      length: 1.2,
      hasRamp: false,
      passed: false,
      hit: false,
      mooShown: false,
    }));

    this.coins = createPool(112, () => ({
      active: false,
      z: 0,
      lane: 1,
      laneX: 1,
      y: 0.45,
      collected: false,
    }));

    this.powerups = createPool(8, () => ({
      active: false,
      z: 0,
      lane: 1,
      id: 'shield',
      collected: false,
    }));

    this.particles = createPool(96, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.5,
      color: '#ffe08a',
      size: 4,
      star: false,
    }));

    this.resetRunState();
  }

  setLanguage(lang) {
    this.lang = lang;
  }

  setReducedMotion(val) {
    this.reducedMotion = Boolean(val);
  }

  setCharacters(chars) {
    if (chars) {
      this.characters = chars;
    }
  }

  setChillMode(val) {
    this.chillMode = Boolean(val);
    if (this.chillMode && this.gap < 0.72) {
      this.gap = 0.75;
    }
  }

  resetRunState() {
    this.rng = mulberry32(this.baseSeed);
    this.speechRng = mulberry32(this.baseSeed ^ 0x9e3779b9);

    this.distance = 0;
    this.worldZ = 0;
    this.nextChunkZ = 18;
    this.tier = 1;
    this.speed = this.chillMode ? 12.5 : 14.0;

    this.coinsCount = 0;
    this.coinScore = 0;
    this.bonusScore = 0;
    this.coinStreak = 0;
    this.combo = 1;
    this.cleanStreak = 0;

    this.hitsTaken = 0;
    this.maxHits = 2;
    this.gap = 0.92;
    this.invulnTimer = 0;
    this.wobbleTimer = 0;
    this.dizzyTimer = 0;
    this.hitStopTimer = 0;
    this.hitFlashTimer = 0;
    this.shakeTimer = 0;
    this.bonkTimer = 0;

    this.targetLane = 1;
    this.laneX = 1;
    this.jumpTimer = 0;
    this.slideTimer = 0;
    this.groundY = 0;
    this.playerY = 0;
    this.runCycle = 0;

    this.activePowerup = null;
    this.speechBubble = { text: '', timer: 0 };
    this.comboBubble = { text: '', timer: 0 };
    this.impactPopup = { text: '', timer: 0, color: '#ff7aa8' };
    this.levelBanner = { text: '', timer: 0 };
    this.mooBubble = { text: '', lane: 1, z: 0, timer: 0 };
    this.nearCatchAnnounced = false;
    this.speechCooldown = 2.4;
    this.accumulator = 0;
    this.idleTime = 0;
    this.introTimer = 0;
    this.introDuration = 2.8;

    this.sessionMissions = {
      coins50: false,
      dodge10: false,
      houses800: false,
    };

    for (let i = 0; i < this.obstacles.length; i++) this.obstacles[i].active = false;
    for (let i = 0; i < this.coins.length; i++) this.coins[i].active = false;
    for (let i = 0; i < this.powerups.length; i++) this.powerups[i].active = false;
    for (let i = 0; i < this.particles.length; i++) this.particles[i].active = false;

    while (this.nextChunkZ < this.worldZ + DRAW_DISTANCE + 22) {
      this.spawnNextChunk();
    }
  }

  getScore() {
    return this.coinScore + this.bonusScore + Math.floor(this.distance);
  }

  getHearts() {
    if (this.chillMode) return 2;
    return Math.max(0, this.maxHits - this.hitsTaken);
  }

  startRun({ skipIntro = false } = {}) {
    this.resetRunState();
    if (skipIntro || this.reducedMotion) {
      this.enterPlaying();
      return;
    }
    this.state = 'INTRO';
    this.introTimer = this.introDuration;
    this.onStateChange(this.state);
  }

  enterPlaying() {
    this.state = 'PLAYING';
    this.introTimer = 0;
    this.sound.setMusicActive(true);
    this.showSpeech(pickSpeechLine(this.lang, this.speechRng), 3.0);
    this.onStateChange(this.state);
    this.onAnnounce(formatT(this.lang, 'srStarted', this.characters));
  }

  skipIntro() {
    if (this.state === 'INTRO') {
      this.enterPlaying();
    }
  }

  pauseRun() {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
    this.sound.setMusicActive(false);
    this.onStateChange(this.state);
  }

  resumeRun() {
    if (this.state !== 'PAUSED') return;
    this.state = 'PLAYING';
    this.sound.setMusicActive(true);
    this.onStateChange(this.state);
  }

  togglePause() {
    if (this.state === 'PLAYING') {
      this.pauseRun();
    } else if (this.state === 'PAUSED') {
      this.resumeRun();
    }
  }

  handleAction(action) {
    if (this.state !== 'PLAYING') return;
    if (action === 'left') {
      this.targetLane = Math.max(0, this.targetLane - 1);
    } else if (action === 'right') {
      this.targetLane = Math.min(2, this.targetLane + 1);
    } else if (action === 'up') {
      if (this.jumpTimer <= 0) {
        this.slideTimer = 0;
        this.jumpTimer = JUMP_DURATION;
        this.sound.playJump();
      }
    } else if (action === 'down') {
      if (this.jumpTimer > 0) {
        this.jumpTimer = 0;
      }
      if (this.slideTimer <= 0) {
        this.slideTimer = SLIDE_DURATION;
        this.sound.playSlide();
        this.spawnParticles(0, 14, 5, '#fff6e9', false);
      }
    }
  }

  spawnObstacleSlot(z, lane, obsDef) {
    for (let i = 0; i < this.obstacles.length; i++) {
      const slot = this.obstacles[i];
      if (!slot.active) {
        slot.active = true;
        slot.z = z;
        slot.lane = lane;
        slot.kind = obsDef.kind;
        slot.id = obsDef.id;
        slot.length = obsDef.length || 1.2;
        slot.hasRamp = Boolean(obsDef.hasRamp);
        slot.passed = false;
        slot.hit = false;
        slot.mooShown = false;
        return;
      }
    }
  }

  spawnCoinSlot(z, lane, y) {
    for (let i = 0; i < this.coins.length; i++) {
      const slot = this.coins[i];
      if (!slot.active) {
        slot.active = true;
        slot.z = z;
        slot.lane = lane;
        slot.laneX = lane;
        slot.y = y;
        slot.collected = false;
        return;
      }
    }
  }

  spawnPowerupSlot(z, lane, id) {
    for (let i = 0; i < this.powerups.length; i++) {
      const slot = this.powerups[i];
      if (!slot.active) {
        slot.active = true;
        slot.z = z;
        slot.lane = lane;
        slot.id = id;
        slot.collected = false;
        return;
      }
    }
  }

  spawnParticles(x, y, count, color, star = false) {
    const limit = this.reducedMotion ? Math.min(3, count) : count;
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < limit; i++) {
      const p = this.particles[i];
      if (!p.active) {
        const angle = (Math.PI * 2 * spawned) / Math.max(1, limit) + this.rng() * 0.5;
        const spd = 55 + this.rng() * 105;
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(angle) * spd;
        p.vy = Math.sin(angle) * spd - 45;
        p.maxLife = 0.4 + this.rng() * 0.25;
        p.life = p.maxLife;
        p.color = color;
        p.size = star ? 7 : 4.5 + this.rng() * 3;
        p.star = star;
        spawned++;
      }
    }
  }

  spawnNextChunk() {
    const chunkTier = getTierForDistance(this.nextChunkZ);
    const tierSpeed = this.getTargetSpeedForTier(chunkTier);
    const allowPowerup = !this.activePowerup;
    const chunk = generateChunk(this.nextChunkZ, chunkTier, tierSpeed, this.rng, allowPowerup);

    for (let i = 0; i < chunk.rows.length; i++) {
      const row = chunk.rows[i];
      for (let lane = 0; lane < 3; lane++) {
        if (row.lanes[lane]) {
          this.spawnObstacleSlot(row.z, lane, row.lanes[lane]);
        }
      }
    }
    for (let i = 0; i < chunk.coins.length; i++) {
      const c = chunk.coins[i];
      this.spawnCoinSlot(c.z, c.lane, c.y);
    }
    for (let i = 0; i < chunk.powerups.length; i++) {
      const pu = chunk.powerups[i];
      this.spawnPowerupSlot(pu.z, pu.lane, pu.id);
    }

    this.nextChunkZ = chunk.endZ;
  }

  getTargetSpeedForTier(tier) {
    if (this.chillMode) return 12.5;
    if (tier === 1) return 14.0;
    if (tier === 2) return 18.0;
    if (tier === 3) return 22.0;
    const extra = Math.min(9, Math.floor(Math.max(0, this.distance - 1200) / 400) * 2.2);
    return 25.5 + extra;
  }

  showSpeech(text, duration = 2.8) {
    this.speechBubble.text = text;
    this.speechBubble.timer = duration;
  }

  showImpactPopup(text, color = '#ff7aa8', duration = 1.1) {
    this.impactPopup.text = text;
    this.impactPopup.color = color;
    this.impactPopup.timer = duration;
  }

  stepFrame(rawDt) {
    const dt = Math.min(0.05, Math.max(0, rawDt));

    if (this.state === 'BONK_ANIM') {
      this.bonkTimer -= dt;
      this.updateParticles(dt);
      if (this.bonkTimer <= 0) {
        this.state = 'ENDED';
        this.sound.setMusicActive(false);
        this.onStateChange(this.state);
        this.onRunEnd({
          score: this.getScore(),
          coins: this.coinsCount,
          distance: Math.floor(this.distance),
        });
      }
      return;
    }

    if (this.state === 'IDLE') {
      if (!this.reducedMotion) {
        this.idleTime += dt;
        this.runCycle += dt * 7.5;
      }
      return;
    }

    if (this.state === 'INTRO') {
      this.introTimer -= dt;
      this.idleTime += dt;
      this.runCycle += dt * 11.5;
      if (this.introTimer <= 0) {
        this.enterPlaying();
      }
      return;
    }

    if (this.state !== 'PLAYING') return;

    this.accumulator += dt;
    while (this.accumulator >= FIXED_DT) {
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - FIXED_DT);
        this.hitFlashTimer = Math.max(0, this.hitFlashTimer - FIXED_DT);
        this.updateParticles(FIXED_DT);
        this.accumulator -= FIXED_DT;
        continue;
      }
      this.fixedUpdate(FIXED_DT);
      this.accumulator -= FIXED_DT;
      if (this.state !== 'PLAYING') break;
    }
  }

  fixedUpdate(dt) {
    const newTier = getTierForDistance(this.distance);
    if (newTier > this.tier) {
      this.tier = newTier;
      const banner = formatT(this.lang, 'levelBanner', { tier: newTier });
      this.levelBanner.text = banner;
      this.levelBanner.timer = 2.2;
      this.onAnnounce(formatT(this.lang, 'srTier', { tier: newTier }));
      this.showSpeech(pickSpeechLine(this.lang, this.speechRng), 2.8);
    }

    const baseSpeed = this.getTargetSpeedForTier(this.tier);
    const boostMult = this.activePowerup && this.activePowerup.id === 'chai' ? 1.35 : 1.0;
    const targetSpeed = baseSpeed * boostMult;
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 4);

    const dz = this.speed * dt;
    this.worldZ += dz;
    this.distance += dz;
    this.runCycle += dz * 0.92;

    // Player lane smoothing
    const laneDiff = this.targetLane - this.laneX;
    this.laneX += laneDiff * Math.min(1, dt * 16);
    if (Math.abs(laneDiff) < 0.01) this.laneX = this.targetLane;

    // Check if running up a bus/van ramp or on a roof
    const playerWorldZ = this.worldZ + PLAYER_Z;
    let targetGroundY = 0;
    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];
      if (!obs.active || !obs.hasRamp) continue;
      if (Math.abs(obs.lane - this.laneX) < 0.45) {
        if (playerWorldZ >= obs.z - 2.2 && playerWorldZ < obs.z) {
          const rampProg = (playerWorldZ - (obs.z - 2.2)) / 2.2;
          targetGroundY = Math.max(targetGroundY, rampProg * 1.55);
        } else if (playerWorldZ >= obs.z && playerWorldZ <= obs.z + obs.length) {
          targetGroundY = Math.max(targetGroundY, 1.55);
        }
      }
    }
    this.groundY += (targetGroundY - this.groundY) * Math.min(1, dt * 14);

    const hasBoots = this.activePowerup && this.activePowerup.id === 'boots';
    const jumpPeak = hasBoots ? 2.25 : 1.45;
    if (this.jumpTimer > 0) {
      this.jumpTimer = Math.max(0, this.jumpTimer - dt);
      const p = 1 - this.jumpTimer / JUMP_DURATION;
      this.playerY = this.groundY + Math.sin(p * Math.PI) * jumpPeak;
    } else {
      this.playerY = this.groundY;
    }

    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
    }

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.wobbleTimer > 0) this.wobbleTimer = Math.max(0, this.wobbleTimer - dt);
    if (this.dizzyTimer > 0) this.dizzyTimer = Math.max(0, this.dizzyTimer - dt);
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.speechBubble.timer > 0) this.speechBubble.timer -= dt;
    if (this.comboBubble.timer > 0) this.comboBubble.timer -= dt;
    if (this.impactPopup.timer > 0) this.impactPopup.timer -= dt;
    if (this.levelBanner.timer > 0) this.levelBanner.timer -= dt;
    if (this.mooBubble.timer > 0) this.mooBubble.timer -= dt;

    // Power-up countdown
    if (this.activePowerup) {
      this.activePowerup.remaining -= dt;
      if (this.activePowerup.id === 'chai' && !this.chillMode) {
        this.gap = Math.min(1.0, this.gap + 0.04 * dt);
      }
      if (this.activePowerup.remaining <= 0) {
        this.activePowerup = null;
      }
    }

    // Chutki chase pressure (stays within current hit tier; 2 obstacle hits always catch Bheem!)
    if (this.chillMode) {
      this.gap = Math.min(1.0, Math.max(0.74, this.gap + 0.03 * dt));
    } else {
      const floorGap = this.hitsTaken === 0 ? 0.56 : 0.18;
      const creep = 0.008 + (this.tier - 1) * 0.003;
      this.gap = Math.max(floorGap, this.gap - creep * dt);
      if (this.hitsTaken >= 1 && !this.nearCatchAnnounced) {
        this.nearCatchAnnounced = true;
        this.showSpeech(pickSpeechLine(this.lang, this.speechRng), 2.5);
        this.onAnnounce(formatT(this.lang, 'srNearCatch', this.characters));
      }
    }

    this.speechCooldown -= dt;
    if (this.speechCooldown <= 0 && this.speechBubble.timer <= 0) {
      this.showSpeech(pickSpeechLine(this.lang, this.speechRng), 2.8);
      this.speechCooldown = 6.5 + this.rng() * 4.5;
    }

    while (this.nextChunkZ < this.worldZ + DRAW_DISTANCE + 22) {
      this.spawnNextChunk();
    }

    // Coins
    const hasMagnet = this.activePowerup && this.activePowerup.id === 'magnet';
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (!c.active) continue;
      const relZ = c.z - this.worldZ;
      if (relZ < -3) {
        c.active = false;
        continue;
      }
      if (hasMagnet && relZ > 0 && relZ < 16) {
        c.laneX += (this.laneX - c.laneX) * Math.min(1, dt * 11);
      } else {
        c.laneX = c.lane;
      }
      if (!c.collected && Math.abs(c.z - playerWorldZ) < 1.35 && Math.abs(c.laneX - this.laneX) < 0.65) {
        const yDiff = Math.abs(c.y - (this.playerY + 0.45));
        if (yDiff < 1.2 || hasMagnet) {
          c.collected = true;
          c.active = false;
          this.collectCoin();
        }
      }
    }

    // Powerups
    for (let i = 0; i < this.powerups.length; i++) {
      const pu = this.powerups[i];
      if (!pu.active) continue;
      const relZ = pu.z - this.worldZ;
      if (relZ < -3) {
        pu.active = false;
        continue;
      }
      if (!pu.collected && Math.abs(pu.z - playerWorldZ) < 1.45 && Math.abs(pu.lane - this.laneX) < 0.65) {
        pu.collected = true;
        pu.active = false;
        this.activatePowerup(pu.id);
      }
    }

    // Obstacles
    const isJumping = this.playerY > 0.48;
    const isHighJump = this.playerY > 1.32;
    const isSliding = this.slideTimer > 0;
    const isChai = this.activePowerup && this.activePowerup.id === 'chai';

    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];
      if (!obs.active) continue;
      const relZ = obs.z - this.worldZ;

      if (relZ + obs.length < -4) {
        obs.active = false;
        continue;
      }

      if (obs.id === 'cow' && !obs.mooShown && relZ < 24 && relZ > 8) {
        obs.mooShown = true;
        this.mooBubble.text = formatT(this.lang, 'mooText');
        this.mooBubble.lane = obs.lane;
        this.mooBubble.z = obs.z;
        this.mooBubble.timer = 1.4;
      }

      const endZ = obs.z + (obs.length > 1.8 ? obs.length - 0.6 : 0.9);
      if (!obs.passed && endZ < playerWorldZ - 0.8) {
        obs.passed = true;
        if (!obs.hit) {
          this.cleanStreak++;
          if (!this.chillMode) {
            this.gap = Math.min(1.0, this.gap + 0.008);
          }
          // Close-call bonus when player actively jumped/slid over an obstacle in the same lane
          if (Math.abs(obs.lane - this.laneX) < 0.45 && (obs.kind === 'low' || obs.kind === 'high')) {
            this.bonusScore += 5;
            this.showImpactPopup(formatT(this.lang, 'closeCall'), '#b9f0d0', 0.85);
            this.spawnParticles(0, -18, 6, '#b9f0d0', true);
          }
          if (this.cleanStreak >= 10 && !this.sessionMissions.dodge10) {
            this.sessionMissions.dodge10 = true;
            this.onMissionUnlock('dodge10', formatT(this.lang, 'missionDodge'));
          }
        }
      }

      const inZRange = playerWorldZ >= obs.z - 0.9 && playerWorldZ <= obs.z + Math.max(0.9, obs.length - 0.4);
      if (!obs.hit && inZRange && Math.abs(obs.lane - this.laneX) < 0.48) {
        let dodged = false;
        if (isChai) dodged = true;
        else if (obs.kind === 'low' && isJumping) dodged = true;
        else if (obs.kind === 'high' && isSliding) dodged = true;
        else if (obs.kind === 'full' && (isHighJump || (obs.hasRamp && this.groundY > 0.35))) dodged = true;

        if (!dodged && this.invulnTimer <= 0) {
          obs.hit = true;
          this.handleObstacleHit();
          if (this.state !== 'PLAYING') return;
        }
      }
    }

    if (this.distance >= 800 && !this.sessionMissions.houses800) {
      this.sessionMissions.houses800 = true;
      this.onMissionUnlock('houses800', formatT(this.lang, 'missionHouses'));
    }

    this.updateParticles(dt);

    if (!this.chillMode && this.gap <= 0) {
      this.triggerBonk();
    }
  }

  collectCoin() {
    this.coinsCount++;
    this.coinStreak++;
    const prevCombo = this.combo;
    this.combo = Math.min(5, 1 + Math.floor(this.coinStreak / 10));
    this.coinScore += this.combo;

    if (!this.chillMode) {
      this.gap = Math.min(1.0, this.gap + 0.011);
    }

    this.sound.playCoin(this.combo);
    this.spawnParticles(0, 0, 7, '#ffe08a', false);

    if (this.combo > prevCombo) {
      const msg = `x${this.combo}!`;
      this.comboBubble.text = msg;
      this.comboBubble.timer = 1.4;
      this.onAnnounce(formatT(this.lang, 'srCombo', { combo: this.combo }));
    }

    if (this.coinsCount >= 50 && !this.sessionMissions.coins50) {
      this.sessionMissions.coins50 = true;
      this.onMissionUnlock('coins50', formatT(this.lang, 'missionCoins'));
    }
  }

  activatePowerup(id) {
    this.activePowerup = {
      id,
      remaining: POWERUP_DURATION,
      duration: POWERUP_DURATION,
    };
    this.sound.playPowerup();
    const labelKey =
      id === 'shield'
        ? 'powerShield'
        : id === 'magnet'
          ? 'powerMagnet'
          : id === 'boots'
            ? 'powerBoots'
            : 'powerChai';
    const text = formatT(this.lang, labelKey);
    this.comboBubble.text = text;
    this.comboBubble.timer = 1.6;
    this.onAnnounce(text);
    this.spawnParticles(0, 0, 12, '#b9f0d0', true);
  }

  handleObstacleHit() {
    if (this.activePowerup && this.activePowerup.id === 'shield') {
      this.activePowerup = null;
      this.invulnTimer = 1.3;
      this.spawnParticles(0, -15, 12, '#fffdf8', true);
      this.showImpactPopup(formatT(this.lang, 'hitShield'), '#b9f0d0', 1.0);
      this.sound.playPowerup();
      return;
    }

    if (this.chillMode) {
      this.invulnTimer = 1.4;
      this.wobbleTimer = 0.5;
      this.dizzyTimer = 0.85;
      this.spawnParticles(0, 0, 8, '#ffb7a1', true);
      this.showImpactPopup('OOPS!', '#ffe08a', 0.9);
      this.sound.playStumble();
      return;
    }

    // Crystal-clear hit feedback!
    this.invulnTimer = 2.0;
    this.wobbleTimer = 0.65;
    this.dizzyTimer = 1.25;
    this.hitFlashTimer = 0.28;
    if (!this.reducedMotion) {
      this.hitStopTimer = 0.085;
      this.shakeTimer = 0.32;
    }

    this.combo = 1;
    this.coinStreak = 0;
    this.cleanStreak = 0;

    // Scatter up to 5 coins forward
    const scatterCount = Math.min(5, this.coinsCount);
    this.coinsCount = Math.max(0, this.coinsCount - scatterCount);
    for (let k = 0; k < scatterCount; k++) {
      const sLane = Math.floor(this.rng() * 3);
      const sZ = this.worldZ + PLAYER_Z + 9.5 + k * 2.1;
      this.spawnCoinSlot(sZ, sLane, 0.45);
    }

    // Strict 2-hit rule:
    // Hit 1: Chutki surges close behind Bheem (gap = 0.24, 1 heart left).
    // Hit 2: Chutki catches Bheem immediately!
    this.hitsTaken += 1;

    if (this.hitsTaken >= this.maxHits) {
      this.gap = 0;
      this.sound.playStumble();
      this.spawnParticles(0, -22, 14, '#ff7aa8', true);
      this.triggerBonk();
      return;
    }

    this.gap = 0.24;
    this.sound.playStumble();
    this.spawnParticles(0, -22, 14, '#ff7aa8', true);
    this.spawnParticles(0, 8, 8, '#fff6e9', false);
    this.showImpactPopup(formatT(this.lang, 'hitOops'), '#ff7aa8', 1.25);
    this.showSpeech(pickSpeechLine(this.lang, this.speechRng), 2.5);
    this.onAnnounce(formatT(this.lang, 'srStumble', this.characters));
  }

  triggerBonk() {
    this.gap = 0;
    this.state = 'BONK_ANIM';
    this.bonkTimer = this.reducedMotion ? 0.45 : 1.05;
    this.showSpeech(formatT(this.lang, 'bonkText', this.characters), 1.6);
    this.spawnParticles(0, -30, 16, '#ffe08a', true);
    this.sound.playBonk();
    this.onStateChange(this.state);
    this.onAnnounce(
      formatT(this.lang, 'srCaught', {
        ...this.characters,
        score: this.getScore(),
      })
    );
  }

  updateParticles(dt) {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 190 * dt;
    }
  }
}
